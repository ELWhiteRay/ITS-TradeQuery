const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createGame } = require("./database");
const game = require("./game-actions");
const flow = require("./order-flow");
const tutor = require("./tutor");

function setup(t) {
  const db = createGame(":memory:", "Recovery test");
  t.after(() => db.close());
  flow.initialize(db);
  tutor.initialize(db);
  game.completeExercise(db, 1);
  game.completeExercise(db, 2);
  return db;
}

function dismiss(db, employeeId) {
  return tutor.dismissal(db, { employeeId, sql: "DELETE FROM employees WHERE id=" + employeeId });
}

test("Lookup is read-only and the last worker needs an affordable replacement", async t => {
  const db = setup(t);
  game.hireEmployee(db, 1);
  db.exec("UPDATE company SET gold=-10");
  assert.throws(() => dismiss(db, 1), /last worker/);
  db.exec("UPDATE company SET gold=95");
  dismiss(db, 1);
  for (const id of [2, 3]) {
    game.hireEmployee(db, id);
    assert.ok(dismiss(db, id).correct);
  }
  game.hireEmployee(db, 4);
  const lookup = sql => tutor.dismissal(db, { employeeId: 4, sql });
  assert.deepEqual((await lookup("SELECT id FROM employees WHERE name='Bones'")).rows, [[4]]);
  await assert.rejects(lookup("SELECT id FROM employees; DELETE FROM employees"));
  assert.throws(() => dismiss(db, 4), /last worker/);
  assert.equal(game.getGameState(db).hiredEmployees.length, 1);
});

test("Inspect partial stock, reorder, then rewind without losing tutoring history", async t => {
  const db = setup(t);
  game.hireEmployee(db, 4);
  game.completeExercise(db, 3);
  const before = game.getGameState(db);
  const id = before.availableOrders[0].id;
  game.acceptOrder(db, id);
  const [first, second] = flow.state(db).items;
  flow.chooseProduct(db, first.product_id);
  await tutor.submit(db, { sql: "SELECT name FROM employees" });
  game.completeExercise(db, 4);
  const buy = item => {
    const offer = flow.state(db).offers.find(o => o.product_id === item.product_id);
    flow.buy(db, offer.supplier_id, item.product_id, 1);
  };
  buy(first);
  flow.advance(db, 48);
  assert.throws(() => flow.assemble(db, 4, [{productId:first.product_id, quantity:0}]), /at least one/);
  flow.assemble(db, 4, [{productId:first.product_id, quantity:1}]);
  flow.advance(db, flow.state(db).assembly_due);
  assert.throws(() => buy(second));
  game.completeExercise(db, 5);
  buy(second);
  game.hireEmployee(db, 1);
  dismiss(db, 1);
  const history = tutor.report(db);
  assert.equal(history.exercises[3].attempts, 1);
  assert.throws(() => flow.restart(db, id + 1));
  flow.restart(db, id);
  assert.deepEqual(game.getGameState(db), before);
  assert.deepEqual({...tutor.report(db).exercises[3]}, {...history.exercises[3], completed:0});
  assert.equal(db.prepare("SELECT count(*) AS n FROM dismissal_attempts").get().n, 1);
  for (const table of ["deliveries", "assembly_units", "order_checkpoints"])
    assert.equal(db.prepare("SELECT count(*) AS n FROM " + table).get().n, 0);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});
