# TradeQuery scenario and learning design

ChatGPT assisted with the detailed scenario and the starting balance.

## Playable scope

A beginner manages a fantasy trading company through one customer order. A new save starts on day 1 at 08:00 with 100 gold, no staff and an empty warehouse. The learner can skip the pre-test, then completes six SQL exercises. Reading the customer review opens the post-test. Its final screen compares results by skill.

The original concept also explored multiple orders, random worker events, joins and aggregation. Those are possible extensions. The database smoke test still contains twelve query examples. The playable sequence and skill requirements come from [skills.js](../skills.js).

## Learning exercises

The Q-matrix marks the skills required for each exercise. A checkmark means the skill is targeted. The tutor records evidence only when it can evaluate that part of the attempt.

| Exercise | SELECT | FROM | WHERE | AND | OR | Decision |
|---|:---:|:---:|:---:|:---:|:---:|---|
| 1. Meet the candidates | ✓ | ✓ | | | | Identify the people and worker types. |
| 2. Available candidates | ✓ | ✓ | ✓ | | | Hire one worker. A second hire is optional. |
| 3. Available orders | ✓ | ✓ | ✓ | | | Compare offers, accept one order and choose a product. |
| 4. Supplier offers | ✓ | ✓ | ✓ | | | Buy the goods, receive deliveries and start packing. |
| 5. Inspect the assembly | ✓ | ✓ | ✓ | ✓ | ✓ | Correct mismatches, buy missing stock if needed and ship. |
| 6. Read the review | ✓ | ✓ | ✓ | | | Check the customer's rating and comments. |

### Data available to learners

| Table | Columns |
|---|---|
| `employees` | `id, name, type, available, hire_cost, daily_wage` |
| `orders` | `id, customer_id, status, payment, accepted_at` |
| `supplier_offers` | `supplier_id, product_id, unit_price` |
| `assembly_check` | `order_id, product_id, product_name, required_quantity, selected_quantity, damaged_quantity` |
| `reviews` | `order_id, stars, text` |

**Available tables** and **Actions** can stay open together. The game binds `:product_id` to the chosen product and `:order_id` to the current order. The order board groups offers by customer. The SQL data keeps stable IDs even when the interface omits them.

### Reference answers in exercise order

`SELECT name, type FROM employees;`

`SELECT id, name, type FROM employees WHERE available = 1;`

`SELECT id, payment FROM orders WHERE status = 'available';`

`SELECT supplier_id, unit_price FROM supplier_offers WHERE product_id = :product_id;`

`SELECT product_name, required_quantity, selected_quantity, damaged_quantity FROM assembly_check WHERE order_id = :order_id AND (required_quantity <> selected_quantity OR damaged_quantity > 0);`

`SELECT stars, text FROM reviews WHERE order_id = :order_id;`

### Feedback and practice

The main editor accepts a single read-only SELECT query. A Node.js worker runs it against an isolated SQLite snapshot. The checker compares rows without requiring a particular row order. It preserves duplicates and column order, checks the required constructions and probes filters with additional rows. A result that happens to match on today's data can still fail a probe. These checks approximate SQL equivalence.

The **Hint** button opens short explanations. When the tutor locates an error, it shows the first hint for that skill automatically. Two more levels are available on request. For example, a missing pair of parentheses in exercise 5 may allow damaged units from another order through the filter. The AND hints explain that the order restriction must cover both alternatives.

Two failed checks or three hint levels for the same skill in one exercise flag that skill for review. The learner can open an extra query in **Tables + practice**. A practice attempt leaves the story step unchanged.

### Optional dismissal exercise

Choose **Delete** under **Company & employees**. The learner can look up an employee first, for example with `SELECT id, name FROM employees WHERE name = 'Bones';`. A single `DELETE FROM employees WHERE id = 4;` is valid only when employee 4 is the selected worker. A name equality is also accepted.

The server checks the target and updates the worker's status itself. It rejects a worker currently packing an order and protects the last employee when no affordable replacement exists. This exercise has three separate hints. Its results appear separately in the CSV and do not contribute to the five-point tests.

## Assessment

[assessment.js](../assessment.js) defines two comparable five-question tests. Each runs on separate, fixed employee and order data. No company actions, teaching hints or correctness feedback are available during a test. **Run query** previews rows or a SQL error. **Submit answer** records a valid query and advances. **Leave unanswered** records zero for the current question. Each question targets one skill and awards one point for a matching result using the required construction.

| Skill | Pre-test | Post-test |
|---|---|---|
| SELECT | Return employee name and daily wage. | Return employee name and hiring cost. |
| FROM | Return order ID and payment from the order table. | Return payment and order ID from the order table. |
| WHERE | Return names of employees earning at least 4 gold per day. | Use a threshold of 6 gold. |
| AND | Require availability and a daily wage of at least 4. | Require availability and a daily wage of at least 6. |
| OR | Return employees of type Orc or Human. | Return employees of type Goblin or Skeleton. |

Only the first pre-test screen offers **Skip pre-test**. A skipped pre-test has no baseline score. Existing saves with story activity have an unavailable baseline. The post-test opens immediately after exercise 6. Completing all five steps reveals the comparison and sample post-test answers. Each submitted step is saved. Reloading resumes the first unanswered step.

## Game rules

### Employees and time

| Worker | Hire cost | Daily wage | Shift | Light weight/hour | Heavy weight/hour |
|---|---:|---:|---:|---:|---:|
| Grib · Goblin | 5 | 2 | 8 h | 4 | 2 |
| Brug · Orc | 12 | 4 | 8 h | 5 | 8 |
| Mira · Human | 15 | 5 | 10 h | 4 | 4 |
| Bones · Skeleton | 50 | 0 | 24 h | 2 | 1 |

A shift begins at hiring and repeats every 24 game hours. Time advances through the controls in **Actions**. At midnight the company pays all hired workers. A delivery waits until someone is on duty. One worker packs the order. The game rounds working hours up and adds off-shift breaks. An order weighing 20 units or more uses the heavy rate.

### Products and assembly

Packing requires at least one unit in stock and an awake worker. If the selection is perfect, one unit stays on the shelf so the learner has a discrepancy to find. After exercise 5 the learner can correct quantities and order missing goods. The checker tests damaged items with additional example rows. Shipping requires correct quantities, no damaged units and a worker on duty.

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

Each new game selects five suppliers covering all ten products. Supplier n sells product n at base price, the next product for one extra gold and the product five positions ahead for two extra gold, cycling through the catalog. Each purchase costs `quantity × unit price + ceil(quantity × weight / 10) × tariff`. The order board sums the cheapest available purchase for each missing product, including delivery. Wages depend on elapsed time and appear separately.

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

Five of the twenty catalog orders are available in a new game. The learner chooses one.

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

Shipping on time earns the full payment and five stars. One late day earns four stars, and two or more earn three. Payment is rounded down after a 20% reduction per late day, with a minimum of 50% before rounding.

The credit limit is −20 gold. An action that would exceed it fails without changing the balance or clock. **Restart current order** restores the checkpoint just before acceptance, including staff, shifts, stock, deliveries, money, time and exercise completion. Attempts, skill ratings and hint history survive. The learner may then select a different order.

## Customer addresses

| Customer | Address |
|---|---|
| Morgana the Witch | Crooked Tower, Blackthorn Lane |
| Sir Turnip | Turnip Keep, North Road |
| Grim the Innkeeper | The Sleeping Dragon, Market Square |
| Lady Raven | Raven Manor, Old Forest Road |
| Brother Candle | Abbey of the Last Candle, Chapel Lane |

## Persistence and evaluation

The browser connects to [server.js](../server.js) on the local machine. Each save is a SQLite file under `saves/`. Submitted SQL may contain personal text. Keep save files private. **Export** downloads aggregate story checks, errors, attempts, hints, review flags, dismissal statistics and test rows. The CSV omits raw SQL and withholds test marks and error counts until the post-test is complete. A blank baseline indicates a skipped or unavailable pre-test.

For a course evaluation, recruit consenting beginners and use pseudonymous save identifiers. Report story completion out of six and both test scores out of five. Compare paired scores only for participants who completed both tests. Count skipped, unavailable and incomplete baselines separately. Test time measures visible question time recorded on submission. Record story time separately. Invite participants to rate task clarity, SQL entry, feedback, navigation and overall ease of use on a 1–5 scale, with optional comments.

Describe the four tutor components and compare the prototype with a cited SQL tutor in the report. One question per skill gives limited evidence. Performance can also reflect practice effects and familiarity with the interface. A before-and-after comparison alone cannot establish that hints caused improvement.
