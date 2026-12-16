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
const ordersSection = document.querySelector("#orders-section");
const ordersList = document.querySelector("#orders-list");
const flowSection = document.querySelector("#flow-section");
const flowActions = document.querySelector("#flow-actions");
const flowFeedback = document.querySelector("#flow-feedback");

async function orderAction(action, data = {}) {
  const response = await fetch("/api/order-action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...data }),
  });
  const result = await response.json();
  if (!result.ok) throw Error(result.message);
  renderState(result.state);
  showMessage(flowFeedback, "Action completed.", "success");
}
function actionButton(label, action, data) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await orderAction(action, data());
    } catch (error) {
      showMessage(flowFeedback, error.message, "error");
      button.disabled = false;
    }
  });
  return button;
}
function numberInput(value, min = 0) {
  const input = document.createElement("input");
  input.type = "number";
  input.min = min;
  input.max = 1000;
  input.value = value;
  input.setAttribute("aria-label", "Quantity");
  return input;
}
function line(text) {
  const p = document.createElement("p");
  p.textContent = text;
  flowActions.appendChild(p);
  return p;
}
function renderFlow(state) {
  const f = state.orderFlow;
  flowActions.replaceChildren();
  flowSection.hidden = !f;
  if (!f) return;
  line(`Order ${f.order_id} — selected product: ${f.product_id ?? "none"}`);
  for (const item of f.items) {
    const p = line(
      `${item.name}: required ${item.quantity}, in stock ${item.stock}, selected ${item.selected}`,
    );
    if (!f.product_id)
      p.appendChild(
        actionButton("Choose for exercise", "selectProduct", () => ({
          productId: item.product_id,
        })),
      );
  }
  if (
    f.product_id &&
    state.currentExercise !== 4 &&
    f.assembly_status === "none"
  ) {
    for (const offer of f.offers) {
      const p = line(
        `${offer.supplier_name || offer.name}: ${offer.product_name}, ${offer.unit_price} gold each, ${offer.delivery_hours} h, delivery ${offer.tariff} per started 10 weight`,
      );
      const quantity = numberInput(1, 1);
      p.appendChild(quantity);
      p.appendChild(
        actionButton("Buy", "buy", () => ({
          supplierId: offer.supplier_id,
          productId: offer.product_id,
          quantity: Number(quantity.value),
        })),
      );
    }
    for (const delivery of f.deliveries) {
      const p = line(
        `${delivery.supplier_name}: ${delivery.quantity} × ${delivery.product_name}, arrives at game hour ${delivery.arrival_hour}`,
      );
      p.appendChild(
        actionButton("Advance to delivery", "advance", () => ({
          target: Math.max(f.now + 1, delivery.arrival_hour),
        })),
      );
    }
    const fields = f.stock.map((item) => {
      const p = line(
        `Select ${item.name} for assembly (stock: ${item.quantity}):`,
      );
      const input = numberInput(0);
      p.appendChild(input);
      return { item, input };
    });
    const worker = document.createElement("select");
    worker.setAttribute("aria-label", "Assembly worker");
    for (const employee of state.hiredEmployees) {
      const opt = document.createElement("option");
      opt.value = employee.id;
      opt.textContent = employee.name;
      worker.appendChild(opt);
    }
    flowActions.appendChild(worker);
    flowActions.appendChild(
      actionButton("Start assembly", "assemble", () => ({
        workerId: Number(worker.value),
        quantities: fields.map(({ item, input }) => ({
          productId: item.product_id,
          quantity: Number(input.value),
        })),
      })),
    );
  }
  if (f.assembly_status === "in_progress") {
    line(`Assembly completes at game hour ${f.assembly_due}.`);
    flowActions.appendChild(
      actionButton("Advance to assembly completion", "advance", () => ({
        target: f.assembly_due,
      })),
    );
  }
  if (
    f.assembly_status === "completed" &&
    !f.review &&
    state.currentExercise !== 5
  ) {
    for (const item of f.assembly) {
      const p = line(
        `${item.product_name}: required ${item.required_quantity}, selected ${item.selected_quantity}, damaged ${item.damaged_quantity}`,
      );
      p.appendChild(
        actionButton("Remove one", "correct", () => ({
          productId: item.product_id,
          change: -1,
        })),
      );
      p.appendChild(
        actionButton("Add one", "correct", () => ({
          productId: item.product_id,
          change: 1,
        })),
      );
    }
    flowActions.appendChild(actionButton("Ship order", "ship", () => ({})));
  }
  if (f.review) line("The order has been shipped.");
  if (!f.review)
    flowActions.appendChild(
      actionButton("Advance one day", "advance", () => ({
        target: f.now + 24,
      })),
    );
}

function showMessage(element, massage, type = "") {
  element.textContent = massage;
  element.className = type;
}

function showResult(columns, rows, target = resultContainer) {
  target.replaceChildren();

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
  target.appendChild(wrapper);

  if (rows.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.textContent = "The query returned no rows.";
    target.appendChild(emptyMessage);
  }
}

function renderNextStep(state) {
  const panel = document.querySelector("#next-step");
  const link = document.querySelector("#next-link");
  const firstHire = state.canHire && !state.hiredEmployees.length;
  document.querySelector("#hire-instructions").textContent = firstHire
    ? "Hire one candidate to unlock Exercise 3. A second hire is optional."
    : "You can hire a second worker or continue with your current team.";
  panel.hidden = false;
  if (state.currentExercise) {
    link.href = "#task-title";
    link.textContent = "View " + taskTitle.textContent;
  } else if (firstHire) {
    link.href = "#hire-section";
    link.textContent = "Next step: hire a worker to unlock Exercise 3";
  } else if (state.orderFlow?.review) {
    link.href = "#progress";
    link.textContent = "View your learning progress";
  } else if (state.orderFlow) {
    link.href = "#flow-section";
    link.textContent = "Next step: continue with order actions";
  } else if (state.availableOrders.length) {
    link.href = "#orders-section";
    link.textContent = "Next step: accept an order to continue";
  } else {
    panel.hidden = true;
  }
}

function renderState(state) {
  const { company, currentExercise } = state;
  renderTutor(state);
  renderFlow(state);

  ordersSection.hidden =
    state.availableOrders.length === 0 || !!state.orderFlow;
  ordersList.replaceChildren();
  for (const order of state.availableOrders) {
    const item = document.createElement("p");
    item.textContent = `Order ${order.id}: ${order.customer} — ${order.items} — ${order.payment} gold — ${order.deadline_days} days`;
    ordersList.appendChild(item);
    const button = document.createElement("button");
    button.textContent = "Accept order";
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const response = await fetch("/api/accept-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: order.id }),
        });
        const result = await response.json();
        if (!result.ok) throw new Error(result.message);
        renderState(result.state);
        showMessage(feedback, result.message, "success");
      } catch (error) {
        showMessage(feedback, error.message, "error");
        button.disabled = false;
      }
    });
    ordersList.appendChild(button);
  }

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

  switch (currentExercise) {
    case 1:
      taskTitle.textContent = "Exercise 1: Meet the candidates";

      taskDescription.textContent =
        "Show the name and type of every employee. " +
        "Return the columns in this order: name, type.";
      break;

    case 2:
      taskTitle.textContent = "Exercise 2: Find available candidates";

      taskDescription.textContent =
        "Use WHERE to show the ID, name, and type of employees " +
        "whose available value is 1. Return the columns in that order.";
      break;

    case 3:
      taskTitle.textContent = "Exercise 3: Find available orders";
      taskDescription.textContent =
        "Use WHERE to show the ID and payment of orders with status 'available'.";
      break;

    case 4:
      taskTitle.textContent = "Exercise 4: Find supplier offers";
      taskDescription.textContent = `Show supplier_id and unit_price for product :product_id (value ${state.orderFlow.product_id}).`;
      break;

    case 5:
      taskTitle.textContent = "Exercise 5: Inspect the assembly";
      taskDescription.textContent = `Use WHERE, AND and OR. For :order_id (value ${state.orderFlow.order_id}), show product_name, required_quantity, selected_quantity and damaged_quantity for mismatched or damaged items.`;
      break;

    case 6:
      taskTitle.textContent = "Exercise 6: Read the review";
      taskDescription.textContent = `Show stars and text from reviews for :order_id (value ${state.orderFlow.order_id}).`;
      break;
      
    default:
      if (state.orderFlow?.review) {
        taskTitle.textContent = "First order complete";
        taskDescription.textContent = "The review exercise is complete.";
      } else if (state.acceptedOrder) {
        taskTitle.textContent = `Order ${state.acceptedOrder.id} accepted`;
        taskDescription.textContent =
          "Use the order actions below to continue.";
      } else if (state.availableOrders.length > 0) {
        taskTitle.textContent = "Choose an order";
        taskDescription.textContent =
          "Review the order details and accept an offer below.";
      } else if (state.canHire) {
        taskTitle.textContent = "Choose an employee";

        taskDescription.textContent =
          "Hire one worker to unlock Exercise 3. A second hire is optional.";
      } else {
        taskTitle.textContent = "Your first employee is ready";

        taskDescription.textContent =
          "The next story exercise will be added in the next step.";
      }
  }
  sqlInput.disabled = currentExercise === null;
  runButton.disabled = currentExercise === null;

  hireSection.hidden = !state.canHire;
  renderNextStep(state);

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

let activeExercise;
const nextHint = document.querySelector("#next-hint");
const progress = document.querySelector("#progress");

async function postTutor(url, data) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.message);
  return result;
}

nextHint.addEventListener("click", async () => {
  nextHint.disabled = true;
  try {
    const level = document.querySelector("#hints").childElementCount + 1;
    const result = await postTutor("/api/hint", { exerciseId: activeExercise, level, skill: nextHint.dataset.skill });
    renderTutor(result.state);
  } catch (error) {
    showMessage(feedback, error.message, "error");
  } finally {
    nextHint.disabled = false;
  }
});

function renderTutor({ tutor, currentExercise }) {
  activeExercise = currentExercise;
  const { exercises, skills, hints } = tutor;
  const done = exercises.filter(row => row.completed).length;
  const active = exercises.find(row => row.id === currentExercise);
  const lesson = document.querySelector("#lesson");
  lesson.hidden = !active;
  lesson.textContent = active
    ? active.ratings.map(r => skills.find(s => s.skill === r.skill).lesson).join(" ") +
      " Attempts: " + active.attempts
    : "";
  nextHint.dataset.skill = tutor.focus || "";
  document.querySelector("#hint-title").textContent = tutor.focus + " hints";
  document.querySelector("#help").hidden = !hints.length;
  document.querySelector("#hints").replaceChildren(...hints.map(text => {
    const li = document.createElement("li");
    li.textContent = text;
    return li;
  }));
  nextHint.hidden = hints.length >= 3;
  nextHint.textContent = `Show hint ${hints.length + 1} of 3`;

  document.querySelector("#progress-title").textContent = `Learning progress · ${done} of 6 complete`;
  if (done === 6) progress.open = true;
  const body = document.querySelector("#progress-rows");
  body.replaceChildren();
  for (const row of exercises) {
    const tr = body.insertRow();
    const status = row.completed ? "Complete" : row === active ? "Current" : "Pending";
    const cells = skills.map(({ skill }) => {
      const rating = row.ratings.find(r => r.skill === skill);
      if (!rating) return "—";
      return (rating.assessed ? `${rating.assessed - rating.errors}/${rating.assessed}` : "Pending")
        + (rating.review ? " · Review" : "");
    });
    for (const value of [row.id + ". " + row.title, ...cells, row.attempts, row.errors, row.hints,
      status + (row.review ? " · Review" : "")]) tr.insertCell().textContent = value;
  }
  const summary = document.querySelector("#skill-summary");
  summary.replaceChildren();
  for (const skill of skills) {
    const rows = exercises.flatMap(row => row.ratings.filter(r => r.skill === skill.skill));
    const total = key => rows.reduce((sum, row) => sum + row[key], 0);
    const line = document.createElement("span");
    line.textContent = `${skill.skill} · ${total("demonstrated")}/${rows.length} demonstrated · Checks: ${total("assessed")} · Errors: ${total("errors")} · Hints: ${total("hints")}`
      + (skill.review ? " · Review recommended" : "");
    summary.append(line);
    if (skill.review) {
      offerPractice(skill);
      if (done === 6) {
        const reminder = document.createElement("span");
        reminder.textContent = skill.lesson;
        summary.append(reminder);
      }
    }
  }
}

function offerPractice(skill) {
  const id = "practice-" + skill.skill;
  let panel = document.getElementById(id);
  if (!panel) {
    panel = document.createElement("details");
    panel.id = id;
    panel.innerHTML = `<summary></summary><p></p><form>
      <label></label><textarea rows="3" required spellcheck="false"></textarea>
      <button>Check practice query</button></form>
      <p role="status"></p><div></div>`;
    document.querySelector("#practice").append(panel);
    panel.querySelector("p").textContent = skill.lesson;
    panel.querySelector("label").htmlFor = id + "-sql";
    panel.querySelector("label").textContent = skill.practice;
    const input = panel.querySelector("textarea");
    input.id = id + "-sql";
    const button = panel.querySelector("button");
    const message = panel.querySelector("[role=status]");
    const output = panel.querySelector("div");
    panel.querySelector("form").addEventListener("submit", async event => {
      event.preventDefault();
      button.disabled = true;
      output.replaceChildren();
      try {
        const result = await postTutor("/api/query", { practice: skill.skill, sql: input.value });
        if (result.ok) showResult(result.columns, result.rows, output);
        showMessage(message, result.feedback?.message || result.message,
          result.feedback?.correct ? "success" : "error");
        renderTutor(result.state);
      } catch (error) {
        showMessage(message, error.message, "error");
      } finally {
        button.disabled = false;
      }
    });
  }
  panel.querySelector("summary").textContent = `Review ${skill.skill} · Optional practice · Attempts: ${skill.attempts}`
    + (skill.solved ? " · Solved" : "");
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
  const ratings = document.querySelector("#ratings");
  ratings.textContent = "";
  showMessage(feedback, "Running query...");
  resultContainer.replaceChildren();
  try {
    const result = await postTutor("/api/query", { sql, exerciseId: activeExercise });
    const id = activeExercise;
    renderState(result.state);
    if (result.scores) {
      const labels = Object.entries(result.scores).map(([skill, passed]) =>
        skill + " · " + (passed === null ? "Not assessed" : passed ? "Correct" : "Try again"));
      ratings.textContent = "Exercise " + id + " — " + labels.join("  |  ");
    }
    if (result.ok) {
      showResult(result.columns, result.rows);
      showMessage(feedback, result.feedback.message, result.feedback.correct ? "success" : "error");
      if (result.feedback.correct) sqlInput.value = "";
    } else {
      showMessage(feedback, result.message, "error");
    }
  } catch (error) {
    showMessage(feedback, error.message, "error");
  } finally {
    runButton.disabled = sqlInput.disabled;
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
    hireFeedback.textContent = "";
    if (result.state.currentExercise === 3 && result.state.hiredEmployees.length === 1) {
      taskTitle.scrollIntoView({ block: "start" });
    }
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
