const form = document.querySelector("#query-form");
const sqlInput = document.querySelector("#sql-input");
const runButton = document.querySelector("#run-button");
const feedback = document.querySelector("#feedback");
const resultContainer = document.querySelector("#result-container");

const taskTitle = document.querySelector("#task-title");
const taskDescription = document.querySelector("#task-description");

const companyState = document.querySelector("#company-state");
const hiredEmployees = document.querySelector("#hired-employees");

const hireSection = document.querySelector("#hire-section");
const hireForm = document.querySelector("#hire-form");
const employeeSelect = document.querySelector("#employee-select");
const hireButton = document.querySelector("#hire-button");
const hireFeedback = document.querySelector("#hire-feedback");

function showMessage(element, massage, type = "") {
  element.textContent = massage;
  element.className = type;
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

function renderState(state) {
  const { company, currentExercise } = state;

  companyState.textContent =
    `${company.name} — ${company.gold} gold — ` +
    `Day ${company.current_day}, ${String(company.current_hour).padStart(2, "0")}:00`;

  hiredEmployees.replaceChildren();

  if (state.hiredEmployees.length === 0) {
    const item = document.createElement("li");
    item.textContent = "No employees hired yet.";
    hiredEmployees.appendChild(item);
  } else {
    for (const employee of state.hiredEmployees) {
      const item = document.createElement("li");

      item.textContent =
        `${employee.name} — ${employee.type} — ` +
        `${employee.daily_wage} gold per day`;

      hiredEmployees.appendChild(item);
    }
  }

  if (currentExercise === 1) {
    taskTitle.textContent = "Exercise 1: Meet the candidates";

    taskDescription.textContent =
      "Show the name and type of every employee. " +
      "Return the columns in this order: name, type.";
  } else if (currentExercise === 2) {
    taskTitle.textContent = "Exercise 2: Find available candidates";

    taskDescription.textContent =
      "Use WHERE to show the ID, name, and type of employees " +
      "whose available value is 1. Return the columns in that order.";
  } else if (state.canHire) {
    taskTitle.textContent = "Choose an employee";

    taskDescription.textContent =
      "You can hire up to two employees. Choose a candidate below.";
  } else {
    taskTitle.textContent = "Your first employee is ready";

    taskDescription.textContent =
      "The next story exercise will be added in the next step.";
  }

  sqlInput.disabled = currentExercise === null;
  runButton.disabled = currentExercise === null;

  hireSection.hidden = !state.canHire;

  employeeSelect.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Choose a candidate";
  employeeSelect.appendChild(placeholder);

  for (const employee of state.candidates) {
    const option = document.createElement("option");

    option.value = String(employee.id);

    const age =
      employee.type === "Goblin" ? `, age ${employee.age_days} days` : "";

    option.textContent =
      `${employee.name} — ${employee.type}${age} — ` +
      `hire: ${employee.hire_cost} gold, ` +
      `wage: ${employee.daily_wage} gold/day`;

    employeeSelect.appendChild(option);
  }
}

async function loadState() {
  const response = await fetch("/api/state");
  const result = await response.json();

  if (!result.ok) throw new Error(result.message);

  renderState(result.state);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const sql = sqlInput.value.trim();

  if (!sql) {
    showMessage(feedback, "Enter an SQL query first.", "error");
    return;
  }

  runButton.disabled = true;
  showMessage(feedback, "Running query...", "");
  resultContainer.replaceChildren();

  try {
    const response = await fetch("/api/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sql }),
    });

    const result = await response.json();

    if (!result.ok) {
      showMessage(feedback, result.message, "error");

      await loadState();
      return;
    }

    showResult(result.columns, result.rows);

    showMessage(
      feedback,
      result.feedback.message,
      result.feedback.correct ? "success" : "error",
    );
    renderState(result.state);

    if (result.feedback.correct) {
      sqlInput.value = "";
    }
  } catch {
    showMessage(
      feedback,
      "Could not connect to the server. Check that it is running.",
      "error",
    );
  } finally {
    try {
      await loadState();
    } catch {
      runButton.disabled = false;
    }
  }
});

hireForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const employeeId = Number(employeeSelect.value);

  if (!Number.isSafeInteger(employeeId) || employeeId < 1) {
    showMessage(hireFeedback, "Choose a candidate first.", "error");
    return;
  }

  hireButton.disabled = true;

  try {
    const response = await fetch("/api/hire", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ employeeId }),
    });

    const result = await response.json();

    if (!result.ok) {
      showMessage(hireFeedback, result.message, "error");
      return;
    }

    renderState(result.state);
    showMessage(feedback, result.message, "success");
  } catch {
    showMessage(
      hireFeedback,
      "Could not connect to the server. Check that it is running.",
      "error",
    );
  } finally {
    hireButton.disabled = false;
  }
});

loadState().catch((error) => {
  taskTitle.textContent = "Could not load the game";
  taskDescription.textContent = error.message;
  sqlInput.disabled = true;
  runButton.disabled = true;
});
