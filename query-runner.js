const path = require("node:path");
const { Worker } = require("node:worker_threads");

const QUERY_TIMEOUT_MS = 2000;

function runQuery(sql, employees, exId = 1, orders = [], tables = {}, flow = null) {
  return new Promise((resolve) => {
    let finished = false;

    const worker = new Worker(path.join(__dirname, "query-worker.js"), {
      workerData: { sql, employees, exId, orders, tables, flow },
      resourceLimits: {
        maxOldGenerationSizeMb: 32,
        stackSizeMb: 2,
      },
    });

    function finish(result) {
      if (finished) return;

      finished = true;
      clearTimeout(timer);
      resolve(result);
    }

    const timer = setTimeout(() => {
      worker.terminate();

      finish({
        ok: false,
        errorType: "timeout", message: "Query error: The query took too long",
      });
    }, QUERY_TIMEOUT_MS);

    worker.once("message", (result) => {
      finish(result);
    });

    worker.once("error", () => {
      finish({
        ok: false,
        message: "Query error: The query worker failed",
      });
    });

    worker.once("exit", (code) => {
      if (!finished) {
        finish({
          ok: false,
          message: `Query error: The query worker stopped unexpectedly (${code})`,
        });
      }
    });
  });
}

module.exports = {
  runQuery,
};
