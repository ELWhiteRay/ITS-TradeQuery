const { DatabaseSync } = require("node:sqlite");
const { mkdirSync, openSync, closeSync } = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
// naming: ["product name", weight, price]
const products = [
  ["Love potion", 1, 9],
  ["Bird scales", 1, 4],
  ["Nails", 3, 3],
  ["Planks", 5, 5],
  ["Rope", 2, 4],
  ["Candles", 1, 2],
  ["Iron ingot", 6, 7],
  ["Leather boots", 2, 8],
  ["Energy potion", 1, 7],
  ["Self-sweeping broom", 2, 12],
];

// naming: ["supplier name", hours to deliver, price pro 10 weight for delivery]
const suppliers = [
  ["Sleepy Cauldron", 12, 2],
  ["Feathered Shop", 24, 1],
  ["Rusty Nail", 18, 2],
  ["Three Witches' Sawmill", 36, 1],
  ["Knot and Noose", 12, 3],
  ["Last Candle", 24, 2],
  ["Iron Anvil", 36, 2],
  ["Giant's Boot", 18, 3],
  ["Lively Cauldron", 12, 2],
  ["Broom & Company", 24, 1],
];

const customers = [
  ["Morgana the Witch", "Crooked Tower, Blackthorn Lane"],
  ["Sir Turnip", "Turnip Keep, North Road"],
  ["Grim the Innkeeper", "The Sleeping Dragon, Market Square"],
  ["Lady Raven", "Raven Manor, Old Forest Road"],
  ["Brother Candle", "Abbey of the Last Candle, Chapel Lane"],
];
// Format: [Prie, deadline in Days, [[id of product, amount],...]]
const orderCatalog = [
  [
    53,
    4,
    [
      [1, 2],
      [6, 3],
    ],
  ],
  [
    56,
    5,
    [
      [2, 4],
      [3, 3],
    ],
  ],
  [
    51,
    3,
    [
      [4, 3],
      [5, 2],
    ],
  ],
  [
    58,
    4,
    [
      [7, 2],
      [3, 4],
    ],
  ],
  [
    53,
    5,
    [
      [8, 2],
      [6, 4],
    ],
  ],
  [
    58,
    3,
    [
      [9, 2],
      [2, 3],
    ],
  ],
  [
    53,
    4,
    [
      [10, 1],
      [5, 3],
    ],
  ],
  [
    56,
    5,
    [
      [3, 5],
      [4, 2],
    ],
  ],
  [
    56,
    3,
    [
      [7, 3],
      [6, 2],
    ],
  ],
  [
    51,
    4,
    [
      [1, 1],
      [9, 2],
    ],
  ],
  [
    71,
    5,
    [
      [8, 3],
      [5, 2],
    ],
  ],
  [
    71,
    3,
    [
      [2, 5],
      [10, 1],
    ],
  ],
  [
    75,
    4,
    [
      [4, 4],
      [7, 2],
    ],
  ],
  [
    49,
    5,
    [
      [3, 4],
      [6, 5],
    ],
  ],
  [
    64,
    3,
    [
      [9, 3],
      [8, 1],
    ],
  ],
  [
    73,
    4,
    [
      [10, 2],
      [1, 1],
    ],
  ],
  [
    58,
    5,
    [
      [5, 4],
      [4, 2],
    ],
  ],
  [
    66,
    3,
    [
      [7, 2],
      [8, 2],
    ],
  ],
  [
    64,
    4,
    [
      [2, 4],
      [6, 3],
      [9, 1],
    ],
  ],
  [
    69,
    5,
    [
      [3, 3],
      [4, 2],
      [10, 1],
    ],
  ],
];

// naming: ["name", "type", hire cost, daily wage, shift hours, light speed, heavy speed]
const candidates = [
  ["Grib", "Goblin", 5, 2, 8, 4, 2],
  ["Brug", "Orc", 12, 4, 8, 5, 8],
  ["Mira", "Human", 15, 5, 10, 4, 4],
  ["Bones", "Skeleton", 50, 0, 24, 2, 1],
];

const schema = `
PRAGMA foreign_keys = ON;

CREATE TABLE company (
id INTEGER PRIMARY KEY CHECK (id = 1),
name TEXT NOT NULL CHECK (length(trim(name)) > 0),
gold INTEGER NOT NULL,
current_day INTEGER NOT NULL CHECK (current_day >= 1),
current_hour INTEGER NOT NULL CHECK (current_hour BETWEEN 0 AND 23)
);

CREATE TABLE employee_records (
id INTEGER PRIMARY KEY,
name TEXT NOT NULL,
type TEXT NOT NULL CHECK (type IN ('Goblin', 'Orc', 'Human', 'Skeleton')),
status TEXT NOT NULL CHECK (status IN ('candidate', 'hired', 'fired', 'dead')),
available INTEGER NOT NULL CHECK (available IN (0,1)),
hire_cost INTEGER NOT NULL CHECK (hire_cost >= 0),
daily_wage INTEGER NOT NULL CHECK (daily_wage >= 0),
shift_hours INTEGER NOT NULL CHECK (shift_hours > 0),
light_speed INTEGER NOT NULL CHECK (light_speed > 0),
heavy_speed INTEGER NOT NULL CHECK (heavy_speed > 0),
age_days INTEGER CHECK (age_days IS NULL OR age_days >= 0)
);

CREATE TABLE product_catalog (
id INTEGER PRIMARY KEY,
name TEXT NOT NULL UNIQUE,
weight INTEGER NOT NULL CHECK (weight > 0),
base_price INTEGER NOT NULL CHECk (base_price >= 0)
);

CREATE TABLE  stock (
product_id INTEGER PRIMARY KEY REFERENCES product_catalog(id),
quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0)
);

CREATE TABLE supplier_catalog (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  delivery_hours INTEGER NOT NULL CHECK (delivery_hours > 0),
  tariff INTEGER NOT NULL CHECK (tariff >= 0),
  available INTEGER NOT NULL CHECK (available IN (0, 1))
);

CREATE TABLE offer_catalog (
supplier_id INTEGER NOT NULL REFERENCES supplier_catalog(id),
product_id INTEGER NOT NULL REFERENCES product_catalog(id),
unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
PRIMARY KEY (supplier_id, product_id)
);

CREATE TABLE customer_catalog (
id INTEGER PRIMARY KEY, 
name TEXT NOT NULL, 
address TEXT NoT NULL
);

CREATE TABLE order_catalog (
id INTEGER PRIMARY KEY,
customer_id INTEGER NOT NULL REFERENCES customer_catalog(id),
status TEXT NOT NULL CHECK (status IN ('hidden', 'available', 'accepted', 'completed')),
payment INTEGER NOT NULL CHECK (payment >= 0),
deadline_days INTEGER NOT NULL CHECK (deadline_days > 0),
accepted_at TEXT
  );

CREATE TABLE order_item_records (
product_id INTEGER NOT NULL REFERENCES product_catalog(id),
order_id INTEGER NOT NULL REFERENCES order_catalog(id),
quantity INTEGER NOT NULL CHECK (quantity > 0),
PRIMARY KEY (order_id, product_id)
  );

  -- one line is similar to one positon in order
CREATE TABLE assembly_units (
id INTEGER PRIMARY KEY,
order_id INTEGER NOT NULL REFERENCES order_catalog(id),
product_id INTEGER NOT NULL REFERENCES product_catalog(id),
damaged INTEGER NOT NULL DEFAULT 0 CHECK (damaged IN (0, 1))
);

CREATE TABLE review_records (
order_id INTEGER PRIMARY KEY REFERENCES order_catalog(id),
stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
text TEXT NOT NULL
);

CREATE TABLE exercise_progress (
exercise_id INTEGER PRIMARY KEY CHECK (exercise_id BETWEEN 1 AND 12),
completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1))
);

-- educational performance
CREATE VIEW employees AS
SELECT id, name, type, available, hire_cost, daily_wage
FROM employee_records
WHERE status IN ('candidate', 'hired');

CREATE VIEW products AS
SELECT p.id, p.name, p.weight, s.quantity AS stock
FROM product_catalog AS p
JOIN stock AS s ON s.product_id = p.id;

CREATE VIEW suppliers AS
SELECT id, name, available
FROM supplier_catalog;

CREATE VIEW supplier_offers AS
SELECT o.supplier_id, o.product_id, o.unit_price
FROM offer_catalog AS o
JOIN supplier_catalog AS s ON s.id = o.supplier_id
WHERE s.available = 1;

CREATE VIEW customers AS
SELECT id, name
FROM customer_catalog;

CREATE VIEW orders AS
SELECT id, customer_id, status, payment, accepted_at
FROM order_catalog
WHERE status IN ('available', 'accepted', 'completed');

CREATE VIEW order_items AS
SELECT i.order_id, i.product_id, i.quantity
FROM order_item_records AS i
JOIN order_catalog AS o ON o.id = i.order_id
WHERE o.status IN ('available', 'accepted', 'completed');

CREATE VIEW reviews AS
SELECT order_id, stars, text
FROM review_records;

-- UNION contains also excess inventory 
CREATE VIEW assembly_check AS
WITH positions AS (
SELECT order_id, product_id FROM order_item_records
UNION
SELECT order_id, product_id FROM assembly_units
),
selected AS (
SELECT
order_id,
product_id,
COUNT(*) AS selected_quantity,
SUM(damaged) AS damaged_quantity
FROM assembly_units
GROUP BY order_id, product_id
)
SELECT
pos.order_id,
pos.product_id,
p.name AS product_name,
COALESCE(i.quantity, 0) AS required_quantity,
COALESCE(s.selected_quantity, 0) AS selected_quantity,
COALESCE(s.damaged_quantity, 0) AS damaged_quantity
FROM positions AS pos
JOIN order_catalog AS o ON o.id = pos.order_id
JOIN product_catalog AS p ON p.id = pos.product_id
LEFT JOIN order_item_records AS i ON i.order_id = pos.order_id AND i.product_id = pos.product_id
LEFT JOIN selected AS s ON s.order_id = pos.order_id AND s.product_id = pos.product_id
WHERE o.status IN ('accepted', 'completed');
`;

function chooseSupplierIds() {
  //collect all possible variants from 5 suppliers that are covering all of the products
  const combinations = [];

  for (let a = 1; a <= 6; a++) {
    for (let b = a + 1; b <= 7; b++) {
      for (let c = b + 1; c <= 8; c++) {
        for (let d = c + 1; d <= 9; d++) {
          for (let e = d + 1; e <= 10; e++) {
            const ids = [a, b, c, d, e];
            const coveredProducts = new Set();

            for (const id of ids) {
              coveredProducts.add(id);
              coveredProducts.add((id % 10) + 1);
              coveredProducts.add(((id + 4) % 10) + 1);
            }

            if (coveredProducts.size === 10) {
              combinations.push(ids);
            }
          }
        }
      }
    }
  }

  return combinations[crypto.randomInt(combinations.length)];
}

function chooseOrderIds() {
  const ids = Array.from({ length: 20 }, (_, i) => i + 1);

  //Fisher - Jeits
  for (let i = ids.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }

  return ids.slice(0, 5);
}

function seedDatabase(db, companyName) {
  const selectedSuppliers = new Set(chooseSupplierIds());
  const selectedOrders = new Set(chooseOrderIds());

  db.prepare(
    `
    INSERT INTO company (id, name, gold, current_day, current_hour)
    VALUES (1, ?, 150, 1, 8)
  `,
  ).run(companyName);

  const insertEmployee = db.prepare(`
    INSERT INTO employee_records (
      name, type, status, available, hire_cost, daily_wage,
      shift_hours, light_speed, heavy_speed, age_days
    )
    VALUES (?, ?, 'candidate', 1, ?, ?, ?, ?, ?, ?)
  `);

  for (const [name, type, hireCost, wage, shift, light, heavy] of candidates) {
    const age = type === "Goblin" ? crypto.randomInt(6) : null;

    insertEmployee.run(name, type, hireCost, wage, shift, light, heavy, age);
  }

  const insertProduct = db.prepare(`
    INSERT INTO product_catalog (id, name, weight, base_price)
    VALUES (?, ?, ?, ?)
  `);

  const insertStock = db.prepare(`
    INSERT INTO stock (product_id, quantity)
    VALUES (?, 0)
  `);

  products.forEach(([name, weight, price], i) => {
    const id = i + 1;
    insertProduct.run(id, name, weight, price);
    insertStock.run(id);
  });

  const insertSupplier = db.prepare(`
    INSERT INTO supplier_catalog (
      id, name, delivery_hours, tariff, available
    )
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertOffer = db.prepare(`
    INSERT INTO offer_catalog (supplier_id, product_id, unit_price)
    VALUES (?, ?, ?)
  `);

  suppliers.forEach(([name, hours, tariff], i) => {
    const supplierId = i + 1;

    insertSupplier.run(
      supplierId,
      name,
      hours,
      tariff,
      selectedSuppliers.has(supplierId) ? 1 : 0,
    );

    const offeredProductIds = [
      supplierId,
      (supplierId % 10) + 1,
      ((supplierId + 4) % 10) + 1,
    ];

    offeredProductIds.forEach((productId, offset) => {
      const basePrice = products[productId - 1][2];
      insertOffer.run(supplierId, productId, basePrice + offset);
    });
  });

  const insertCustomer = db.prepare(`
    INSERT INTO customer_catalog (id, name, address)
    VALUES (?, ?, ?)
  `);

  customers.forEach(([name, address], i) => {
    insertCustomer.run(i + 1, name, address);
  });

  const insertOrder = db.prepare(`
    INSERT INTO order_catalog (
      id, customer_id, status, payment, deadline_days, accepted_at
    )
    VALUES (?, ?, ?, ?, ?, NULL)
  `);

  const insertOrderItem = db.prepare(`
    INSERT INTO order_item_records (order_id, product_id, quantity)
    VALUES (?, ?, ?)
  `);

  orderCatalog.forEach(([payment, days, items], i) => {
    const orderId = i + 1;
    const customerId = (i % 5) + 1;
    const status = selectedOrders.has(orderId) ? "available" : "hidden";

    insertOrder.run(orderId, customerId, status, payment, days);

    for (const [productId, quantity] of items) {
      insertOrderItem.run(orderId, productId, quantity);
    }
  });

  const insertProgress = db.prepare(`
    INSERT INTO exercise_progress (exercise_id, completed)
    VALUES (?, 0)
  `);

  for (let id = 1; id <= 12; id++) insertProgress.run(id);
}

// file - path to the memory for tests; only new files no override
// returns opend connection; after the work should be called db.close()
function createGame(filename, companyName) {
  if (typeof companyName !== "string" || companyName.trim() === "")
    throw new Error("Enter the company name");

  if (typeof filename !== "string" || filename.trim() === "")
    throw new Error("enter the path to the file");

  if (filename !== ":memory:") {
    mkdirSync(path.dirname(filename), { recursive: true });

    // wx: create NEW file
    const file = openSync(filename, "wx");
    closeSync(file);
  }

  const db = new DatabaseSync(filename);

  try {
    db.exec("PRAGMA foreign_keys = ON");
    db.exec("BEGIN");

    db.exec(schema);
    seedDatabase(db, companyName.trim());

    db.exec("COMMIT");
    return db;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // if the transaction is not started - close connection
    }

    db.close();

    // creded file used for diagnostic; existend not ovverided
    throw error;
  }
}

module.exports = {
  createGame,
};
