const { parentPort, workerData } = require("node:worker_threads");
const { DatabaseSync, constants } = require("node:sqlite");

const { matrix, tasks, practice } = require("./skills");

const M_ROWS = 100;
const M_COLUMNS = 20;
const M_LENGTH = 10000;

const ALLOWED_FUNCS = new Set([
  "abs",
  "coalesce",
  "ifnull",
  "length",
  "lower",
  "ltrim",
  "nullif",
  "round",
  "rtrim",
  "substr",
  "substring",
  "trim",
  "upper",
]);

// checks for a single SQL statement and detects the SELECT keyword
//scanner skips comments, string literals, and quoted identifiers
//It doesn't validate SQL syntax
function inspectSql(sql) {
  let index = 0;
  let ended = false;
  const words = [];

  while (index < sql.length) {
    const char = sql[index];
    const next = sql[index + 1];

    // skip whitespace
    if (/\s/.test(char)) {
      index++;
      continue;
    }

    // skip line comments
    if (char === "-" && next === "-") {
      index += 2;

      while (index < sql.length && sql[index] !== "\n") index++;

      continue;
    }

    // Skip block comments
    if (char === "/" && next === "*") {
      const end = sql.indexOf("*/", index + 2);

      if (end === -1) throw new Error("Unclosed block comment");

      index = end + 2;
      continue;
    }

    // semicolon may terminate the only statement
    if (char === ";") {
      if (ended) throw new Error("Only one SQL statement is allowed");

      ended = true;
      index++;
      continue;
    }

    // anything except whitespace or comments after a semicolon is rejected
    if (ended) throw new Error("Only one SQL statement is allowed");

    // Skip string literals and quoted identifiers.
    if (char === "'" || char === '"' || char === "`" || char === "[") {
      const closing = char === "[" ? "]" : char;
      let closed = false;

      index++;

      while (index < sql.length) {
        if (sql[index] === closing) {
          // SQL escapes quote characters by repeating them
          if (closing !== "]" && sql[index + 1] === closing) {
            index += 2;
            continue;
          }

          index++;
          closed = true;
          break;
        }

        index++;
      }

      if (!closed) throw new Error("Unclosed string or quoted identifier");

      continue;
    }

    // unquoted words for teaching check
    if (/[A-Za-z_]/.test(char)) {
      const start = index;
      index++;

      while (index < sql.length && /[A-Za-z0-9_$]/.test(sql[index])) index++;

      words.push(sql.slice(start, index).toUpperCase());
      continue;
    }

    index++;
  }

  return words;
}

function createSnap(employees, orders, tables) {
  const db = new DatabaseSync(":memory:");

  db.exec(`
    CREATE TABLE employees (
      id INTEGER,
      name TEXT,
      type TEXT,
      available INTEGER,
      hire_cost INTEGER,
      daily_wage INTEGER
    );
    CREATE TABLE orders (id INTEGER, customer_id INTEGER, status TEXT, payment INTEGER, accepted_at TEXT);
    CREATE TABLE supplier_offers (supplier_id INTEGER, product_id INTEGER, unit_price INTEGER);
    CREATE TABLE assembly_check (order_id INTEGER, product_id INTEGER, product_name TEXT, required_quantity INTEGER, selected_quantity INTEGER, damaged_quantity INTEGER);
    CREATE TABLE reviews (order_id INTEGER, stars INTEGER, text TEXT);
  `);

  const insert = db.prepare(`
    INSERT INTO employees (
      id, name, type, available, hire_cost, daily_wage
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const employee of employees) {
    insert.run(
      employee.id,
      employee.name,
      employee.type,
      employee.available,
      employee.hire_cost,
      employee.daily_wage,
    );
  }

  const insertOrder = db.prepare(
    "INSERT INTO orders (id, customer_id, status, payment, accepted_at) VALUES (?, ?, ?, ?, ?)"
  );
  for (const order of orders) {
    insertOrder.run(order.id, order.customer_id, order.status, order.payment, order.accepted_at);
  }

  const definitions = {
    supplier_offers: ['supplier_id','product_id','unit_price'],
    assembly_check: ['order_id','product_id','product_name','required_quantity','selected_quantity','damaged_quantity'],
    reviews: ['order_id','stars','text'],
  };
  for (const [table, columns] of Object.entries(definitions)) {
    const statement = db.prepare(`INSERT INTO ${table} VALUES (${columns.map(() => '?').join(',')})`);
    for (const row of tables[table] || []) statement.run(...columns.map(column => row[column]));
  }
  return db;
}

function installReadOnlyAuthorizer(db, reads = new Set()) {
  db.setAuthorizer((action, arg1, arg2, databaseName) => {
    if (action === constants.SQLITE_SELECT) return constants.SQLITE_OK;

    if (action === constants.SQLITE_READ) {
      const allowed =
        (databaseName === "main" || (databaseName === null && arg2 === "")) &&
        ["employees", "orders", "supplier_offers", "assembly_check", "reviews"].includes(arg1);

      if (allowed) reads.add(arg1);
      return allowed ? constants.SQLITE_OK : constants.SQLITE_DENY;
    }

    if (action === constants.SQLITE_FUNCTION) {
      const functionName = String(arg2 || "").toLowerCase();

      return ALLOWED_FUNCS.has(functionName)
        ? constants.SQLITE_OK
        : constants.SQLITE_DENY;
    }

    // Reject every operation not explicitly allowed above
    return constants.SQLITE_DENY;
  });
}

function executeQuery(db, sql, parameters = {}) {
  const statement = db.prepare(sql);

  statement.setReturnArrays(true);
  statement.setAllowUnknownNamedParameters(true);

  const columns = statement.columns().map((column) => column.name);

  if (columns.length === 0) throw new Error("The query must return columns");

  if (columns.length > M_COLUMNS)
    throw new Error(`The result exceeds ${M_COLUMNS} columns`);

  const rows = [];

  for (const row of statement.iterate(parameters)) {
    if (rows.length >= M_ROWS)
      throw new Error(`The result exceeds ${M_ROWS} rows`);

    const safeRow = row.map((value) => {
      if (value === null || typeof value === "number") return value;

      if (typeof value === "string") {
        if (value.length > M_LENGTH)
          throw new Error("A result value is too large");
        return value;
      }

      throw new Error("This result contains an unsupported value type");
    });

    rows.push(safeRow);
  }

  return { columns, rows, origins: statement.columns().map(c => c.column) };
}

function sameRows(actual, expected) {
  if (
    actual.columns.length !== expected.columns.length ||
    actual.rows.length !== expected.rows.length
  ) {
    return false;
  }

  // sort serialized rows to ignore row with duplicates
  const actualRows = actual.rows.map(JSON.stringify).sort();
  const expcRows = expected.rows.map(JSON.stringify).sort();

  return actualRows.every((row, index) => row === expcRows[index]);
}

const { sql, employees, exId: id, orders = [], tables = {}, flow } = workerData;
const extra = Object.hasOwn(practice, id);
const assessment = id === "assessment";
const lookup = id === "lookup" || assessment;
const required = lookup ? [] : extra ? [id] : matrix[id];
const [, table, columns, filter] = lookup || extra ? ["", "employees"] : tasks[id];
const reference = extra ? practice[id][1] :
  `SELECT ${columns} FROM ${table}` + (filter ? " WHERE " + filter : "");
const parameters = flow && !assessment ? { order_id: flow.order_id, product_id: flow.product_id } : {};
const scores = Object.fromEntries(required.map(skill => [skill, null]));
let words = [];

// run orig read-only query on isolated rows to test the predicate
// independently of the choice of output columns
function keeps(row) {
  const probe = createSnap(table === "employees" ? [row] : [],
    table === "orders" ? [row] : [], { [table]: [row] });
  try {
    installReadOnlyAuthorizer(probe);
    return executeQuery(probe, sql, parameters).rows.length === 1;
  } finally {
    probe.close();
  }
}

function inspectFilter() {
  if (!words.includes("WHERE")) {
    scores.WHERE = false;
    return;
  }
  if (id === 5) {
    const row = { order_id: flow.order_id, product_id: 101, product_name: "Ink",
      required_quantity: 2, selected_quantity: 2, damaged_quantity: 0 };
    const mismatch = { ...row, selected_quantity: 1 };
    const damaged = { ...row, damaged_quantity: 1 };
    const other = { ...row, order_id: flow.order_id + 100 };
    const hasAnd = words.includes("AND");
    const hasOr = words.includes("OR");
    const clean = keeps(row);
    const wrongCount = keeps(mismatch);
    const damage = keeps(damaged);
    const both = keeps({ ...damaged, selected_quantity: 1 });
    const outsideCount = keeps({ ...other, selected_quantity: 1 });
    const outsideDamage = keeps({ ...other, damaged_quantity: 1 });
    const outsideBoth = keeps({ ...other, selected_quantity: 1, damaged_quantity: 1 });
    // Compare identical items across orders. A missing pair of parentheses
    // lets one problem through even when the order restriction is valid.
    const distinguishes = wrongCount !== outsideCount || damage !== outsideDamage ||
      both !== outsideBoth || clean !== keeps(other);
    scores.WHERE = distinguishes && (clean || wrongCount || damage || both);
    scores.AND = hasAnd ? null : false;
    scores.OR = hasOr ? null : false;
    if (hasOr && !clean && (wrongCount || damage || both)) scores.OR = wrongCount && damage && both;
    if (scores.WHERE) {
      if (hasAnd) scores.AND = !outsideCount && !outsideDamage && !outsideBoth;
      if (hasOr && !clean && scores.OR === null) scores.OR = false;
      if (clean && hasAnd && hasOr && scores.AND) scores.OR = false;
    }
    return;
  }
  const examples = {
    2: [employees[0], { available: 1 }, { available: 0 }],
    3: [orders[0], { status: "available" }, { status: "completed" }],
    4: [tables.supplier_offers?.[0], { product_id: flow?.product_id }, { product_id: flow?.product_id + 100 }],
    6: [tables.reviews?.[0], { order_id: flow?.order_id }, { order_id: flow?.order_id + 100 }],
  };
  const [base, yes, no] = examples[id];
  scores.WHERE = keeps({ ...base, ...yes }) && !keeps({ ...base, ...no });
}

function syntaxFocus(message) {
  if (!words.includes("SELECT")) return "SELECT";
  if (!words.includes("FROM") || /no such table|near "WHERE".*syntax/i.test(message)) return "FROM";
  const source = words[words.indexOf("FROM") + 1];
  if (/no such column/i.test(message) && Object.values(tasks).some(t =>
      t[1].toUpperCase() === source && t[1] !== table)) return "FROM";
  if (/near "FROM"/i.test(message)) return "SELECT";
  const where = words.indexOf("WHERE");
  const column = /no such column: (?:\w+\.)?(\w+)/i.exec(message)?.[1]?.toUpperCase();
  if (where < 0 && filter && /near /i.test(message) && words.includes(table.toUpperCase()))
    return "WHERE";
  if (where < 0 || (column && words.indexOf(column) < where)) return "SELECT";
  return words.slice(where, column ? words.indexOf(column) : undefined).reverse().find(word => required.includes(word)) || "WHERE";
}

let db;
try {
  words = inspectSql(sql);
  db = createSnap(employees, orders, tables);
  const reads = new Set();
  installReadOnlyAuthorizer(db, reads);
  const actual = executeQuery(db, sql, parameters);
  if (assessment) {
    const source = reads.has(flow.table) && words.includes("FROM");
    const predicate = words.slice(words.indexOf("WHERE") + 1);
    const filter = ["WHERE", "AND", "OR"].includes(flow.skill);
    const correct = source && (!filter || (words.includes("WHERE") &&
      (flow.skill === "WHERE" || predicate.includes(flow.skill)))) &&
      sameRows(actual, executeQuery(db, flow.reference));
    parentPort.postMessage({ ok:true, columns:actual.columns, rows:actual.rows, correct });
    return;
  }
  if (lookup) {
    if (!reads.has("employees")) throw Error("Use FROM employees to look up worker IDs.");
    parentPort.postMessage({ ok: true, columns: actual.columns, rows: actual.rows });
    return;
  }
  const sourceOK = words.includes("FROM") && reads.has(table);
  const expected = executeQuery(db, reference, parameters);
  const matches = sameRows(actual, expected);
  const predicate = words.includes("WHERE") ? words.slice(words.indexOf("WHERE") + 1) : [];
  const missing = required.find(skill => !(["AND", "OR"].includes(skill) ? predicate : words).includes(skill));
  if (extra) {
    scores[id] = sourceOK && !missing && matches;
    if (scores[id] && ["AND", "OR", "WHERE"].includes(id)) {

      // Include counterexamples alsa if current staff happens to fit a weaker condition
      const probe = { ...employees[0], daily_wage: 4, hire_cost: 12, type: "Human" };
      if (id === "AND") scores[id] = keeps(probe) && !keeps({ ...probe, daily_wage: 3 }) &&
        !keeps({ ...probe, hire_cost: 15 });
      if (id === "OR") scores[id] = keeps(probe) && keeps({ ...probe, type: "Skeleton" }) &&
        !keeps({ ...probe, type: "Orc" });
      if (id === "WHERE") scores[id] = keeps(probe) && !keeps({ ...probe, daily_wage: 3 });
    }
  } else {
    scores.FROM = sourceOK;
    if (sourceOK) {
      scores.SELECT = words.includes("SELECT") && (matches ||
        (actual.origins.length === expected.columns.length &&
         actual.origins.every((name, i) => name === expected.columns[i])));
      if (filter) inspectFilter();
    }

    if (!matches && Object.values(scores).every(Boolean)) {
      scores[filter ? "WHERE" : "SELECT"] = false;
    }
  }
  const focus = !sourceOK && !extra ? "FROM" :
    required.find(skill => scores[skill] === false);
  const correct = !focus && matches;
  const errorType = correct ? null : missing ? "missing_construct" : matches ? "filter" : "wrong_result";
  const messages = {
    SELECT: "Check the selected columns and their order.",
    FROM: "Check the source table after FROM.",
    WHERE: "Check which rows your WHERE condition keeps.",
    AND: extra ? "Both wage and hiring cost conditions must hold." : "Apply the order restriction to both kinds of problems.",
    OR: extra ? "Include both Human and Skeleton employees." : "Include quantity mismatches and damage, even when only one occurs.",
  };
  const message = correct ? "Correct! Your query meets the task requirements." :
    (matches && !missing ? "The result matches here but fails on other examples. " : "") +
    (missing === focus ? `Use ${missing} in this exercise.` : messages[focus]);
  parentPort.postMessage({ ok: true, errorType, scores, focus, columns: actual.columns,
    rows: actual.rows, feedback: { correct, message } });
} catch (error) {
  const errorType = /authorized|prohibited|one SQL statement/i.test(error.message) ? "blocked"
    : /exceeds|too large/i.test(error.message) ? "limit"
    : /no such (table|column)/i.test(error.message) ? "schema" : "syntax";
  let focus = extra ? id : syntaxFocus(error.message);
  if (!required.includes(focus)) focus = required[0];
  if (["blocked", "limit"].includes(errorType)) focus = null;
  else scores[focus] = false;
  parentPort.postMessage({ ok: false, errorType, scores, focus, message: `Query error: ${error.message}` });
} finally {
  if (db) db.close();
}
