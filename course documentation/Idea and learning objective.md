https://github.com/ELWhiteRay/ITS-TradeQuery

# Idea and learning objectives

TradeQuery is a planned local web-based intelligent tutoring system that teaches introductory SQL through a fantasy business simulation. The learner manages a small trading company, hires warehouse staff, buys stock and fulfils customer orders. The world uses medieval fantasy and dark humour.

The target audience is learners with little or no SQL experience. The five skills are `SELECT`, `WHERE`, `JOIN`, `COUNT` and `SUM`. The learner writes read-only SQL queries to investigate game data, then uses interface controls to make business decisions. The story has 12 distinct learning exercises and a goal of three completed customer orders, with a possible fourth if already accepted.

The tutor checks SQL and results, gives staged hints and records attempts and hint use by skill. Each new concept has a brief example. Incorrect answers receive immediate feedback, and further hints are available on request. The final report presents game results and learning progress.

Short pre- and post-tests use comparable independent fantasy datasets. Each presents an overall task and five optional skill steps; the learner can instead solve the whole task in one query for an additional bonus. The pre-test can be skipped, while opening and finishing the post-test is required. Test data do not change the player's company.

## System architecture

- **Domain model:** company data, SQL concepts, exercises, examples and prepared hints.
- **Student model:** attempts, results, hint use and test outcomes for each skill.
- **Tutoring model:** SQL and result checking, feedback, staged hints and progress reporting.
- **Interface:** browser-based story, company state, schema examples, SQL editor, results and controls.

The application stores separate local save slots and provides an anonymous CSV export of learning activity. The prototype is intended to run locally without account registration.

## Evaluation

Participants with little or no SQL experience complete the optional pre-test, story and mandatory post-test. The two short tests use comparable tasks with different data. Record task success, active time and hint use. A possible research question is how learners' introductory SQL performance changes after using the system. The before/after comparison alone cannot establish that the hints caused an improvement.

For the complete rules, data catalog, exercises and assessment design, see [Stage 1: scenario and learning design](Scenario%20and%20learning%20design.md).
