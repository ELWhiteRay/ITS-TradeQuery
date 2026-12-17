const { runQuery } = require("./query-runner");
const { lessons } = require("./skills");

const skills = Object.keys(lessons);
const schema = "employees(id, name, type, available, hire_cost, daily_wage) · orders(id, customer_id, status, payment, accepted_at)";
function variant(phase) {
  const pre = phase === "pre";
  const wage = pre ? 4 : 6;
  const types = pre ? ["Orc", "Human"] : ["Goblin", "Skeleton"];
  const names = pre ? ["Rin", "Taro", "Fenn", "Ada", "Sol", "Nox"] : ["Kira", "Bo", "Ira", "Zed", "Una", "Kit"];
  const employees = names.map((name, i) => ({
    id: (pre ? 10 : 20) + i, name, type: [...types, ...types, "Elf", "Elf"][i],
    daily_wage: wage + [0, -1, 1, 0, 2, -2][i], available: [1, 1, 0, 1, 1, 0][i], hire_cost: 10 + i
  }));
  const orders = [30, 45, 70].map((payment, i) => ({
    id: (pre ? 30 : 40) + i, customer_id: i + 1, status: "available", payment: payment + wage, accepted_at: null
  }));
  const columns = pre ? "name, daily_wage" : "name, hire_cost";
  const fields = pre ? "id, payment" : "payment, id";
  const tasks = [
    [`List every employee. Return ${columns} in that order.`, `SELECT ${columns} FROM employees`],
    [`Choose the table that lists customer orders. For every order return these columns in sequence: ${fields}.`, `SELECT ${fields} FROM orders`],
    [`Return name for employees earning at least ${wage} gold per day.`, `SELECT name FROM employees WHERE daily_wage >= ${wage}`],
    [`Use AND. Return name for employees who are available (available = 1) and earn at least ${wage} gold per day.`, `SELECT name FROM employees WHERE available = 1 AND daily_wage >= ${wage}`],
    [`Use OR. Return name for employees whose type is '${types[0]}' or '${types[1]}'.`, `SELECT name FROM employees WHERE type = '${types[0]}' OR type = '${types[1]}'`]
  ];
  return { employees, orders, tasks };
}

function initialize(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS assessments (
    phase TEXT PRIMARY KEY, status TEXT NOT NULL, answers TEXT NOT NULL DEFAULT '[]'
  )`);
  if (!db.prepare("SELECT 1 FROM assessments").get()) {
    const started = db.prepare("SELECT 1 FROM tutor_events UNION SELECT 1 FROM exercise_progress WHERE completed=1").get();
    db.prepare("INSERT INTO assessments(phase,status) VALUES('pre',?)").run(started ? "unavailable" : "active");
  }
}

function state(db) {
  const pre = db.prepare("SELECT * FROM assessments WHERE phase='pre'").get();
  const finished = db.prepare("SELECT completed FROM exercise_progress WHERE exercise_id=6").get().completed;
  if (pre.status !== "active" && !finished) return null;
  if (finished) db.exec("INSERT OR IGNORE INTO assessments(phase,status) VALUES('post','active')");
  const current = finished ? db.prepare("SELECT * FROM assessments WHERE phase='post'").get() : pre;
  const index = JSON.parse(current.answers).length;
  const { tasks } = variant(current.phase);
  if (current.status === "complete") {
    const before = JSON.parse(pre.answers), after = JSON.parse(current.answers);
    return { complete:true, preStatus:pre.status, results:skills.map((skill,i) => ({
      skill, pre:before[i]?.correct, post:after[i].correct, example:tasks[i][1]
    })) };
  }
  return { phase:current.phase, index, total:tasks.length, prompt:tasks[index][0], schema };
}

async function submit(db, {phase, index, action, sql, seconds}) {
  const test = state(db);
  if (!test || test.complete || phase !== test.phase || index !== test.index)
    throw Error("This test step has changed. Reload the page.");
  if (action === "skip" && phase === "pre" && index === 0) {
    db.exec("UPDATE assessments SET status='skipped' WHERE phase='pre'");
    return {};
  }
  if (!["run","submit","pass"].includes(action)) throw Error("Invalid test action.");
  const { employees, orders, tasks } = variant(phase);
  let correct = false;
  if (action !== "pass") {
    if (typeof sql !== "string" || !sql.trim() || sql.length > 10000) throw Error("Enter a query of up to 10,000 characters.");
    const result = await runQuery(sql, employees, "assessment", orders, {}, {
      reference:tasks[index][1], skill:skills[index], table:index === 1 ? "orders" : "employees"
    });
    if (!result.ok) throw Error(result.message);
    if (action === "run") return { columns:result.columns, rows:result.rows };
    correct = result.correct;
  }
  const answer = JSON.stringify({sql:action === "pass" ? null : sql, correct,
    seconds:Number.isFinite(seconds) ? Math.max(0, Math.round(seconds * 100) / 100) : 0});
  const update = db.prepare(`UPDATE assessments SET answers=json_insert(answers,'$[#]',json(?)), status=?
    WHERE phase=? AND status='active' AND json_array_length(answers)=?`);
  if (!update.run(answer,index + 1 === skills.length ? "complete" : "active",phase,index).changes)
    throw Error("This test step has changed. Reload the page.");
  return {};
}

function exportRows(db) {
  const tests = db.prepare("SELECT * FROM assessments ORDER BY phase DESC").all();
  const reveal = tests.some(t => t.phase === "post" && t.status === "complete");
  return tests.map(row => {
    const answers = JSON.parse(row.answers);
    const marks = skills.map((_,i) => reveal && answers[i] ? Number(answers[i].correct) : "");
    return [row.phase === "pre" ? "Pre-test" : "Post-test", "Score by skill", ...marks, "Not required",
      answers.filter(x => x.sql).length, reveal ? answers.filter(x => x.sql && !x.correct).length : "", 0,
      row.status, "", answers.reduce((sum,x)=>sum+x.seconds,0).toFixed(2)];
  });
}
module.exports = {initialize, state, submit, exportRows};
