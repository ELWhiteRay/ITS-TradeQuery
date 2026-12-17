const assert = require("node:assert/strict");
const { createGame } = require("./database");

const db = createGame(":memory:", "Test Company");

try {
  // test the State
  const company = db
    .prepare(
      `
    SELECT name, gold, current_day, current_hour
    FROM company
  `,
    )
    .get();

  assert.equal(company.name, "Test Company");
  assert.equal(company.gold, 100);
  assert.equal(company.current_day, 1);
  assert.equal(company.current_hour, 8);

  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM employees").get().n, 4);

  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM employee_records WHERE status = 'hired'",
      )
      .get().n,
    0,
  );

  assert.equal(db.prepare("SELECT SUM(stock) AS n FROM products").get().n, 0);

  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM products").get().n, 10);

  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM suppliers WHERE available = 1").get()
      .n,
    5,
  );

  assert.equal(
    db
      .prepare("SELECT COUNT(DISTINCT product_id) AS n FROM supplier_offers")
      .get().n,
    10,
  );

  assert.equal(
    db
      .prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'available'")
      .get().n,
    5,
  );

  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM exercise_progress").get().n,
    12,
  );

  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);

  // each order nontains some products
  assert.equal(
    db
      .prepare(
        `
      SELECT COUNT(*) AS n
      FROM order_catalog AS o
      WHERE NOT EXISTS (
        SELECT 1
        FROM order_item_records AS i
        WHERE i.order_id = o.id
      )
    `,
      )
      .get().n,
    0,
  );

  // for repeated test create a temporary State
  // order is taken - one nail too much
  db.exec(`
    UPDATE order_catalog
    SET status = 'accepted', accepted_at = 'day 1 08:00'
    WHERE id = 1;

    INSERT INTO assembly_units (order_id, product_id, damaged)
    VALUES
      (1, 1, 0),
      (1, 1, 0),
      (1, 6, 0),
      (1, 6, 0),
      (1, 6, 0),
      (1, 3, 0);
  `);

  // ex1: names and dype employee
  const task1 = db
    .prepare(
      `
    SELECT name, type
    FROM employees
  `,
    )
    .all();

  assert.equal(task1.length, 4);

  // ex2: available employees
  const task2 = db
    .prepare(
      `
    SELECT id, name, type
    FROM employees
    WHERE available = 1
  `,
    )
    .all();

  assert.equal(task2.length, 4);

  // ex3: available orders.
  const task3 = db
    .prepare(
      `
    SELECT id, payment
    FROM orders
    WHERE status = 'available'
  `,
    )
    .all();

  assert.ok(task3.length >= 4);

  // ex4: offre for the selected item
  const task4 = db
    .prepare(
      `
    SELECT supplier_id, unit_price
    FROM supplier_offers
    WHERE product_id = ?
  `,
    )
    .all(1);

  assert.ok(task4.length > 0);

  // ex5: mistakes in the prepared order
  const task5 = db
    .prepare(
      `
    SELECT
      product_name,
      required_quantity,
      selected_quantity,
      damaged_quantity
    FROM assembly_check
    WHERE order_id = ?
      AND (
        required_quantity <> selected_quantity
        OR damaged_quantity > 0
      )
  `,
    )
    .all(1);

  assert.equal(task5.length, 1);
  assert.equal(task5[0].product_name, "Nails");
  assert.equal(task5[0].required_quantity, 0);
  assert.equal(task5[0].selected_quantity, 1);

  // check damaged items
  db.exec(`
    UPDATE assembly_units
    SET damaged = 1
    WHERE id = (
      SELECT MIN(id)
      FROM assembly_units
      WHERE order_id = 1 AND product_id = 1
    )
  `);

  const damaged = db
    .prepare(
      `
    SELECT damaged_quantity
    FROM assembly_check
    WHERE order_id = ? AND product_id = ?
  `,
    )
    .get(1, 1);

  assert.equal(damaged.damaged_quantity, 1);

  // create test review
  db.exec(`
    UPDATE order_catalog
    SET status = 'completed'
    WHERE id = 1;

    INSERT INTO review_records (order_id, stars, text)
    VALUES (1, 5, 'The potions arrived safely.');
  `);

  // ex6: post review
  const task6 = db
    .prepare(
      `
    SELECT stars, text
    FROM reviews
    WHERE order_id = ?
  `,
    )
    .all(1);

  assert.equal(task6.length, 1);
  assert.equal(task6[0].stars, 5);

  // ex7: avaliable orders and klients
  const task7 = db
    .prepare(
      `
    SELECT orders.id, customers.name
    FROM orders
    JOIN customers ON orders.customer_id = customers.id
    WHERE orders.status = 'available'
  `,
    )
    .all();

  assert.equal(task7.length, task3.length);

  // ex8: items and counts for selected oreder
  const task8 = db
    .prepare(
      `
    SELECT products.name, order_items.quantity
    FROM order_items
    JOIN products ON order_items.product_id = products.id
    WHERE order_items.order_id = ?
  `,
    )
    .all(1);

  assert.equal(task8.length, 2);

  const quantities = Object.fromEntries(
    task8.map((row) => [row.name, row.quantity]),
  );

  assert.equal(quantities["Love potion"], 2);
  assert.equal(quantities.Candles, 3);

  // ex9: salers and prices for slected items
  const task9 = db
    .prepare(
      `
    SELECT suppliers.name, supplier_offers.unit_price
    FROM supplier_offers
    JOIN suppliers
      ON supplier_offers.supplier_id = suppliers.id
    WHERE supplier_offers.product_id = ?
      AND suppliers.available = 1
  `,
    )
    .all(1);

  assert.equal(task9.length, task4.length);

  // ex10: amount avaliable orders
  const task10 = db
    .prepare(
      `
    SELECT COUNT(*) AS order_count
    FROM orders
    WHERE status = 'available'
  `,
    )
    .get();

  assert.equal(task10.order_count, task3.length);

  // ex11: sum for selected order
  const task11 = db
    .prepare(
      `
    SELECT SUM(quantity) AS total_units
    FROM order_items
    WHERE order_id = ?
  `,
    )
    .get(1);

  assert.equal(task11.total_units, 5);

  // ex12: klient and review
  const task12 = db
    .prepare(
      `
    SELECT customers.name, reviews.stars, reviews.text
    FROM orders
    JOIN customers ON orders.customer_id = customers.id
    JOIN reviews ON reviews.order_id = orders.id
    WHERE orders.id = ?
  `,
    )
    .all(1);

  assert.equal(task12.length, 1);
  assert.equal(task12[0].name, "Morgana the Witch");
  assert.equal(task12[0].stars, 5);

  console.log("checks complited");
  console.log("examples for 12 tasks are complited");
} finally {
  db.close();
}
