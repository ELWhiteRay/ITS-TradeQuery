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
    WHERE exercise_id IN (1, 2, 3, 4, 5, 6)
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

  const orderFlow = require("./order-flow").state(db);
  let currentEx = null;

  if (!completed.has(1)) {
    currentEx = 1;
  } else if (!completed.has(2)) {
    currentEx = 2;
  } else if (hiredEmp.length > 0 && !completed.has(3)) {
    currentEx = 3;
  } else if (orderFlow && orderFlow.product_id && !completed.has(4)) {
    currentEx = 4;
  } else if (orderFlow && orderFlow.assembly_status === "completed" && !completed.has(5)) {
    currentEx = 5;
  } else if (orderFlow && orderFlow.review && !completed.has(6)) {
    currentEx = 6;
  }

  return {
    company,
    orderFlow,
    currentExercise: currentEx,
    canHire: completed.has(2) && hiredEmp.length < 2,
    candidates,
    hiredEmployees: hiredEmp,
    availableOrders: completed.has(3) ? db.prepare(`
      SELECT o.id, c.name AS customer, o.payment, o.deadline_days,
        group_concat(p.name || ' × ' || i.quantity, ', ') AS items
      FROM order_catalog o
      JOIN customer_catalog c ON c.id = o.customer_id
      JOIN order_item_records i ON i.order_id = o.id
      JOIN product_catalog p ON p.id = i.product_id
      WHERE o.status = 'available'
      GROUP BY o.id ORDER BY o.id
    `).all() : [],
    acceptedOrder: db.prepare("SELECT id FROM order_catalog WHERE status = 'accepted' ORDER BY id LIMIT 1").get() || null,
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

    if (state.currentExercise === 1 || state.currentExercise === 2)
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

function acceptOrder(db, orderId) {
  if (!Number.isSafeInteger(orderId) || orderId < 1) throw new Error("Choose a valid order.");
  db.exec("BEGIN IMMEDIATE");
  try {
    const state = getGameState(db);
    if (state.currentExercise !== null || !state.availableOrders.some(order => order.id === orderId)) {
      throw new Error("This order is not available.");
    }
    if (!state.hiredEmployees.length) throw new Error("Hire an employee first.");
    if (db.prepare("SELECT COUNT(*) AS n FROM order_catalog WHERE status = 'accepted'").get().n >= 2) {
      throw new Error("The company already has two active orders.");
    }
    if (state.acceptedOrder && db.prepare("SELECT COUNT(*) AS n FROM review_records").get().n === 0) {
      throw new Error("Another order becomes available after the first review.");
    }
    if (db.prepare("SELECT COUNT(*) AS n FROM review_records").get().n >= 3) {
      throw new Error("No new orders are available after the third review.");
    }
    // Keep a checkpoint before changing the game world.
    const tables = ["company", "employee_records", "stock", "supplier_catalog", "order_catalog", "assembly_units", "review_records", "exercise_progress"];
    const snapshot = Object.fromEntries(tables.map(table => [table, db.prepare(`SELECT * FROM ${table}`).all()]));
    db.prepare("INSERT INTO order_checkpoints (order_id, snapshot) VALUES (?, ?)").run(orderId, JSON.stringify(snapshot));
    const time = `day ${state.company.current_day} ${String(state.company.current_hour).padStart(2, "0")}:00`;
    db.prepare("UPDATE order_catalog SET status = 'accepted', accepted_at = ? WHERE id = ?").run(time, orderId);
    require("./order-flow").beginFlow(db, orderId);
    db.exec("COMMIT");
    return { message: `Order ${orderId} accepted.`, state: getGameState(db) };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

module.exports = {
  getGameState,
  completeExercise: completeEx,
  hireEmployee: hireEmp,
  acceptOrder,
};
