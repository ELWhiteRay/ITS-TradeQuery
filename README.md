# TradeQuery

**Learn SQL by running a fantasy trading company.**

## Quick start (Node.js 26)

1. Run `node create-game.js "My Company"` for a new game.
2. Run `node server.js "saves/game-YOUR_SAVE"` with your own filename from `saves/` (You'll get it after running 1. ).
3. Open [TradeQuery](http://127.0.0.1:3000).

## Overview
The entire commit `b0228b1` was written by Codex. The instruction plan was also created with the help of AI to make it easier for players to understand what to do at each stage.

TradeQuery is a planned local web-based intelligent tutoring system for SQL beginners, developed in HTML, JavaScript and CSS. Players hire warehouse workers, buy goods, assemble customer orders and learn to query the company's data. The setting is medieval fantasy with dark humour.

![Concept art showing the company office and SQL exercise interface](course%20documentation/gamePic.png)

The story combines 12 SQL exercises with an economy, customer orders and employees with different strengths and risks. It teaches `SELECT`, `WHERE`, `JOIN`, `COUNT` and `SUM` through short examples, feedback and staged hints. A short pre-test and post-test assess the same skills in separate game contexts.

The project is in the specification stage. The first-stage design defines the scenario, complete initial catalog, tutoring exercises, assessments and rules; the application and database have not yet been implemented. Implementation starts with one playable SQL exercise, its feedback and saved attempt, and an order action; the rest of the agreed scenario follows in small steps.

The application is intended to run in the browser, with SQLite via JavaScript/WebAssembly and local saves in IndexedDB.

## Documentation

- [scenario and learning design](course%20documentation/Scenario%20and%20learning%20design.md)
- [Idea and learning objectives](course%20documentation/Idea%20and%20learning%20objective.md)
- [System architecture diagram](course%20documentation/System%20Architecture%20Diagram.canvas) (Obsidian Canvas)
