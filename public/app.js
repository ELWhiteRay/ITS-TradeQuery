const form = document.querySelector("#query-form");
const sqlInput = document.querySelector("#sql-input");
const runButton = document.querySelector("#run-button");
const feedback = document.querySelector("#feedback");
const resultContainer = document.querySelector("#result-container");

function showMessage(message, type) {
  feedback.textContent = message;
  feedback.className = type;
}

function showResult(columns, rows) {
  resultContainer.replaceChildren();

  const wrapper = document.createElement("div");
  wrapper.className = "table-wrapper";

  const table = document.createElement("table");
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");

  for (const column of columns) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = column;
    headRow.appendChild(cell);
  }

  head.appendChild(headRow);
  table.appendChild(head);

  const body = document.createElement("tbody");

  for (const row of rows) {
    const tableRow = document.createElement("tr");

    for (const value of row) {
      const cell = document.createElement("td");
      cell.textContent = value === null ? "NULL" : String(value);
      tableRow.appendChild(cell);
    }

    body.appendChild(tableRow);
  }

  table.appendChild(body);
  wrapper.appendChild(table);
  resultContainer.appendChild(wrapper);

  if (rows.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.textContent = "The query returned no rows.";
    resultContainer.appendChild(emptyMessage);
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const sql = sqlInput.value.trim();

  if (!sql) {
    showMessage("Enter an SQL query first.", "error");
    return;
  }

  runButton.disabled = true;
  showMessage("Running query...", "");
  resultContainer.replaceChildren();

  try {
    const response = await fetch("/api/query", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sql }),
    });

    const result = await response.json();

    if (!result.ok) {
      showMessage(result.message, "error");
      return;
    }

    showResult(result.columns, result.rows);

    showMessage(
      result.feedback.message,
      result.feedback.correct ? "success" : "error"
    );
  } catch {
    showMessage(
      "Could not connect to the server. Check that it is running.",
      "error"
    );
  } finally {
    runButton.disabled = false;
  }
});