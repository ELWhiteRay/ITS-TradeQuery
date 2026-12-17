const { getGameState } = require('./game-actions');

function initialize(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS shifts (
      employee_id INTEGER PRIMARY KEY REFERENCES employee_records(id), start_hour INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS order_checkpoints (
      id INTEGER PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES order_catalog(id),
      snapshot TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS first_order_flow (
      id INTEGER PRIMARY KEY CHECK(id = 1), order_id INTEGER NOT NULL REFERENCES order_catalog(id),
      product_id INTEGER REFERENCES product_catalog(id), assembly_status TEXT NOT NULL DEFAULT 'none',
      assembly_due INTEGER, worker_id INTEGER REFERENCES employee_records(id)
    );
    CREATE TABLE IF NOT EXISTS deliveries (
      id INTEGER PRIMARY KEY, supplier_id INTEGER NOT NULL REFERENCES supplier_catalog(id),
      product_id INTEGER NOT NULL REFERENCES product_catalog(id), quantity INTEGER NOT NULL CHECK(quantity > 0),
      arrival_hour INTEGER NOT NULL, received INTEGER NOT NULL DEFAULT 0 CHECK(received IN (0, 1))
    );
  `);
  const accepted = db.prepare("SELECT id FROM order_catalog WHERE status = 'accepted' ORDER BY id LIMIT 1").get();
  if (accepted) beginFlow(db, accepted.id);
}
function now(db) {
  const c = db.prepare('SELECT current_day, current_hour FROM company').get();
  return (c.current_day - 1) * 24 + c.current_hour;
}
function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
// Only game state is rewound. Tutor events, ratings and dismissal attempts stay intact.
const savedTables = ["company", "employee_records", "shifts", "stock", "supplier_catalog",
  "order_catalog", "assembly_units", "review_records", "exercise_progress", "deliveries"];

function checkpoint(db, orderId) {
  const snapshot = Object.fromEntries(savedTables.map(table =>
    [table, db.prepare("SELECT * FROM " + table).all()]));
  db.prepare("INSERT INTO order_checkpoints (order_id, snapshot) VALUES (?, ?)").run(orderId, JSON.stringify(snapshot));
}

function restart(db, orderId) {
  return transaction(db, () => {
    const current = flow(db);
    if (!current || current.order_id !== orderId ||
        !db.prepare("SELECT 1 FROM order_catalog WHERE id=? AND status='accepted'").get(orderId))
      throw Error("Only an active order can be restarted.");
    const saved = db.prepare("SELECT * FROM order_checkpoints WHERE order_id=? ORDER BY id DESC LIMIT 1").get(orderId);
    if (!saved) throw Error("No checkpoint exists for this order.");
    const snapshot = JSON.parse(saved.snapshot);
    db.exec("PRAGMA defer_foreign_keys=ON; DELETE FROM first_order_flow");
    for (const table of savedTables) {
      // Older checkpoints predate shifts and deliveries.
      if (!snapshot[table] && table === "shifts") {
        db.exec("DELETE FROM shifts WHERE employee_id NOT IN (SELECT id FROM employee_records WHERE status='hired')");
        continue;
      }
      const rows = snapshot[table] ?? (table === "deliveries" ? [] : null);
      if (!Array.isArray(rows)) throw Error("Incomplete checkpoint. Your game has not changed.");
      db.exec("DELETE FROM " + table);
      if (!rows.length) continue;
      const keys = db.prepare("SELECT * FROM " + table).columns().map(c => c.name);
      const insert = db.prepare("INSERT INTO " + table + " VALUES (" + keys.map(() => "?").join() + ")");
      for (const row of rows) insert.run(...keys.map(k => row[k]));
    }
    db.prepare("DELETE FROM order_checkpoints WHERE id=?").run(saved.id);
  });
}

function flow(db) { return db.prepare('SELECT * FROM first_order_flow WHERE id = 1').get(); }
function beginFlow(db, orderId) {
  db.prepare('INSERT OR IGNORE INTO first_order_flow(id, order_id) VALUES (1, ?)').run(orderId);
}
function state(db) {
  const f = flow(db);
  if (!f) return null;
  return {
    ...f,
    items: db.prepare(`SELECT i.product_id, p.name, i.quantity, s.quantity AS stock,
      (SELECT COUNT(*) FROM assembly_units a WHERE a.order_id = i.order_id AND a.product_id = i.product_id) AS selected
      FROM order_item_records i JOIN product_catalog p ON p.id = i.product_id
      JOIN stock s ON s.product_id = i.product_id WHERE i.order_id = ? ORDER BY i.product_id`).all(f.order_id),
    stock: db.prepare('SELECT p.id AS product_id, p.name, s.quantity FROM stock s JOIN product_catalog p ON p.id=s.product_id WHERE s.quantity>0 ORDER BY p.id').all(),
    offers: db.prepare(`SELECT o.supplier_id, s.name, o.product_id, o.unit_price, s.delivery_hours, s.tariff,
      p.name AS product_name, p.weight FROM supplier_offers o JOIN supplier_catalog s ON s.id=o.supplier_id
      JOIN product_catalog p ON p.id=o.product_id WHERE o.product_id IN (SELECT product_id FROM order_item_records WHERE order_id = ?)`).all(f.order_id),
    deliveries: db.prepare(`SELECT d.*, p.name AS product_name, s.name AS supplier_name FROM deliveries d
      JOIN product_catalog p ON p.id=d.product_id JOIN supplier_catalog s ON s.id=d.supplier_id WHERE received = 0`).all(),
    assembly: db.prepare('SELECT * FROM assembly_check WHERE order_id = ?').all(f.order_id),
    review: db.prepare('SELECT stars, text FROM review_records WHERE order_id = ?').get(f.order_id) || null,
    now: now(db),
  };
}
function chooseProduct(db, productId) {
  return transaction(db, () => {
    const f = flow(db);
    if (!f || !Number.isSafeInteger(productId) || !db.prepare('SELECT 1 FROM order_item_records WHERE order_id = ? AND product_id = ?').get(f.order_id, productId)) throw Error('Choose a product required by the accepted order.');
    if (db.prepare('SELECT completed FROM exercise_progress WHERE exercise_id = 4').get().completed) throw Error('The supplier exercise is already complete.');
    db.prepare('UPDATE first_order_flow SET product_id = ? WHERE id = 1').run(productId);
  });
}
function buy(db, supplierId, productId, quantity) {
  return transaction(db, () => {
    const f = flow(db), s = getGameState(db);
    if (!f || !db.prepare('SELECT completed FROM exercise_progress WHERE exercise_id=4').get().completed || f.assembly_status === 'in_progress' || f.review ||
        (f.assembly_status === 'completed' && s.currentExercise === 5))
      throw Error('Finish the current exercise or assembly before buying goods.');
    if (![supplierId, productId, quantity].every(Number.isSafeInteger) || quantity <= 0 || quantity > 1000) throw Error('Enter a valid quantity.');
    if (!s.hiredEmployees.length) throw Error('An available employee is required.');
    if (!db.prepare("SELECT 1 FROM employee_records WHERE status='hired' AND available=1").get()) throw Error('An available employee is required.');
    const offer = db.prepare(`SELECT o.unit_price, s.tariff, s.delivery_hours, p.weight FROM supplier_offers o
      JOIN supplier_catalog s ON s.id=o.supplier_id JOIN product_catalog p ON p.id=o.product_id
      WHERE o.supplier_id=? AND o.product_id=?`).get(supplierId, productId);
    if (!offer || !db.prepare('SELECT 1 FROM order_item_records WHERE order_id=? AND product_id=?').get(f.order_id, productId)) throw Error('This offer is not available for the order.');
    const cost = offer.unit_price * quantity + Math.ceil(offer.weight * quantity / 10) * offer.tariff;
    if (s.company.gold - cost < s.creditLimit) throw Error('This purchase exceeds the credit limit. Reduce the quantity, choose a cheaper supplier or restart the order.');
    db.prepare('UPDATE company SET gold=gold-?').run(cost);
    db.prepare('INSERT INTO deliveries(supplier_id,product_id,quantity,arrival_hour) VALUES(?,?,?,?)').run(supplierId, productId, quantity, now(db) + offer.delivery_hours);
    return cost;
  });
}
function advance(db, target) {

  return transaction(db, () => {
    if (!Number.isSafeInteger(target) || target <= now(db) || target > now(db) + 24 * 30) throw Error('Choose a valid future time.');
    const { hiredEmployees: staff, creditLimit } = getGameState(db);
    if (!staff.length) throw Error("Hire a worker before advancing time.");
    for (let hour = now(db) + 1; hour <= target; hour++) {
      if (hour % 24 === 0) {
        const wage = db.prepare("SELECT COALESCE(SUM(daily_wage),0) AS n FROM employee_records WHERE status='hired'").get().n;
        if (db.prepare('SELECT gold FROM company').get().gold - wage < creditLimit) throw Error('Wages would exceed the credit limit. Time has not changed. Reduce payroll or restart the order.');
        db.prepare('UPDATE company SET gold=gold-?').run(wage);
      }
      if (staff.some(w => (hour - w.start_hour + 24) % 24 < w.shift_hours)) {
        const arrived = db.prepare('SELECT * FROM deliveries WHERE received=0 AND arrival_hour<=?').all(hour);
        for (const delivery of arrived) {
          db.prepare('UPDATE stock SET quantity=quantity+? WHERE product_id=?').run(delivery.quantity, delivery.product_id);
          db.prepare('UPDATE deliveries SET received=1 WHERE id=?').run(delivery.id);
        }
      }
      const f = flow(db);
      if (f && f.assembly_status === 'in_progress' && f.assembly_due <= hour) db.prepare("UPDATE first_order_flow SET assembly_status='completed' WHERE id=1").run();
      db.prepare('UPDATE company SET current_day=?,current_hour=?').run(Math.floor(hour / 24) + 1, hour % 24);
    }
  });
}
function assemble(db, workerId, quantities) {

  return transaction(db, () => {
    const f = flow(db);
    if (!f || f.assembly_status !== 'none' || !db.prepare('SELECT completed FROM exercise_progress WHERE exercise_id=4').get().completed) throw Error('Assembly is not available.');
    const worker = db.prepare("SELECT * FROM employee_records WHERE id=? AND status='hired' AND available=1").get(workerId);
    if (!worker || !Array.isArray(quantities) || quantities.length > 10) throw Error('Choose an available worker and products.');
    let weight = 0; const seen = new Set();
    for (const item of quantities) {
      if (!Number.isSafeInteger(item.productId) || !Number.isSafeInteger(item.quantity) || item.quantity < 0 || item.quantity > 1000 || seen.has(item.productId)) throw Error('Enter valid product quantities.');
      seen.add(item.productId);
      const p = db.prepare('SELECT p.weight,s.quantity FROM product_catalog p JOIN stock s ON s.product_id=p.id WHERE p.id=?').get(item.productId);
      if (!p || p.quantity < item.quantity) throw Error('There is not enough stock.');
      weight += p.weight * item.quantity;
      db.prepare('UPDATE stock SET quantity=quantity-? WHERE product_id=?').run(item.quantity,item.productId);
      for (let n=0; n<item.quantity; n++) db.prepare('INSERT INTO assembly_units(order_id,product_id,damaged) VALUES(?,?,0)').run(f.order_id,item.productId);
    }
    if (!quantities.some(item => item.quantity > 0))
      throw Error("Select at least one unit to pack. Increase a quantity above zero.");
    const mismatches = db.prepare('SELECT COUNT(*) AS n FROM assembly_check WHERE order_id=? AND (required_quantity<>selected_quantity OR damaged_quantity>0)').get(f.order_id).n;
    if (!mismatches) {
      // Leave one unit on the shelf for the inspection exercise.
      const unit = db.prepare('DELETE FROM assembly_units WHERE id=(SELECT MIN(id) FROM assembly_units WHERE order_id=?) RETURNING product_id').get(f.order_id);
      db.prepare('UPDATE stock SET quantity=quantity+1 WHERE product_id=?').run(unit.product_id);
    }
    const speed = weight >= 20 ? worker.heavy_speed : worker.light_speed;
    const shift = getGameState(db).hiredEmployees.find(w => w.id === workerId);
    if (shift.sleeping) throw Error("This worker is asleep. Advance to the next shift.");
    const hours = Math.ceil(weight / speed);
    const elapsed = 24 - shift.nextShift;
    const breaks = Math.floor(Math.max(0, elapsed + hours - 1) / shift.shift_hours);
    const duration = hours + breaks * (24 - shift.shift_hours);
    db.prepare('UPDATE first_order_flow SET assembly_status=?, assembly_due=?, worker_id=? WHERE id=1').run(duration ? 'in_progress' : 'completed', now(db)+duration,workerId);
  });
}
function correct(db, productId, change) {
  return transaction(db, () => {
    const f=flow(db);
    if (!f || f.assembly_status!=='completed' || !db.prepare('SELECT completed FROM exercise_progress WHERE exercise_id=5').get().completed || !Number.isSafeInteger(productId) || ![-1,1].includes(change)) throw Error('Correction is not available.');
    if (change===-1) {
      const unit=db.prepare('SELECT id,damaged FROM assembly_units WHERE order_id=? AND product_id=? ORDER BY damaged DESC,id LIMIT 1').get(f.order_id,productId);
      if (!unit) throw Error('There is no selected unit to remove.');
      db.prepare('DELETE FROM assembly_units WHERE id=?').run(unit.id);
      if (!unit.damaged) db.prepare('UPDATE stock SET quantity=quantity+1 WHERE product_id=?').run(productId);
    } else {
      const result=db.prepare('UPDATE stock SET quantity=quantity-1 WHERE product_id=? AND quantity>0').run(productId);
      if (!result.changes) throw Error('No units left. Buy the missing product and advance to delivery before adding it.');
      db.prepare('INSERT INTO assembly_units(order_id,product_id,damaged) VALUES(?,?,0)').run(f.order_id,productId);
    }
  });
}
function ship(db) {
  return transaction(db, () => {
    const f=flow(db);
    if (!f || f.assembly_status!=='completed' || !db.prepare('SELECT completed FROM exercise_progress WHERE exercise_id=5').get().completed) throw Error('Complete the inspection first.');
    if (!getGameState(db).hiredEmployees.some(w => !w.sleeping)) throw Error("Hire a worker or wait for the next shift.");
    if (db.prepare('SELECT 1 FROM assembly_check WHERE order_id=? AND (required_quantity<>selected_quantity OR damaged_quantity>0)').get(f.order_id)) throw Error('Correct every mismatch before shipping the first order.');
    const order=db.prepare("SELECT * FROM order_catalog WHERE id=? AND status='accepted'").get(f.order_id);
    if (!order) throw Error('The order has already been shipped.');
    const acceptedDay=Number(/^day (\d+)/.exec(order.accepted_at)?.[1]);
    if (!Number.isSafeInteger(acceptedDay)) throw Error('The order acceptance time is invalid.');
    const day=db.prepare('SELECT current_day FROM company').get().current_day;
    const lateDays=Math.max(0, day-(acceptedDay+order.deadline_days-1));
    const payment=Math.floor(order.payment*Math.max(0.5,1-0.2*lateDays));
    const stars=Math.max(1,5-(lateDays===0?0:lateDays===1?1:2));
    const text=lateDays ? `Order received ${lateDays} day(s) late.` : 'Order received complete and on time.';
    db.prepare('UPDATE company SET gold=gold+?').run(payment);
    db.prepare("UPDATE order_catalog SET status='completed' WHERE id=?").run(f.order_id);
    db.prepare('INSERT INTO review_records(order_id,stars,text) VALUES(?,?,?)').run(f.order_id,stars,text);
  });
}
module.exports={initialize,checkpoint,restart,beginFlow,state,chooseProduct,buy,advance,assemble,correct,ship};
