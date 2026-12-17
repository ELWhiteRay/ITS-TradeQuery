const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createGame } = require("./database");
const tutor = require("./tutor");
const assessment = require("./assessment");

function setup(t) {
  const db = createGame(":memory:", "Test");
  t.after(() => db.close());
  tutor.initialize(db);
  assessment.initialize(db);
  return db;
}

test("Pre-test, reload, story gate, post-test and delayed comparison", async t => {
  const db = setup(t);
  const send = (phase,index,action,sql) => assessment.submit(db,{phase,index,action,sql,seconds:2});
  const pre = [
    "SELECT daily_wage,name FROM employees",
    "SELECT id,payment FROM orders",
    "SELECT name FROM employees WHERE daily_wage>=4",
    "SELECT name FROM employees WHERE daily_wage>=4 AND available=1",
    "SELECT name FROM employees WHERE type IN ('Orc','Human') /* OR */"
  ];
  await assert.rejects(send("pre",0,"submit","DELETE FROM employees"));
  const preview = await send("pre",0,"run",pre[0]);
  assert.equal(preview.correct, undefined);
  assert.equal(assessment.state(db).index,0);
  for (const [i,sql] of pre.entries()) {
    await send("pre",i,"submit",sql);
    assessment.initialize(db);
    if(i < 4) assert.equal(assessment.state(db).index,i+1);
  }
  assert.equal(assessment.state(db),null);
  assert.equal(assessment.exportRows(db)[0][2],"");
  await assert.rejects(send("post",0,"pass"));
  db.exec("UPDATE exercise_progress SET completed=1 WHERE exercise_id<=6");
  const post = [
    "SELECT name, hire_cost FROM employees",
    "SELECT payment, id FROM orders",
    "SELECT name FROM employees WHERE daily_wage>=6",
    "SELECT name FROM employees WHERE available=1 AND daily_wage>=6",
    "SELECT name FROM employees WHERE type='Goblin' OR type='Skeleton'"
  ];
  for (const [i,sql] of post.entries()) await send("post",i,"submit",sql);
  assert.deepEqual(assessment.exportRows(db).map(row=>row.slice(2,7)),[[0,1,1,1,0],[1,1,1,1,1]]);
  assert.equal(assessment.state(db).results.length,5);
  assert.equal(db.prepare("SELECT count(*) AS n FROM tutor_events").get().n,0);
  assert.equal(db.prepare("SELECT gold FROM company").get().gold,100);
});

test("Skipped and unavailable baselines stay distinct from zero", async t => {
  const db = setup(t);
  await assessment.submit(db,{phase:"pre",index:0,action:"skip"});
  assert.equal(assessment.state(db),null);
  db.exec("UPDATE exercise_progress SET completed=1 WHERE exercise_id<=6");
  for(let index=0;index<5;index++) await assessment.submit(db,{phase:"post",index,action:"pass"});
  assert.equal(assessment.state(db).preStatus,"skipped");
  assert.ok(assessment.state(db).results.every(r=>r.pre===undefined && !r.post));
  db.exec("DROP TABLE assessments");
  assessment.initialize(db);
  assert.equal(assessment.state(db).phase,"post");
  assert.equal(assessment.exportRows(db)[0][11],"unavailable");
});
