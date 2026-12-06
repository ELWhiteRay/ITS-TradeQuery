# TradeQuery: scenario and learning design

For the detailed description and start balance was used ChatGPT 
## Purpose and scope

TradeQuery is a local web-based intelligent tutoring system for SQL beginners. The learner manages a small fantasy trading company with dark humour. The story contains 12 distinct SQL exercises and ends after three customer orders and all accepted or shipped orders are finished. A fourth order is possible if it was already accepted. Pre- and post-tests are separate from the 12 exercises. Target durations are 15–25 minutes for the story and approximately five minutes per test; neither is a hard limit.

The company starts on day 1 at 08:00 with 150 gold, no staff and an empty warehouse. The player names the company. Two warehouse workers may be employed, and two accepted, not-yet-shipped orders may be active. A shipped order frees its slot immediately. Additional concurrent orders become available after the first customer review, which appears immediately when the first order is shipped. The learner completes exercises in the listed order: exercise 6 opens after the first shipment, and exercise 7 opens after exercise 6. All 12 exercises must be completed before the story ends. A marketplace displays five randomly selected unaccepted orders, refreshed at midnight; completed orders do not reappear, and unaccepted ones can return. An order has status `available` in the learner’s SQL data only while it is on the current marketplace. All order requirements and the payment and deadline are visible before acceptance.

The learner uses SQL to inspect data; buttons select rows and perform hiring, ordering stock, assembling and shipping. SQL is read-only. Show the table names, columns and relationships with illustrative rows clearly labelled as examples, not current game data. Each new SQL topic has a short example before its first use. Execute valid read-only SQL against the current exercise data, compare its result with the expected result, and require the target construction for story exercises. Accept equivalent queries; matching result rows may be returned in any order. Count each SQL execution, including syntax errors, as an attempt. After the first incorrect attempt, show the first prepared task hint automatically; the learner can request the second and third prepared hints in order. Show syntax errors and a missing target construction as brief feedback in addition to the task hint. Hints are free. Record attempts, results and hint levels by skill. Mark a skill for review when any associated task needs at least two incorrect attempts or the learner requests the third hint, and show its mini-lesson again in the final report. This rule selects feedback from the learner’s recorded work without adding exercises.

## Game rules

### Time and employees

Time uses calendar days and hours. Hiring, firing, ordering supplies, selecting orders and correcting an assembled order are immediate. Supplier deliveries and assembly take time; customer orders are completed immediately upon shipment. An action to advance one day is always available, including when staff are absent. An option beside a delivery or assembly advances to its expected completion, processing intermediate events; if the last available worker dies or becomes unavailable, stop and allow the player to respond. Display assembly progress and estimated completion using known effects; recalculate after events. Round completion times up to the next whole hour while preserving fractional progress internally.

Employees begin their first shift at hiring time and start another every 24 hours. Assigning work mid-shift uses only its remaining hours. Midnight processes wages, employee deaths and attendance, supplier arrivals, orc damage and marketplace refresh in that order. Customer payments and reviews occur immediately when the player ships an order and do not wait for midnight. If a cost exceeds the credit limit, stop processing and restore the appropriate checkpoint before later events. Wages and daily risk for a new worker start on the next calendar day; a fired worker receives no wage for the firing day. Availability and speed change immediately at midnight, even during a shift. Deliveries awaiting reception enter the warehouse as soon as a worker is available; reception is instantaneous and does not interrupt assembly.

| Worker | Hire / dismissal | Daily wage | Shift | Light weight/hour | Heavy weight/hour | Trait |
|---|---:|---:|---:|---:|---:|---|
| Goblin | 5 | 2 | 8 h | 4 | 2 | Dies upon reaching age 7 days; candidate age is visible and advances before hiring. New candidates are aged 0–5 days. |
| Orc | 12 | 4 | 8 h | 5 | 8 | Each day independently has a 20% chance to damage one randomly selected intact unit from the warehouse or reserved assemblies. |
| Human | 15 | 5 | 10 h | 4 | 4 | Each day independently has a 15% chance of absence for the whole day; wages still apply. |
| Skeleton | 50 | 0 | 24 h | 2 | 1 | No daily wage. |

A goblin reaching age 7 dies before completing work that depends on it. If the assigned worker dies or is fired, unfinished work is paused until a replacement is assigned; progress and reserved goods remain. Two available workers may assemble the same order, with their speeds added; one worker cannot assemble two orders simultaneously. Another free worker may join an active assembly. An absent worker contributes no progress; the other continues. Manual replacement is otherwise limited to death, dismissal or adding a second worker.

An orc's daily damage check occurs after deliveries arrive. A damaged item stays damaged and cannot be damaged again. Its condition is revealed by an SQL inspection of the assembled goods. Remove a damaged unit from an assembly to discard it; an intact removed item returns to stock. The player can unknowingly ship damaged goods. If a love potion is damaged, the responsible orc is absent for the rest of that calendar day. If an energy potion is damaged, the orc works at 125% speed that calendar day and 50% the next. Overlapping multipliers multiply; absence overrides speed. Show an explanation of the orc's potion effect without identifying the damaged unit before inspection.

### Products and assembly

The player selects actual stock and integer quantities. The assembly's initial total selected weight determines its light/heavy category throughout; weight 20 or more is heavy. Work is processed continuously at the combined available workers' current rates. Empty assemblies finish instantly but need an available assigned worker. The composition is fixed during assembly and can be corrected after completion without additional time. Damaged goods count as missing when determining delivered correct quantities.

| ID | Product | Weight/unit | Base price |
|---:|---|---:|---:|
| 1 | Love potion | 1 | 9 |
| 2 | Bird scales | 1 | 4 |
| 3 | Nails | 3 | 3 |
| 4 | Planks | 5 | 5 |
| 5 | Rope | 2 | 4 |
| 6 | Candles | 1 | 2 |
| 7 | Iron ingot | 6 | 7 |
| 8 | Leather boots | 2 | 8 |
| 9 | Energy potion | 1 | 7 |
| 10 | Self-sweeping broom | 2 | 12 |

### Suppliers

There are ten permanent suppliers. Each midnight select uniformly from five-supplier combinations covering all ten products. Suppliers have unlimited stock. Each supplier sells its numbered first product at base price, the next product cyclically at base price plus 1, and the product five positions after the first cyclically at base price plus 2. Thus supplier 10 sells products 10, 1 and 5. All products in a basket arrive together after that supplier's delivery time. Delivery costs `ceil(total basket weight / 10) × tariff`; one basket from one supplier incurs one delivery fee. Purchase is immediate and shipping time starts at purchase. The player needs an available worker to purchase; shipment receipt waits for an available worker. Prices and the delivery cost are visible before purchase.

| # | Supplier | Delivery hours | Tariff per started 10 weight |
|---:|---|---:|---:|
| 1 | Sleepy Cauldron | 12 | 2 |
| 2 | Feathered Shop | 24 | 1 |
| 3 | Rusty Nail | 18 | 2 |
| 4 | Three Witches' Sawmill | 36 | 1 |
| 5 | Knot and Noose | 12 | 3 |
| 6 | Last Candle | 24 | 2 |
| 7 | Iron Anvil | 36 | 2 |
| 8 | Giant's Boot | 18 | 3 |
| 9 | Lively Cauldron | 12 | 2 |
| 10 | Broom & Company | 24 | 1 |

### Customers and orders

Five customers have fixed addresses and four orders each: 1 **Morgana the Witch** (orders 1, 6, 11, 16), 2 **Sir Turnip** (2, 7, 12, 17), 3 **Grim the Innkeeper** (3, 8, 13, 18), 4 **Lady Raven** (4, 9, 14, 19), 5 **Brother Candle** (5, 10, 15, 20). Addresses are narrative only. Product notation `4×3` means three units of product 4. Deadlines count the acceptance day: accepted on day 3 with five days means shipment must start by the end of day 7. Shipment completes immediately; payment and review appear at the same time. Supplier delivery times remain unchanged.

| Order | Products | Payment | Days | Order | Products | Payment | Days |
|---:|---|---:|---:|---:|---|---:|---:|
| 1 | 1×2, 6×3 | 53 | 4 | 11 | 8×3, 5×2 | 71 | 5 |
| 2 | 2×4, 3×3 | 56 | 5 | 12 | 2×5, 10×1 | 71 | 3 |
| 3 | 4×3, 5×2 | 51 | 3 | 13 | 4×4, 7×2 | 75 | 4 |
| 4 | 7×2, 3×4 | 58 | 4 | 14 | 3×4, 6×5 | 49 | 5 |
| 5 | 8×2, 6×4 | 53 | 5 | 15 | 9×3, 8×1 | 64 | 3 |
| 6 | 9×2, 2×3 | 58 | 3 | 16 | 10×2, 1×1 | 73 | 4 |
| 7 | 10×1, 5×3 | 53 | 4 | 17 | 5×4, 4×2 | 58 | 5 |
| 8 | 3×5, 4×2 | 56 | 5 | 18 | 7×2, 8×2 | 66 | 3 |
| 9 | 7×3, 6×2 | 56 | 3 | 19 | 2×4, 6×3, 9×1 | 64 | 4 |
| 10 | 1×1, 9×2 | 51 | 4 | 20 | 3×3, 4×2, 10×1 | 69 | 5 |

### Payment, review and recovery

Let `ordered` be the total number of ordered units and `correct` the number of intact ordered units shipped, capped per product at the ordered quantity. Extra goods are not paid for. Payment is `floor(order payment × correct / ordered × max(0.5, 1 − 0.2 × late days))`. Shipment may be empty; its payment is zero and it still counts as a completed order. A delivery is late only when shipment starts after the deadline day.

Start a review at five stars. Subtract one star for one late day, two for two or more; subtract one, two, three or four stars for missing fractions `(0,20%]`, `(20%,30%]`, `(30%,40%]` and `(40%,100%]`, respectively. Subtract one additional star if any product not ordered was shipped; surplus units of an ordered product add no penalty but are mentioned in the review. Clamp the final rating to one star. Report damage as missing when it reduces the number of intact ordered units. Customer reviews affect no later orders.

The balance can reach −20 gold inclusive; income automatically reduces the debt. Before every order is accepted, snapshot the complete game world. A cost that would cross the credit limit rolls back to the affected order's acceptance point; shared costs, including stock purchases and wages, belong to the most recently accepted order, including active orders. The entire game world, clock, stock, employees, orders, deliveries and story-task state return to the checkpoint; SQL attempts and hint history remain. If order A was accepted before order B, then A was shipped, and a shared expense exceeds the limit, restore B’s checkpoint: A becomes active again and B is unaccepted. Show the player the cause, checkpoint order and restored state. The same offer may be selected again. Restore the marketplace at the snapshot but draw future random events anew. Before any order has ever been accepted, crossing the limit restarts the game after a message and confirmation. Between orders, shared costs roll back to the most recently completed order. At the end, if all accepted orders are finished and the balance is negative, roll back to selection of the last paid order. No new orders are allowed after the third review to repay the debt.

## Implementation order

1. Build one local playable path with one warehouse worker, one order, one SQL exercise, query checking, feedback and hints, a saved attempt and one order action. Verify that a learner can make an attempt, receive help, complete the exercise and continue.
2. Extend the working path in small steps to cover the remaining exercises, pre- and post-tests, student progress and local saves.
3. Add the agreed game rules, including suppliers, warehouse stock, worker effects, game time, concurrent orders and rollback. Validate their interactions and complete the three-order story.
4. Check the complete prototype against the acceptance scenarios below and run the evaluation. Measure its duration rather than assuming it meets the target.

The first path is a development milestone. The final prototype retains the full scenario and rules specified in this document.

## Prototype implementation and SQL checking

The application uses HTML, JavaScript and CSS and runs locally in the browser without an application backend or account. A local static web server serves the application files over localhost; the development team does not need to implement a server. Bundle the SQLite JavaScript/WebAssembly library with the application to execute real SQLite queries in the browser ([SQLite JavaScript/WASM documentation](https://www.sqlite.org/wasm/doc/trunk/index.md)). Store game state, learner progress and separate save slots in the browser’s IndexedDB; they persist across page reloads and browser restarts on the same origin. The application must report storage failures and let the player retry rather than silently losing progress. Separate pre- and post-test datasets do not modify game state.

JavaScript owns all changes to the game. For each SQL attempt, create an in-memory SQLite snapshot containing only the documented learner-facing tables and views. Execute one read-only statement on this snapshot, separately from saved game state. Run the query in a Web Worker so a long-running query can be stopped without freezing the interface. Use SQLite authorisation to permit reads and necessary SELECT operations while rejecting writes, schema changes, attachment, pragmas and extension loading ([SQLite authorizer API](https://sqlite.org/wasm/doc/tip/api-c-style.md)). Apply a time or execution-step limit and a result-row limit; show understandable errors when a query is rejected or exceeds a limit. Test these safeguards with write attempts and expensive queries.

Each exercise defines its required output fields and a reference query using the selected order or product. The tutor evaluates the reference and the learner query against the same snapshot. Compare the number of columns and the multiset of result rows, ignoring row order but retaining duplicates; the exercise specifies output-column order. When aliases differ, their spelling does not affect grading. To check a required construction, inspect SQL tokens outside comments and string literals; this is a lightweight teaching check, not a proof of semantic understanding. Give syntax errors, missing-construction feedback and wrong-result feedback separately. Bind `:order_id` and `:product_id` from the visible selected context.

This result-based assessment can accept a query that happens to produce the answer without demonstrating the intended reasoning. A correct combined test query earns the separate bonus, while each skill is credited only when the corresponding construction appears in a successful query as specified below. This lightweight construction check does not prove semantic understanding; report that limitation when interpreting pre- and post-test scores.

## Learning exercises

The following contracts use the game-facing SQL schema described below. An example query illustrates a correct approach; the checker must compare results with the current state and accept equivalent SQL. The player can select among multiple returned eligible rows. Exercises whose order-specific data changes after rollback must be solved again; attempt history and previously shown mini-lessons remain.

Use these exposed tables/views: `employees(id, name, type, available, hire_cost, daily_wage)`, `orders(id, customer_id, status, payment, accepted_at)`, `customers(id, name)`, `order_items(order_id, product_id, quantity)`, `products(id, name, weight, stock)`, `suppliers(id, name, available)`, `supplier_offers(supplier_id, product_id, unit_price)`, `assembly_check(order_id, product_id, product_name, required_quantity, selected_quantity, damaged_quantity)` and `reviews(order_id, stars, text)`. `assembly_check` includes every product appearing in the requirement or selected assembly, including extra goods. Examples use `:order_id` for the currently selected order and `:product_id` for the product selected for that exercise. The interface displays their values and binds these parameters automatically for learner queries; it asks the learner to make the selection before opening the exercise. The `supplier_offers` view contains offers from the five currently available suppliers only. `employees` contains current candidates and hired workers; `available` means available for the relevant exercise, with candidates available to hire in exercise 2. `orders` contains the current marketplace and accepted or completed orders, not unavailable catalog entries.

| # | Goal and exercise | Example SQL | Progressive hints |
|---:|---|---|---|
| 1 | SELECT: inspect candidates. Return names and types. | `SELECT name, type FROM employees;` | Choose the candidate table. → Select two columns. → Use `SELECT name, type FROM employees`. |
| 2 | WHERE: find candidates available for warehouse work. | `SELECT id, name, type FROM employees WHERE available = 1;` | Use the availability column. → Filter rows with `WHERE`. → Compare `available` with `1`. |
| 3 | WHERE: find available orders. | `SELECT id, payment FROM orders WHERE status = 'available';` | Inspect order status. → Filter for available orders. → Use `status = 'available'`. |
| 4 | WHERE: find currently available offers for a needed product. | `SELECT supplier_id, unit_price FROM supplier_offers WHERE product_id = :product_id;` | Use the offers table. → Filter by product ID. → Compare `product_id` to the selected product. |
| 5 | WHERE: inspect composition and integrity. Return every mismatched or damaged position for the selected order. | `SELECT product_name, required_quantity, selected_quantity, damaged_quantity FROM assembly_check WHERE order_id = :order_id AND (required_quantity <> selected_quantity OR damaged_quantity > 0);` | Use the assembly check view. → Compare required and selected quantities and inspect damage. → Combine the order filter with the two error conditions. |
| 6 | WHERE: read the first order's review. | `SELECT stars, text FROM reviews WHERE order_id = :order_id;` | Reviews refer to orders. → Filter by order ID. → Select `stars` and `text`. |
| 7 | JOIN: display available orders with customers. | `SELECT orders.id, customers.name FROM orders JOIN customers ON orders.customer_id = customers.id WHERE orders.status = 'available';` | Orders contain a customer ID. → Join orders and customers. → Match `orders.customer_id` to `customers.id`. |
| 8 | JOIN: show names and quantities for the selected order. | `SELECT products.name, order_items.quantity FROM order_items JOIN products ON order_items.product_id = products.id WHERE order_items.order_id = :order_id;` | Order items contain product IDs. → Join order items with products. → Filter by the selected order. |
| 9 | JOIN: show supplier names and prices for a needed product. | `SELECT suppliers.name, supplier_offers.unit_price FROM supplier_offers JOIN suppliers ON supplier_offers.supplier_id = suppliers.id WHERE supplier_offers.product_id = :product_id AND suppliers.available = 1;` | Offers refer to suppliers. → Join by supplier ID. → Filter the chosen product and available suppliers. |
| 10 | COUNT: count available orders. | `SELECT COUNT(*) AS order_count FROM orders WHERE status = 'available';` | Count rows in orders. → Use `COUNT(*)`. → Restrict status to available. |
| 11 | SUM: calculate the total quantity in the selected order. | `SELECT SUM(quantity) AS total_units FROM order_items WHERE order_id = :order_id;` | Quantities are in order items. → Use `SUM(quantity)`. → Filter by order ID. |
| 12 | JOIN: show the customer's name and review for a completed order. | `SELECT customers.name, reviews.stars, reviews.text FROM orders JOIN customers ON orders.customer_id = customers.id JOIN reviews ON reviews.order_id = orders.id WHERE orders.id = :order_id;` | Start with orders. → Join its customer and review. → Filter on the selected order ID. |

On the first assembly, if the selected quantities match the order and contain no damaged goods, the system adds one intact nail as a tutorial gift directly into the assembly. Otherwise the existing mismatch is used. The learner finds the mismatch using exercise 5 and must correct the first order before shipment; a removed intact nail returns to stock. The event repeats if rollback returns the game to this exercise.

## Assessment

Run a pre-test before the story and a post-test after all orders and story exercises. Each is one business question with five independent steps, one for each skill, and an alternative single combined query. Both use separate read-only fantasy datasets unrelated to the company. No hints or correctness feedback appear during a test. Learners can run multiple queries, see actual SQL results and errors, skip steps, and finish with unanswered steps. The pre-test can be skipped via “I have no experience”; record it as skipped, not zero. Opening and finishing the post-test is mandatory. Pause game time during tests. Record active time, excluding hidden or closed tabs; resume saved answers and elapsed time after reopening.

Use these parallel datasets and prompts; the final query must produce the matching count and sum together, and each step is assessed independently by its expected result. The sample answers define the outcome, not the only permitted SQL.

| Dataset | Customers `(id, name)` | Orders `(id, customer_id, status)` | Items `(order_id, product, quantity, unit_price)` | Target |
|---|---|---|---|---|
| Pre-test | `(1, 'Mara'), (2, 'Odo')` | `(10, 1, 'open'), (11, 2, 'closed')` | `(10, 'Nails', 3, 2), (10, 'Rope', 2, 4), (11, 'Candles', 5, 1)` | Open order for Mara: 2 item rows, total value 14 |
| Post-test | `(1, 'Nera'), (2, 'Garr')` | `(20, 1, 'open'), (21, 2, 'closed')` | `(20, 'Planks', 2, 5), (20, 'Boots', 3, 4), (21, 'Rope', 4, 3)` | Open order for Nera: 2 item rows, total value 22 |

In each variant, show the complete target question and five optional independent steps: (1) SELECT customer names; (2) WHERE to select the target customer's open order; (3) JOIN order items to that order and customer, returning product, quantity and unit price; (4) COUNT the matching item rows; (5) SUM `quantity * unit_price` for those rows. Each step is correct when its final submitted query returns its expected result and uses its target construction. A correct single combined query returning the target count and value earns a separate +1 bonus, whether or not the learner attempted the steps. For each of the five skills, award one point if either its independent step is correct or the successful combined query contains that skill’s construction; otherwise award zero. A combined query need not contain all five constructions to earn its bonus. Detect constructions outside SQL comments and string literals. Record the solution route, individual step results, constructions detected in the combined query and bonus; after the post-test show a per-skill comparison where a pre-test exists and concise sample solutions. Construction detection is an approximation, not proof of mastery.

Example combined query for the pre-test (replace `Mara` with `Nera` for the post-test):

```sql
SELECT COUNT(*) AS item_rows, SUM(i.quantity * i.unit_price) AS total_value
FROM order_items AS i
JOIN orders AS o ON i.order_id = o.id
JOIN customers AS c ON o.customer_id = c.id
WHERE o.status = 'open' AND c.name = 'Mara';
```

## Persistence and validation

Create one automatically named save slot per new game in the browser’s IndexedDB; autosave subsequent actions into the same slot. A new game starts a fresh company and learning history. Allow loading and deletion with confirmation. Persist pending deliveries, assembly progress, shifts, status effects, checkpoints, test answers and statistics. Export attempts, hints, test results, skipped status, active time, solution route and bonus as pseudonymous CSV. Since learner-entered SQL can contain personal information, inspect exported data before sharing.

Before implementation, check every order's quantities, weight, supply coverage and deadline against the catalog. Check that every eligible five-supplier assortment permits at least one first order with a human, the initial budget and no random events. Check a three-order walkthrough, including deliveries, wages, reviews and the 12 learning steps. Implementation acceptance must additionally cover SQL alternatives and errors, two concurrent orders, rollback with preserved learning data, simultaneous midnight events, damaged and extra goods, employee shifts and potion interactions, save/reload and both test paths.

## Evaluation for the course report

Document the teaching problem, target group, research question, and the domain, student, tutoring and interface models. Compare at least one existing SQL tutoring system with TradeQuery using a cited source in the report; do not claim a literature comparison has already been completed. Explain the implemented solution and the limits of its SQL checks, local storage and game simulation.

For each consenting participant, record a pseudonymous save identifier, story task success, attempts, hint use and active completion time, plus pre- and post-test scores, skipped status and test time. Define task success as a correctly completed exercise; report the number of completed exercises out of 12 and participant count alongside any rate. Compare pre- and post-test results only for participants who completed both; show skipped and unfinished tests separately. The optional pre-test and small sample may bias the comparison, and a before/after result cannot establish that the tutor caused a change.

After the post-test, invite the participant to complete a short usability questionnaire with five 1–5 agreement items: task clarity, ease of SQL input, feedback usefulness, navigation, and overall ease of use. Include one optional free-text question for difficulties. This is a project-specific survey, not a validated instrument. Report response counts and the distribution or median of each item rather than treating missing answers as negative. Keep the survey optional, explain the study and avoid collecting names in the application. Exported SQL text may contain whatever a learner typed, so inspect it before sharing; pseudonymous data are not guaranteed anonymous. Present limitations and future work without claiming results before the study is conducted.

## Lesson examples and assessment answers

Show these brief examples the first time each construction is needed. Example data are explanatory and do not represent the live company.

| Skill | Explanation | Example |
|---|---|---|
| SELECT | Select the columns to display from a table. | `SELECT name, type FROM employees;` |
| WHERE | Keep rows satisfying a condition; `AND` and `OR` combine conditions. | `SELECT name FROM employees WHERE available = 1;` |
| JOIN | Combine related rows using matching identifiers. | `SELECT orders.id, customers.name FROM orders JOIN customers ON orders.customer_id = customers.id;` |
| COUNT | Count matching rows. | `SELECT COUNT(*) FROM orders WHERE status = 'available';` |
| SUM | Add values across matching rows. | `SELECT SUM(quantity) FROM order_items WHERE order_id = 10;` |

For both tests, let `:target_name` be Mara for the pre-test and Nera for the post-test. Illustrative solutions for the five independent steps are:

```sql
-- SELECT: all customer names
SELECT name FROM customers;

-- WHERE: the target customer's open order, using the given target customer ID
SELECT id FROM orders WHERE customer_id = 1 AND status = 'open';

-- JOIN: product details in the target customer's open order
SELECT i.product, i.quantity, i.unit_price
FROM order_items AS i
JOIN orders AS o ON i.order_id = o.id
JOIN customers AS c ON o.customer_id = c.id
WHERE c.name = :target_name AND o.status = 'open';

-- COUNT: number of item rows in the target open order
SELECT COUNT(*) FROM order_items WHERE order_id = :target_order_id;

-- SUM: total value of items in the target open order
SELECT SUM(quantity * unit_price) FROM order_items WHERE order_id = :target_order_id;
```

The exercise displays target customer ID 1 and target order ID 10 in the pre-test or 20 in the post-test, so that each step is independently solvable. It automatically binds `:target_name` and `:target_order_id` to the visible values for the active test; equivalent SQL using literal values is also accepted. Expected results are:

| Step | Pre-test | Post-test |
|---|---|---|
| SELECT | `Mara`, `Odo` | `Nera`, `Garr` |
| WHERE | `10` | `20` |
| JOIN | `Nails, 3, 2`; `Rope, 2, 4` | `Planks, 2, 5`; `Boots, 3, 4` |
| COUNT | `2` | `2` |
| SUM | `14` | `22` |

The five skills each contribute at most one point, from either a correct independent step or the corresponding construction in a correct combined query. A correct combined query also gives a separately recorded bonus. Multiple attempts are allowed; evaluate the learner's final submitted query per step or combined query. Results must be shown as actual query output, without correctness feedback until the test ends.

## Customer addresses

| Customer | Address |
|---|---|
| Morgana the Witch | Crooked Tower, Blackthorn Lane |
| Sir Turnip | Turnip Keep, North Road |
| Grim the Innkeeper | The Sleeping Dragon, Market Square |
| Lady Raven | Raven Manor, Old Forest Road |
| Brother Candle | Abbey of the Last Candle, Chapel Lane |

### Worked three-order balance check

This example assumes no human absences or other random disruptions, stock is purchased at the specified time, and the indicated orders appear on the order market. It illustrates one path rather than proving every possible playthrough.

1. Day 1, 08:00: hire one human for 15. Accept order 1. Supplier set `{1, 3, 4, 5, 6}` covers all products. Buy two love potions from supplier 1 for 18 plus 2 delivery and three candles from supplier 6 for 6 plus 2 delivery: total 28. The last delivery arrives on day 2 at 08:00. Assemble weight 5 in two rounded hours; ship at 10:00 and immediately receive 53 and the review.
2. Day 2, 10:00: accept order 2. Supplier set `{1, 2, 3, 4, 5}` covers all products. Buy four bird scales and three nails from supplier 2 for 28 plus 2 delivery. They arrive on day 3 at 10:00. Assemble weight 13 in four hours; ship at 14:00 and immediately receive 56 and the review.
3. Day 3, 14:00: accept order 3. With supplier set `{1, 2, 3, 4, 5}`, buy three planks and two ropes from supplier 4 for 25 plus 2 delivery. They arrive on day 5 at 02:00. The human's shift resumes at 08:00; assemble weight 19 in five hours and ship at 13:00, before the end of day 5. Immediately receive 51 and the review.

Four midnight wages total 20. Final balance: `150 − 15 − 28 − 30 − 27 − 20 + 53 + 56 + 51 = 190` gold. The first tutorial adds one extra nail; this calculation leaves it unused on the warehouse shelf. SQL tasks and corrective actions do not advance game time. The human has no absence in this example.


