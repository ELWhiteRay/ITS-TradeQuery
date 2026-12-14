const CREDIT_LIM = -20;

function getGameState(db) {
  const company = db
    .prepare(
      `
    SELECT name, gold, current_day, current_hour
    FROM company
    WHERE id = 1
  `,
    )
    .get();

  const progress = db
    .prepare(
      `
    SELECT exercise_id, completed
    FROM exercise_progress
    WHERE exercise_id IN (1, 2)
    ORDER BY exercise_id
  `,
    )
    .all();

  const candidates = db
    .prepare(
      `
    SELECT
        id,
        name,
        type,
        hire_cost,
        daily_wage,
        age_days
    FROM employee_records
    WHERE status = 'candidate'
        AND available = 1
    ORDER BY id
  `,
    )
    .all();

  const hiredEmp = db
    .prepare(
      `
    SELECT id, name, type, daily_wage
    FROM employee_records
    WHERE status = 'hired'
    ORDER BY id
  `,
    )
    .all();

  const completed = new Set(
    progress.filter((row) => row.completed === 1).map((row) => row.exercise_id),
  );

  let currentEx = null;

  if (!completed.has(1)) {
    currentEx = 1;
  } else if (!completed.has(2)) {
    currentEx = 2;
  }

  return {
    company,
    currentExercise: currentEx,
    canHire: completed.has(2) && hiredEmp.length < 2,
    candidates,
    hiredEmployees: hiredEmp,
  };
}

function completeEx(db, exerciseId) {
  const state = getGameState(db);

  // The result must stilfl belong to the current exercise.
  if (state.currentExercise !== exerciseId) return false;
  db.prepare(
    `
    UPDATE exercise_progress
    SET completed = 1
    WHERE exercise_id = ?
  `,
  ).run(exerciseId);

  return true;
}

function hireEmp(db, employeeId) {
  if (!Number.isSafeInteger(employeeId) || employeeId < 1)
    throw new Error("Choose a valid employee.");

  db.exec("BEGIN IMMEDIATE");

  try {
    const state = getGameState(db);

    if (state.currentExercise !== null)
      throw new Error("Complete current SQL exercise first.");

    // This first playable path allows one init hire
    if (!state.canHire)
      throw new Error("No more employees can be hired right now.");

    const employee = db
      .prepare(
        `
        SELECT id, name, type, hire_cost, status, available
        FROM employee_records
        WHERE id = ?
    `,
      )
      .get(employeeId);

    if (
      !employee ||
      employee.status !== "candidate" ||
      employee.available !== 1
    )
      throw new Error("This employee is not available for hire.");

    if (state.hiredEmployees.length >= 2)
      throw new Error("The company already has two employees.");

    const newBalance = state.company.gold - employee.hire_cost;

    if (newBalance < CREDIT_LIM)
      throw new Error("Hiring this employee would exceed the credit limit.");

    db.prepare(
      `
        UPDATE company
        SET gold = ?
        WHERE id = 1
    `,
    ).run(newBalance);

    db.prepare(
      `
        UPDATE employee_records
        SET status = 'hired'
        WHERE id = ?
    `,
    ).run(employeeId);

    db.exec("COMMIT");

    return {
      message: `${employee.name} has joined the company.`,
      state: getGameState(db),
    };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

module.exports = {
  getGameState,
  completeExercise: completeEx,
  hireEmployee: hireEmp,
};
