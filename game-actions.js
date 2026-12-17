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
    SELECT id, name, type, daily_wage, shift_hours, COALESCE(start_hour,8) AS start_hour
    FROM employee_records LEFT JOIN shifts ON employee_id=id
    WHERE status = 'hired'
    ORDER BY id
  `,
    )
    .all();

  for (const worker of hiredEmp) {
    const elapsed = (company.current_hour - worker.start_hour + 24) % 24;
    worker.sleeping = elapsed >= worker.shift_hours;
    worker.nextShift = 24 - elapsed;
  }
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
    creditLimit: CREDIT_LIM,
    orderFlow,
    currentExercise: currentEx,
    canHire: completed.has(2) && hiredEmp.length < 2 && candidates.length > 0,
    candidates,
    hiredEmployees: hiredEmp,
    availableOrders: completed.has(3) ? db.prepare(`
      WITH needs AS (
        SELECT i.order_id, i.product_id, i.quantity, p.name, p.weight,
               max(0, i.quantity - s.quantity) AS missing
        FROM order_item_records i
        JOIN product_catalog p ON p.id = i.product_id
        JOIN stock s ON s.product_id = i.product_id
      )
      SELECT o.id, c.name AS customer, o.payment, o.deadline_days,
        group_concat(n.name || ' × ' || n.quantity, char(10) ORDER BY n.name) AS items,
        sum((SELECT min(offer.unit_price * n.missing +
                        ((n.weight * n.missing + 9) / 10) * supplier.tariff)
             FROM supplier_offers offer JOIN supplier_catalog supplier ON supplier.id = offer.supplier_id
             WHERE offer.product_id = n.product_id)) AS cost
      FROM order_catalog o
      JOIN customer_catalog c ON c.id = o.customer_id
      JOIN needs n ON n.order_id = o.id
      WHERE o.status = 'available'
      GROUP BY o.id ORDER BY c.name COLLATE NOCASE, o.id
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

    db.prepare("INSERT OR REPLACE INTO shifts VALUES(?,?)").run(employeeId, state.company.current_hour);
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
    if (state.orderFlow || state.currentExercise !== null || !state.availableOrders.some(order => order.id === orderId)) {
      throw new Error("This order is not available.");
    }
    if (!state.hiredEmployees.length) throw new Error("Hire an employee first.");
    require("./order-flow").checkpoint(db, orderId);
    const time = `day ${state.company.current_day} ${String(state.company.current_hour).padStart(2, "0")}:00`;
    db.prepare("UPDATE order_catalog SET status = 'accepted', accepted_at = ? WHERE id = ?").run(time, orderId);
    require("./order-flow").beginFlow(db, orderId);
    db.exec("COMMIT");
    return { message: "Order accepted. Choose a product in Actions.", state: getGameState(db) };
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
