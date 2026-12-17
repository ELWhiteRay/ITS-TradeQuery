# Idea and learning objectives

[TradeQuery repository](https://github.com/ELWhiteRay/ITS-TradeQuery)

TradeQuery teaches introductory SQL through a fantasy trading company. Each query answers a question the learner needs to act on. Who is available for work? Which suppliers sell the goods? What went wrong while packing the order?

The intended audience is people with little or no SQL experience. The six exercises follow one order through to its customer review.

## What learners should be able to do

| Skill | Observable behaviour | Exercises |
|---|---|---|
| `SELECT` | Return the requested columns in the specified order. | 1–6 |
| `FROM` | Choose the table that contains the relevant records. | 1–6 |
| `WHERE` | Restrict the result to rows that match a business condition. | 2–6 |
| `AND` | Apply the current order restriction to every kind of packing problem. | 5 |
| `OR` | Include both quantity mismatches and damaged goods, even when only one condition holds. | 5 |

The five skills are assessed separately. For example, a learner may choose the right table and columns but forget to group alternatives in parentheses. The tutor can direct attention to the condition while recognising the correct parts of the query.

An optional **DELETE** exercise asks the learner to dismiss one specific worker. The learner can first look up the employee ID with a read-only query. A correct dismissal changes the company and is recorded separately from the six story exercises.

## How the tutor works

- **Domain model** — [skills.js](../skills.js) maps each exercise to its required skills, reference query components, short explanations, hints and practice tasks.
- **Student model** — [tutor.js](../tutor.js) records attempts, outcomes, hint levels and individual skill checks in the game's SQLite save.
- **Tutoring model** — [query-worker.js](../query-worker.js) checks the result and the required SQL constructions. The tutor selects up to three hints for an identified difficulty. Two errors or three hints for the same skill in one exercise trigger optional practice.
- **Interface** — the browser shows the task, editor, results and company. Learners can keep **Available tables** and **Actions** open together. **Export** downloads a CSV summary.

## Evaluation question

Can beginners apply these five skills to new data after completing the order? A proposed study uses comparable tasks before and after play. It measures each skill separately because a correct inspection query provides only one story exercise's worth of evidence for `AND` and `OR`.

The game opens the optional pre-test on a new save and the post-test after exercise 6. Both use independent data and withhold scores until the end. Each test awards up to five points. Optional DELETE practice has its own statistics and does not affect either score. The [scenario and learning design](Scenario%20and%20learning%20design.md) includes the exercise matrix, examples, scoring and limitations.
