const view = document.querySelector("#view");
const panel = document.querySelector("#panel");
function showPanel(open) {
  if (!open) sidePanel(null);
  panel.hidden = !open;
  view.textContent = open ? "View yard" : "Back to tasks";
  view.setAttribute("aria-expanded", String(open));
}
view.onclick = () => showPanel(panel.hidden);
const clerk = document.querySelector("#clerk");
clerk.addEventListener("animationend", event => {
  if (event.animationName === "walk") clerk.classList.remove("returning");
});
const library = document.querySelector("#library");
const choices = document.querySelector("#choices");
const tables = document.querySelector("#tables");
const actions = document.querySelector("#actions");

function sidePanel(target, open = true) {
  if (!target) {
    sidePanel(library, false);
    sidePanel(choices, false);
    return;
  }
  target.hidden = !open;
  (target === library ? tables : actions).setAttribute("aria-expanded", String(open));
  if (open) target.scrollTop = 0;
}
tables.onclick = () => {
  document.querySelector("#schema").open = true;
  sidePanel(library, library.hidden);
};
actions.onclick = () => sidePanel(choices, choices.hidden);
document.querySelectorAll(".close").forEach(button => {
  button.onclick = () => sidePanel(button.closest("aside"), false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") sidePanel(null);
});
document.querySelector("#next-link").onclick = () => sidePanel(choices);
document.querySelector("#board").onclick = () => {
  showPanel(true);
  sidePanel(choices);
};

const dismissForm = document.querySelector("#dismiss-form");
const dismissHint = document.querySelector("#dismiss-hint");
const lookupResult = document.querySelector("#lookup-result");
const dismissMessage = document.querySelector("#dismiss-feedback");
let targetEmployee;

function startDismissal(employee) {
  targetEmployee = employee.id;
  document.querySelector("#dismiss").hidden = false;
  document.querySelector("#dismiss-task").textContent =
    `Dismiss only ${employee.name} from employees. You can run SELECT here to find the ID. A correct DELETE with WHERE removes this worker immediately.`;
  dismissForm.hidden = false;
  dismissForm.reset();
  dismissHint.hidden = false;
  lookupResult.replaceChildren();
  dismissMessage.textContent = "";
  document.querySelector("#dismiss-tips").replaceChildren();
  sidePanel(library);
  checkDismissal({});
}

async function checkDismissal(data) {
  const employeeId = targetEmployee;
  if (data.sql && /^\s*SELECT\b/i.test(data.sql)) lookupResult.replaceChildren();
  const submit = dismissForm.querySelector("button");
  submit.disabled = dismissHint.disabled = true;
  try {
    const result = await postTutor("/api/dismiss", {employeeId, ...data});
    if (employeeId !== targetEmployee) return;
    if (result.rows) {
      showResult(result.columns, result.rows, lookupResult);
      showMessage(dismissMessage, result.message, "success");
      dismissForm.querySelector("textarea").select();
      return;
    }
    document.querySelector("#dismiss-tips").replaceChildren(...result.hints.map(text => {
      const li = document.createElement("li");
      li.textContent = text;
      return li;
    }));
    dismissHint.hidden = result.hints.length === 3;
    if (result.message) showMessage(dismissMessage, result.message, result.correct ? "success" : "error");
    if (result.correct) {
      dismissForm.hidden = true;
      lookupResult.replaceChildren();
      renderState(result.state);
      sidePanel(library);
      showMessage(feedback, result.message, "success");
    }
  } catch (error) {
    showMessage(dismissMessage, error.message, "error");
  } finally {
    if (employeeId === targetEmployee) submit.disabled = dismissHint.disabled = false;
  }
}
dismissHint.onclick = () => checkDismissal({hint:true});
dismissForm.onsubmit = event => {
  event.preventDefault();
  checkDismissal({sql:dismissForm.querySelector("textarea").value});
};

function renderWorkers(state) {
  const staff = document.querySelector("#staff");
  const team = state.hiredEmployees;
  const duty = team.find(w => !w.sleeping);
  transport.querySelector(".porter").className = "porter " + (duty?.type || "");
  for (const sprite of [...staff.children]) {
    if (!team.some(w => w.id === Number(sprite.dataset.id))) sprite.remove();
  }
  team.forEach((worker, index) => {
    const slot = staff.querySelector(`[data-id="${team[0].id}"]`)?.classList.contains("slot1") ? 1 - index : index;
    let sprite = staff.querySelector(`[data-id="${worker.id}"]`);
    if (!sprite) {
      sprite = document.createElement("div");
      sprite.dataset.id = worker.id;
      sprite.append(document.createElement("span"));
      staff.append(sprite);
    }
    const assembling = state.orderFlow?.worker_id === worker.id && state.orderFlow.assembly_status === "in_progress";
    sprite.className = `worker ${worker.type} slot${slot}`;
    sprite.classList.toggle("sleep", worker.sleeping);
    sprite.classList.toggle("duty", worker === duty);
    sprite.classList.toggle("packing", assembling && !worker.sleeping);
    sprite.title = worker.name + (worker.sleeping ? " · Sleeping" : " · On duty");
  });
}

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

let pendingDeliveries = [];
const transport = document.querySelector("#transport");

async function showTransfer(shipping, message) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const scroll = window.scrollY;
  const position = panel.scrollTop;
  showPanel(false);
  window.scrollTo(0, 0);
  transport.querySelector("output").textContent = message;
  transport.hidden = false;
  view.textContent = "Skip";
  tables.disabled = actions.disabled = true;
  // The horse always travels south. Each crate has a slot on the cart and on the floor.
  const timings = { duration: 8400, fill: "both" };
  const point = (offset, x, y) => ({ offset, left: x + "%", top: y + "%" });
  const arrival = [point(0, 51, -50), point(.09, 47, 21), point(.16, 45, 59)];
  const departure = [point(.84, 45, 59), point(1, 39, 130)];
  const trip = transport.querySelector(".wagon").animate([...arrival, ...departure], timings);
  const steps = [];
  const animations = [trip];
  transport.querySelectorAll(".crate").forEach((box, i) => {
    const start = .16 + i * .17;
    const dx = i % 2 ? -1.47 : 1.47;
    const dy = i < 2 ? -1.55 : 1.55;
    const slot = frame => ({ ...frame, transform: `translate(${dx}cqw, ${dy}cqw)` });
    const floor = point(0, 72 + dx, 59 + dy * 2);
    const pickup = start + (shipping ? .01 : .075);
    const drop = start + (shipping ? .095 : .16);
    const frames = shipping
      ? [floor, {...floor, offset:pickup}, point(pickup+.015, 66, 58),
         point(drop-.015, 49, 58), slot(point(drop,45,59)), ...departure.map(slot)]
      : [...arrival.map(slot), slot(point(pickup,45,59)), point(pickup+.015, 51, 58),
         point(drop-.015, 70, 58), {...floor, offset:drop}, {...floor, offset:1}];
    animations.push(box.animate(frames.map(frame => ({transform:"none", ...frame})), timings));
    steps.push({offset:start, left:"68%", scale:"-1 1"},
      {offset:start+.074, left:"50%", scale:"-1 1"},
      {offset:start+.081, left:"50%", scale:"1 1"},
      {offset:start+.165, left:"68%", scale:"1 1"});
  });
  const porter = transport.querySelector(".porter");
  animations.push(porter.animate([{offset:0,left:"68%",opacity:0},
    {offset:.14,opacity:0}, ...steps.map(step => ({...step, opacity:1})),
    {offset:.86,opacity:0}, {offset:1,left:"68%",opacity:0}], timings));
  view.onclick = () => trip.finish();
  try {
    await trip.finished;
  } finally {
    animations.forEach(animation => animation.cancel());
    transport.hidden = true;
    tables.disabled = actions.disabled = false;
    showPanel(true);
    view.onclick = () => showPanel(panel.hidden);
    panel.scrollTop = position;
    window.scrollTo(0, scroll);
  }
}

async function orderAction(action, data = {}) {
  const before = pendingDeliveries;
  const response = await fetch("/api/order-action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...data }),
  });
  const result = await response.json();
  if (!result.ok) throw Error(result.message);
  renderState(result.state);
  if (action === "restart") {
    sqlInput.value = "";
    resultContainer.replaceChildren();
    document.querySelector("#ratings").textContent = "";
    document.querySelector("#dismiss").hidden = true;
    targetEmployee = null;
    showMessage(feedback, "Company restored. Choose an order again. Your learning history was kept.", "success");
    return;
  }
  const flow = result.state.orderFlow;
  const shipping = action === "ship";
  // A time advance can receive several deliveries in one transaction.
  const received = action === "advance"
    ? before.filter(d => !flow.deliveries.some(next => next.id === d.id)) : [];
  if (shipping || received.length) {
    const goods = (shipping ? flow.items : received)
      .map(item => `${item.quantity} × ${item.product_name || item.name}`).join(", ");
    const label = shipping ? "Loading order" : "Unloading delivery";
    await showTransfer(shipping, `${label} · ${goods}`);
    showMessage(flowFeedback, (shipping ? "Shipped " : "Received ") + goods, "success");
    if (!result.state.currentExercise) sidePanel(choices);
  } else {
    const messages = {
      buy: "Purchase paid. Advance to delivery. A worker must be awake to receive it.",
      advance: "Time advanced. Wages are paid at midnight.",
      correct: "Packing list updated. Match every quantity and remove damaged units.",
      assemble: "Packing started. Advance to completion to unlock inspection.",
      selectProduct: "Product selected. Compare supplier offers in Exercise 4."
    };
    showMessage(result.state.currentExercise ? feedback : flowFeedback, messages[action], "success");
  }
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
function gameTime(hour) {
  return `Day ${Math.floor(hour / 24) + 1}, ${String(hour % 24).padStart(2, "0")}:00`;
}

function renderFlow(state) {
  const f = state.orderFlow;
  pendingDeliveries = f?.deliveries || [];
  flowActions.replaceChildren();
  flowFeedback.textContent = "";
  flowSection.hidden = !f;
  if (!f) return;
  const heading = line("");
  const wage = state.hiredEmployees.reduce((sum, worker) => sum + worker.daily_wage, 0);
  const money = state.company.gold;
  const limit = state.creditLimit;
  const wagesUntil = hour => wage * (Math.floor(hour / 24) - Math.floor(f.now / 24));
  if (!f.review) {
    const restart = document.createElement("button");
    restart.textContent = "Restart current order";
    restart.className = "restart";
    restart.onclick = async () => {
      if (!confirm("Return to order selection? Purchases, staffing changes and time since acceptance will be undone. Repeat the order exercises. Your attempts, hints and skill history will be kept.")) return;
      restart.disabled = true;
      try { await orderAction("restart", { orderId:f.order_id }); }
      catch (error) { showMessage(flowFeedback, error.message, "error"); restart.disabled = false; }
    };
    heading.append(restart);
    line(`Payroll: ${wage} gold at midnight · Credit limit: ${limit} gold`);
    if (money - wage < limit)
      line("Payroll warning: you cannot cover the next payday. Ship before midnight, reduce payroll or restart.").className = "error";
    else if (f.assembly_status === "in_progress" && money - wagesUntil(f.assembly_due) < limit)
      line("Payroll warning: wages will exceed the credit limit before packing ends. Reduce payroll or restart.").className = "error";
    if (!state.hiredEmployees.length) line("Hire a replacement below to receive deliveries or ship.").className = "error";
  }
  if (!f.product_id) line("Choose one product to compare suppliers in Exercise 4.");
  else if (!state.currentExercise && f.assembly_status === "none") line("Buy the missing goods, advance to delivery, then select stock for assembly.");
  const asleep = state.hiredEmployees.filter(w => w.sleeping);
  if (asleep.length && !f.review) {
    const wait = Math.min(...asleep.map(w => w.nextShift));
    flowActions.append(actionButton(`Next shift (+${wait} h)`, "advance", () => ({target:f.now + wait})));
  }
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
  const repairing = f.assembly_status === "completed" && !f.review && state.currentExercise !== 5;
  if (f.product_id && state.currentExercise !== 4 && (f.assembly_status === "none" || repairing)) {
    if (repairing) line("Compare packed units with the order. Remove damaged or excess units. Buy any shortages, wait for delivery and use Add one.");

    if (asleep.length) line("Off shift: " + asleep.map(w => w.name).join(", "));
    const offers = [...f.offers].sort((a,b) => a.product_id - b.product_id || a.unit_price - b.unit_price);
    for (const item of f.items) {
      const incoming = f.deliveries.filter(d => d.product_id === item.product_id).reduce((n,d) => n + d.quantity, 0);
      const damaged = f.assembly.find(row => row.product_id === item.product_id)?.damaged_quantity || 0;
      const shortage = item.quantity - item.selected + damaged - item.stock;
      if (repairing && shortage <= 0) continue;
      const needed = Math.max(0, shortage - incoming);
      const group = document.createElement("details");
      group.open = needed > 0;
      const title = document.createElement("summary");
      title.textContent = `${item.name} · ${needed} to buy · ${incoming} in transit`;
      group.append(title);
      for (const offer of offers.filter(o => o.product_id === item.product_id)) {
        const card = document.createElement("div");
        card.className = "offer";
        const supplier = document.createElement("strong");
        supplier.textContent = `Supplier #${offer.supplier_id} · ${offer.name}`;
        const details = document.createElement("div");
        details.textContent = `Unit price: ${offer.unit_price} gold\nDelivery time: ${offer.delivery_hours} h`;
        const label = document.createElement("label");
        label.textContent = "Quantity ";
        const quantity = numberInput(needed || 1, 1);
        label.append(quantity);
        const total = document.createElement("div");
        const forecast = document.createElement("div");
        let arrival = f.now + offer.delivery_hours;
        if (state.hiredEmployees.length) {
          while (!state.hiredEmployees.some(w => (arrival - w.start_hour + 24) % 24 < w.shift_hours)) arrival++;
        }
        const buy = actionButton("Buy", "buy", () => ({
          supplierId: offer.supplier_id, productId: offer.product_id, quantity: quantity.valueAsNumber,
        }));
        quantity.oninput = () => {
          const n = quantity.valueAsNumber;
          const fee = Math.ceil(offer.weight * n / 10) * offer.tariff;
          const invalid = !quantity.value || !quantity.validity.valid;
          const balance = money - n * offer.unit_price - fee;
          const payroll = wagesUntil(arrival);
          const warning = balance < limit ? "Credit limit exceeded. Reduce quantity or choose another supplier." :
            balance - payroll < limit ? "You cannot cover wages before receipt. Try a cheaper or faster supplier." :
            balance - payroll - wage < limit ? "The following payday would exceed your credit limit." : "";
          buy.disabled = invalid || balance < limit || !state.hiredEmployees.length;
          forecast.className = warning ? "error" : "";
          forecast.textContent = invalid || !state.hiredEmployees.length ? "" :
            `Receipt: ${gameTime(arrival)}\nWages until receipt: ${payroll} · Balance then: ${balance - payroll} gold` + (warning ? "\n" + warning : "");
          total.textContent = invalid ? "Enter a whole quantity." :
            `Delivery fee: ${fee} gold\nTotal: ${n * offer.unit_price + fee} gold`;
        };
        quantity.oninput();
        card.append(supplier, details, label, total, forecast, buy);
        group.append(card);
      }
      flowActions.append(group);
    }
    for (const delivery of f.deliveries) {
      const p = line(
        `${delivery.supplier_name}: ${delivery.quantity} × ${delivery.product_name}, ${delivery.arrival_hour <= f.now ? "waiting for the next shift" : "due " + gameTime(delivery.arrival_hour)}`,
      );
      if (delivery.arrival_hour > f.now) p.appendChild(
        actionButton("Advance to delivery", "advance", () => ({
          target: Math.max(f.now + 1, delivery.arrival_hour),
        })),
      );
    }
    if (!repairing && f.stock.length && state.hiredEmployees.some(w => !w.sleeping)) {
      line("Choose quantities and an on-duty worker. Packing locks purchases until you finish inspection.");
      const fields = f.stock.map((item) => {
        const p = line(
          `Select ${item.name} for assembly (stock: ${item.quantity}):`,
        );
        const required = f.items.find(row => row.product_id === item.product_id)?.quantity || 0;
        const input = numberInput(Math.min(required, item.quantity));
        input.max = item.quantity;
        p.appendChild(input);
        return { item, input };
      });
      const worker = document.createElement("select");
      worker.setAttribute("aria-label", "Assembly worker");
      for (const employee of state.hiredEmployees) {
        const opt = document.createElement("option");
        opt.value = employee.id;
        opt.disabled = employee.sleeping;
        opt.textContent = `#${employee.id} · ${employee.name}` + (employee.sleeping ? " · Sleeping" : "");
        worker.appendChild(opt);
      }
      worker.selectedIndex = state.hiredEmployees.findIndex(w => !w.sleeping);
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
  }
  if (f.assembly_status === "in_progress") {
    line(`Assembly completes on ${gameTime(f.assembly_due)}. Wages until completion: ${wagesUntil(f.assembly_due)} gold.`);
    flowActions.appendChild(
      actionButton("Advance to assembly completion", "advance", () => ({
        target: f.assembly_due,
      })),
    );
  }
  if (repairing) {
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
  if (!f.review) {
    flowActions.appendChild(actionButton("Advance 8 hours", "advance", () => ({target:f.now + 8})));
    flowActions.appendChild(
      actionButton("Advance one day", "advance", () => ({
        target: f.now + 24,
      })),
    );
  }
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
    ? (state.availableOrders.length ? "Hire a replacement to continue." : "Hire one candidate to unlock Exercise 3. A second hire is optional.")
    : "Hiring another worker is optional.";
  panel.hidden = false;
  if (state.currentExercise) {
    panel.hidden = true;
  } else if (firstHire) {
    link.href = "#hire-section";
    link.textContent = "Next step: hire a worker to continue";
  } else if (state.orderFlow?.review) {
    panel.hidden = true;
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

const testPanel = document.querySelector("#assessment");
const testSql = document.querySelector("#test-sql");
const testOutput = document.querySelector("#test-output");
const testMessage = document.querySelector("#test-message");
let currentTest, testStarted, elapsed;
function pauseTimer() {
  if (testStarted != null) elapsed += performance.now() - testStarted;
  testStarted = null;
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseTimer();
  else if (currentTest) testStarted = performance.now();
});

function renderAssessment({assessment, company, orderFlow}) {
  const active = assessment && !assessment.complete;
  testPanel.hidden = !active;
  view.disabled = tables.disabled = actions.disabled = !!active;
  if (active) {
    currentTest = assessment;
    showPanel(false);
    view.textContent = "Test in progress";
    document.querySelector("#clock").textContent = `Day ${company.current_day}   ${String(company.current_hour).padStart(2,"0")}:00`;
    document.querySelector("#gold").textContent = company.gold + " gold";
    const pre = assessment.phase === "pre";
    document.querySelector("#test-heading").textContent = pre ? "Pre-test" : "Post-test";
    document.querySelector("#test-stage").textContent = `Question ${assessment.index + 1} / ${assessment.total}`;
    document.querySelector("#test-schema").textContent = assessment.schema;
    document.querySelector("#test-prompt").textContent = assessment.prompt;
    testPanel.querySelector("[data-action=skip]").hidden = !pre || assessment.index !== 0;
    testSql.value = testMessage.textContent = "";
    testOutput.replaceChildren();
    testPanel.scrollTop = 0;
    elapsed = 0;
    testStarted = document.hidden ? null : performance.now();
    return true;
  }
  if (currentTest) {
    currentTest = null;
    pauseTimer();
    showPanel(true);
    panel.scrollTop = 0;
    feedback.textContent = "";
    document.querySelector("#ratings").textContent = "";
  }
  if (assessment?.complete) {
    const summary = document.querySelector("#test-summary");
    const review = orderFlow?.review;
    if (review) showResult(["stars", "text"], [[review.stars, review.text]]);
    summary.hidden = false;
    const total = key => assessment.results.filter(r => r[key]).length + " / " + assessment.results.length;
    const pre = assessment.preStatus === "complete" ? total("pre") : assessment.preStatus;
    const title = document.createElement("h3");
    title.textContent = `Pre-test: ${pre} · Post-test: ${total("post")}`;
    const scores = document.createElement("div");
    const mark = value => value == null ? "—" : value ? "1" : "0";
    showResult(["Skill","Before","After"], assessment.results.map(r => [r.skill, mark(r.pre), mark(r.post)]), scores);
    const examples = document.createElement("details");
    const label = document.createElement("summary");
    label.textContent = "Post-test sample answers";
    examples.append(label);
    for (const result of assessment.results) {
      const row = document.createElement("p");
      const code = document.createElement("code");
      code.textContent = result.example + ";";
      row.append(result.skill + " · ", code);
      examples.append(row);
    }
    summary.replaceChildren(title, scores, examples);
  }
  return false;
}

document.querySelector("#test-buttons").onclick = async event => {
  const action = event.target.dataset.action;
  if (!action || !currentTest) return;
  if (action === "skip" && !confirm("Skip the pre-test? You will only receive a post-test score.")) return;
  const { phase, index } = currentTest;
  const buttons = testPanel.querySelectorAll("button");
  buttons.forEach(b => b.disabled = true);
  testSql.readOnly = true;
  pauseTimer();
  testMessage.textContent = "";
  testOutput.replaceChildren();
  try {
    const result = await postTutor("/api/assessment", { phase, index, action, sql:testSql.value, seconds:elapsed/1000 });
    if (action === "run") showResult(result.columns, result.rows, testOutput);
    else renderState(result.state);
  } catch (error) {
    showMessage(testMessage, error.message, "error");
  } finally {
    buttons.forEach(b => b.disabled = false);
    testSql.readOnly = false;
    if (currentTest && !document.hidden) testStarted = performance.now();
  }
};

function renderState(state) {
  if (renderAssessment(state)) return;
  const { company, currentExercise } = state;
  renderTutor(state);
  renderFlow(state);
  renderWorkers(state);

  ordersSection.hidden =
    state.availableOrders.length === 0 || !!state.orderFlow;
  const board = document.querySelector("#board");
  if (board.hidden !== ordersSection.hidden) {
    board.hidden = ordersSection.hidden;
    clerk.classList.toggle("at-board", !board.hidden);
    clerk.classList.toggle("returning", board.hidden);
    clerk.getAnimations().forEach(animation => { animation.currentTime = 0; });
  }
  ordersList.replaceChildren();
  let customer;
  for (const order of state.availableOrders) {
    const row = ordersList.insertRow();
    if (customer?.textContent === order.customer) {
      customer.rowSpan++;
    } else {
      customer = document.createElement("th");
      customer.scope = "row";
      customer.textContent = order.customer;
      row.append(customer);
    }
    row.insertCell().textContent = order.payment + " gold";
    row.insertCell().textContent = order.cost + " gold";
    row.insertCell().textContent = order.deadline_days + (order.deadline_days === 1 ? " day" : " days");
    row.insertCell().textContent = order.items;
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
    row.insertCell().append(button);
  }

  document.querySelector("#clock").textContent =
    `Day ${company.current_day}   ${String(company.current_hour).padStart(2, "0")}:00`;
  document.querySelector("#gold").textContent = company.gold + " gold";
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
        `ID ${employee.id} · ${employee.name} — ${employee.type} — ` +
        `${employee.daily_wage} gold per day`;

      item.append(employee.sleeping ? " · Sleeping " : " · On duty ");
      const remove = document.createElement("button");
      remove.textContent = "Delete";
      remove.onclick = () => startDismissal(employee);
      item.append(remove);
      hiredEmployees.appendChild(item);
    }
  }

  switch (currentExercise) {
    case 1:
      taskTitle.textContent = "Meet the candidates";

      taskDescription.textContent =
        "Show the name and type of every employee. " +
        "Return the columns in this order: name, type.";
      break;

    case 2:
      taskTitle.textContent = "Find available candidates";

      taskDescription.textContent =
        "Use WHERE to show the ID, name, and type of employees " +
        "whose available value is 1. Return the columns in that order.";
      break;

    case 3:
      taskTitle.textContent = "Find available orders";
      taskDescription.textContent =
        "Use WHERE to show the ID and payment of orders with status 'available'.";
      break;

    case 4:
      taskTitle.textContent = "Find supplier offers";
      taskDescription.textContent = `Show supplier_id and unit_price for product :product_id (value ${state.orderFlow.product_id}).`;
      break;

    case 5:
      taskTitle.textContent = "Inspect the assembly";
      taskDescription.textContent = `Your worker has finished packing. An item may have been left on the shelf or damaged. Check the shipment before it leaves. Use WHERE, AND and OR. Use :order_id for this order and show product_name, required_quantity, selected_quantity and damaged_quantity for mismatched or damaged items.`;
      break;

    case 6:
      taskTitle.textContent = "Read the review";
      taskDescription.textContent = `Show stars and text from reviews using :order_id for this order.`;
      break;
      
    default:
      if (state.orderFlow?.review) {
        taskTitle.textContent = "First order complete";
        taskDescription.textContent = "The review exercise is complete.";
      } else if (state.acceptedOrder) {
        taskTitle.textContent = "Order accepted";
        taskDescription.textContent =
          "Open Actions to manage this order.";
      } else if (state.availableOrders.length > 0) {
        taskTitle.textContent = "Choose an order";
        taskDescription.textContent =
          "Choose an offer in Actions.";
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
  document.querySelector("#action-note").textContent =
    hireSection.hidden && ordersSection.hidden && flowSection.hidden ? "Complete the current exercise to unlock actions." : "";
  if (!currentExercise && !state.orderFlow?.review) {
    sidePanel(choices);
    if (!state.hiredEmployees.length) hireSection.scrollIntoView({block:"nearest"});
  } else {
    sidePanel(choices, false);
  }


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
      `ID ${employee.id} · ${employee.name} — ${employee.type}${age} — ` +
      `hire: ${employee.hire_cost} gold, ` +
      `wage: ${employee.daily_wage} gold/day`;

    if (state.company.gold - employee.hire_cost < state.creditLimit) {
      option.disabled = true;
      option.textContent += " · Over credit limit";
    }
    employeeSelect.appendChild(option);
  }
}

const guide = document.querySelector("#guide");
guide.addEventListener("click", () => {
  const lesson = document.querySelector("#lesson");
  lesson.hidden = !lesson.hidden;
  guide.setAttribute("aria-expanded", String(!lesson.hidden));
});

let activeExercise;
const nextHint = document.querySelector("#next-hint");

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
  document.querySelector("#stage").textContent = active
    ? `Exercise ${currentExercise} / 6` : `${done} / 6 complete`;
  document.querySelector("#steps").replaceChildren(...exercises.map(row => {
    const box = document.createElement("i");
    box.className = row.completed ? "done" : row === active ? "current" : "";
    return box;
  }));
  form.hidden = !active;
  lesson.hidden = true;
  guide.setAttribute("aria-expanded", "false");
  lesson.textContent = active
    ? active.ratings.map(r => skills.find(s => s.skill === r.skill).lesson.replace(" Example: ", "\nExample: ")).join("\n\n") +
      "\n\nAttempts: " + active.attempts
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

  for (const skill of skills) {
    if (skill.review) offerPractice(skill);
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
    tables.textContent = "Tables + practice";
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
    if (currentTest) {
      sqlInput.value = "";
      return;
    }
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
