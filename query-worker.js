const { parentPort, workerData } = require("node:worker_threads");
const { DatabaseSync, constants } = require("node:sqlite");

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

  return {
    hasSelect: words.includes("SELECT"),
    hasWhere: words.includes("WHERE"),
  };
}

function createSnap(employees) {
  const db = new DatabaseSync(":memory:");

  db.exec(`
    CREATE TABLE employees (
      id INTEGER,
      name TEXT,
      type TEXT,
      available INTEGER,
      hire_cost INTEGER,
      daily_wage INTEGER
    )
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

  return db;
}

function installReadOnlyAuthorizer(db) {
  db.setAuthorizer((action, arg1, arg2, databaseName) => {
    if (action === constants.SQLITE_SELECT) return constants.SQLITE_OK;

    if (action === constants.SQLITE_READ) {
      const allowed =
        (databaseName === "main" || (databaseName === null && arg2 === "")) &&
        arg1 === "employees";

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

function executeQuery(db, sql) {
  const statement = db.prepare(sql);

  statement.setReturnArrays(true);

  const columns = statement.columns().map((column) => column.name);

  if (columns.length === 0) throw new Error("The query must return columns");

  if (columns.length > M_COLUMNS)
    throw new Error(`The result exceeds ${M_COLUMNS} columns`);

  const rows = [];

  for (const row of statement.iterate()) {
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

  return { columns, rows };
}

function sameRows(actual, expected) {
  if (
    actual.columns.length !== expected.columns.length ||
    actual.rows.length !== expected.rows.length
  ) {
    return false;
  }

  // sort serialized rows to ignore row order while preserving duplicates
  const actualRows = actual.rows.map(JSON.stringify).sort();
  const expcRows = expected.rows.map(JSON.stringify).sort();

  return actualRows.every((row, index) => row === expcRows[index]);
}

let db;

try {
  const { sql, employees, exId: exerciseId = 1 } = workerData;

  const inspection = inspectSql(sql);

  db = createSnap(employees);
  installReadOnlyAuthorizer(db);

  const actual = executeQuery(db, sql);

  const exercises = {
    1: {
      reference: "SELECT name, type FROM employees",
      success: "Correct! You displayed the employees names and types!",
    },

    2: {
      reference: `
        SELECT id, name, type
        FROM employees
        WHERE available = 1
      `,
      success: "Correct! You found the available employees!",
    },
  };

  const exercise = exercises[exerciseId];

  if (!exercise) {
    throw new Error("This exercise is not available yet.");
  }

  const expected = executeQuery(db, exercise.reference);

  let feedback;

  if (!inspection.hasSelect) {
    feedback = {
      correct: false,
      message: "Use SELECT in your query",
    };
  } else if (exerciseId === 2 && !inspection.hasWhere) {
    feedback = {
      correct: false,
      message: "Use WHERE to filter the employees",
    };
  } else if (sameRows(actual, expected)) {
    feedback = {
      correct: true,
      message: exercise.success,
    };
  } else {
    feedback = {
      correct: false,
      message: "The query ran, but the result does not match the task.",
    };
  }

  parentPort.postMessage({
    ok: true,
    columns: actual.columns,
    rows: actual.rows,
    feedback,
  });
} catch (error) {
  parentPort.postMessage({
    ok: false,
    message: `Query error: ${error.message}`,
  });
} finally {
  if (db) {
    db.close();
  }
}
