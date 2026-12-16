const http = require("node:http");
const path = require("node:path");
const fs = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const { runQuery } = require("./query-runner");
const orderFlow = require("./order-flow");
const {
  getGameState,
  completeExercise,
  hireEmployee,
  acceptOrder,
} = require("./game-actions");

const HOST = "127.0.0.1";
const PORT = 3000;
const M_BYTES = 16 * 1024;
const M_SQL = 10000;
const M_ACTIVE_QUERIES = 4;

const saveArg = process.argv[2];

if (!saveArg) {
  console.error('Usage: node server.js "saves/game-....sqlite"');
  process.exit(1);
}

const savePath = path.resolve(saveArg);

if (!fs.existsSync(savePath)) {
  console.error("Save file not found");
  process.exit(1);
}

let db;

try {
  db = new DatabaseSync(savePath);
  db.exec("PRAGMA foreign_keys = ON"); // to save data on server side
  db.exec("CREATE TABLE IF NOT EXISTS order_checkpoints (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES order_catalog(id), snapshot TEXT NOT NULL)");

  orderFlow.initialize(db);

  // Check game DB compatablity
  db.prepare("SELECT id, name, type FROM employees LIMIT 1").all();
} catch (error) {
  console.error(`Could not open the game save: ${error.message}`);
  process.exit(1);
}

const staticFiles = {
  "/": {
    filename: "index.html",
    contentType: "text/html; charset=utf-8",
  },
  "/style.css": {
    filename: "style.css",
    contentType: "text/css; charset=utf-8",
  },
  "/app.js": {
    filename: "app.js",
    contentType: "text/javascript; charset=utf-8",
  },
};

let activeQueries = 0;

function sendJson(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });

  response.end(JSON.stringify(data));
}

function serveStatic(response, route) {
  const file = staticFiles[route];
  const fname = path.join(__dirname, "public", file.filename);

  fs.readFile(fname, (error, content) => {
    if (error) {
      sendJson(response, 500, {
        ok: false,
        message: "Could not load the application file",
      });
      return;
    }

    response.writeHead(200, {
      "Content-Type": file.contentType,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self'; script-src 'self'",
    });

    response.end(content);
  });
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    let size = 0;

    request.on("data", (chunk) => {
      size += chunk.length;

      if (size > M_BYTES) {
        reject(new Error("Request is too large."));
        request.destroy();
        return;
      }

      body += chunk.toString("utf8");
    });

    request.on("end", () => resolve(body));
    request.on("error", reject);
  });
}

const server = http.createServer(async (request, response) => {
  const route = new URL(request.url, `http://${HOST}:${PORT}`).pathname;

  if (request.method === "GET" && staticFiles[route]) {
    serveStatic(response, route);
    return;
  }

  if (request.method === "GET" && route === "/api/state") {
    try {
      sendJson(response, 200, {
        ok: true,
        state: getGameState(db),
      });
    } catch {
      sendJson(response, 500, {
        ok: false,
        message: "couldn't read game state",
      });
    }

    return;
  }

  if (request.method === "POST" && route === "/api/query") {
    const origin = request.headers.origin;

    // Accept browser requests only from this local app
    if (origin && origin !== `http://${HOST}:${PORT}`) {
      sendJson(response, 403, {
        ok: false,
        message: "Request origin is not allowed",
      });
      return;
    }

    if (!request.headers["content-type"]?.startsWith("application/json")) {
      sendJson(response, 415, {
        ok: false,
        message: "Expected JSON request",
      });
      return;
    }

    if (activeQueries >= M_ACTIVE_QUERIES) {
      sendJson(response, 503, {
        ok: false,
        message: "Too many queries. Please try again.",
      });
      return;
    }

    let payload;

    try {
      const body = await readBody(request);
      payload = JSON.parse(body);
    } catch {
      if (!response.destroyed) {
        sendJson(response, 400, {
          ok: false,
          message: "Invalid request",
        });
      }

      return;
    }

    if (
      typeof payload.sql !== "string" ||
      payload.sql.trim() === "" ||
      payload.sql.length > M_SQL
    ) {
      sendJson(response, 400, {
        ok: false,
        message: `Enter a query of up to ${M_SQL} characters`,
      });
      return;
    }
    const exerciseId = getGameState(db).currentExercise;

    if (exerciseId === null) {
      sendJson(response, 400, {
        ok: false,
        message: "There is no active SQL exercise yet.",
      });
      return;
    }
    
    // read a fresh snapshot for every attempt
    let employees;

    try {
      employees = db
        .prepare(
          `
        SELECT id, name, type, available, hire_cost, daily_wage
        FROM employees
      `,
        )
        .all();
    } catch {
      sendJson(response, 500, {
        ok: false,
        message: "Couldn't read the game data",
      });
      return;
    }

    activeQueries++;
    //saves the result only for actual ex
    try {
      const orders = db.prepare("SELECT id, customer_id, status, payment, accepted_at FROM orders").all();
      const flowState = orderFlow.state(db);
      const tables = {
        supplier_offers: db.prepare("SELECT * FROM supplier_offers").all(),
        assembly_check: db.prepare("SELECT * FROM assembly_check").all(),
        reviews: db.prepare("SELECT * FROM reviews").all(),
      };
      const result = await runQuery(payload.sql, employees, exerciseId, orders, tables, flowState);

      if (result.ok && result.feedback.correct) {
        const completed = completeExercise(db, exerciseId);

        if (!completed) {
          sendJson(response, 409, {
            ok: false,
            message: "The exercise has already changed. Please try again.",
          });
          return;
        }
      }

      sendJson(response, 200, {
        ...result,
        state: getGameState(db),
      });
    } finally {
      activeQueries--;
    }

    return;
  }

  if (request.method === "POST" && route === "/api/order-action") {
    if (request.headers.origin && request.headers.origin !== `http://${HOST}:${PORT}`) {
      sendJson(response, 403, { ok: false, message: "Request origin is not allowed." }); return;
    }
    if (!request.headers["content-type"]?.startsWith("application/json")) {
      sendJson(response, 415, { ok: false, message: "Expected a JSON request." }); return;
    }
    try {
      const body = JSON.parse(await readBody(request));
      const actions = {
        selectProduct: () => orderFlow.chooseProduct(db, body.productId),
        buy: () => orderFlow.buy(db, body.supplierId, body.productId, body.quantity),
        advance: () => orderFlow.advance(db, body.target),
        assemble: () => orderFlow.assemble(db, body.workerId, body.quantities),
        correct: () => orderFlow.correct(db, body.productId, body.change),
        ship: () => orderFlow.ship(db),
      };
      if (!Object.hasOwn(actions, body.action)) throw Error("Unknown action.");
      actions[body.action]();
      sendJson(response, 200, { ok: true, state: getGameState(db) });
    } catch (error) {
      if (!response.destroyed) sendJson(response, 400, { ok: false, message: error.message });
    }
    return;
  }

  if (request.method === "POST" && (route === "/api/hire" || route === "/api/accept-order")) {
    const origin = request.headers.origin;

    if (origin && origin !== `http://${HOST}:${PORT}`) {
      sendJson(response, 403, {
        ok: false,
        message: "Request origin is not allowed.",
      });
      return;
    }

    if (!request.headers["content-type"]?.startsWith("application/json")) {
      sendJson(response, 415, {
        ok: false,
        message: "Expected a JSON request.",
      });
      return;
    }

    let payload;

    try {
      const body = await readBody(request);
      payload = JSON.parse(body);
    } catch {
      if (!response.destroyed) {
        sendJson(response, 400, {
          ok: false,
          message: "Invalid request.",
        });
      }

      return;
    }

    try {
      const result = route === "/api/hire" ? hireEmployee(db, payload.employeeId) : acceptOrder(db, payload.orderId);

      sendJson(response, 200, {
        ok: true,
        ...result,
      });
    } catch (error) {
      sendJson(response, 400, {
        ok: false,
        message: error.message,
      });
    }

    return;
  }

  sendJson(response, 404, {
    ok: false,
    message: "Page not found.",
  });
});

server.listen(PORT, HOST, () => {
  console.log(`TradeQuery is running at http://${HOST}:${PORT}`);
  console.log(`Using save: ${savePath}`);
});

process.on("SIGINT", () => {
  server.close(() => {
    db.close();
    process.exit(0);
  });
});
