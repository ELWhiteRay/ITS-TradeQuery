# TradeQuery

**Learn SQL by running a fantasy trading company.**

TradeQuery is a local intelligent tutoring system for SQL beginners. Six exercises take you from hiring a warehouse worker to reading your first customer review.

## Quick start (Node.js 26)

1. Run `node create-game.js "My Company"` to create a save.
2. Run `node server.js "saves/game-7685c67c-0341-42eb-a351-9123ea2225e0.sqlite"`, replacing the example filename with yours. To resume, use an existing save.
3. Open [TradeQuery](http://127.0.0.1:3000) and keep the server running.

## Learning path

A new save opens with an optional five-question **pre-test**. After exercise 6, complete the **post-test** to see your scores side by side. Both tests use separate data and cover the same five skills. You can preview query results before submitting each answer.

## What you practise

- **`SELECT` and `FROM`** in all six exercises. Choose the columns and the table that answer a business question.
- **`WHERE`** in exercises 2–6. Find available workers, orders, supplier offers and the right review.
- **`AND` and `OR`** in exercise 5. Find quantity mismatches or damaged items belonging to the current order.

The tutor checks each skill separately, gives hints for the part of the query that needs work and offers extra practice after repeated difficulties. **Export** downloads a CSV with skill checks, attempts, errors, hints and test results.

**Optional DELETE practice** is available under **Company & employees**. Look up a worker with `SELECT`, then write a targeted `DELETE`. A correct answer dismisses that worker. The export tracks this exercise separately.

The browser interface uses HTML, CSS and JavaScript. A local Node.js server stores each game and its learning history in a SQLite file.

![Concept art showing the company office and SQL exercise interface](course%20documentation/gamePic.png)

## Documentation

- [Idea and learning objectives](course%20documentation/Idea%20and%20learning%20objective.md)
- [Scenario, skill matrix and evaluation plan](course%20documentation/Scenario%20and%20learning%20design.md)
- [System architecture diagram](course%20documentation/System%20Architecture%20Diagram.canvas) (Obsidian Canvas)

## AI assistance

The entire changes in commit `b0228b1` and after it, was created by Codex. The instruction plan was also created with the help of AI to make it easier for players to understand what to do at each stage.
