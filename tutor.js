const { runQuery } = require("./query-runner");
const { getGameState, completeExercise } = require("./game-actions");

const { matrix, tasks, lessons, practice, hintsFor } = require("./skills");

function initialize(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tutor_events (
      id INTEGER PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      exercise_id INTEGER NOT NULL REFERENCES exercise_progress(exercise_id),
      skill TEXT NOT NULL, activity TEXT NOT NULL,
      sql_text TEXT, outcome TEXT NOT NULL, hint_level INTEGER, feedback TEXT
    );
    CREATE TABLE IF NOT EXISTS tutor_ratings (
      event_id INTEGER NOT NULL REFERENCES tutor_events(id),
      skill TEXT NOT NULL, correct INTEGER CHECK(correct IN (0,1)),
      PRIMARY KEY(event_id, skill)
    );
    DROP INDEX IF EXISTS tutor_hint_once;
    CREATE UNIQUE INDEX IF NOT EXISTS tutor_hint_per_skill
      ON tutor_events(exercise_id, skill, hint_level) WHERE outcome='hint';
  `);
}

function report(db, current) {
  const exercises = db
    .prepare(
      `
    SELECT p.exercise_id AS id, p.completed, count(e.sql_text) AS attempts,
      count(CASE WHEN e.sql_text IS NOT NULL AND e.outcome NOT IN ('correct','system') THEN 1 END) AS errors,
      count(e.hint_level) AS hints
    FROM exercise_progress p LEFT JOIN tutor_events e
      ON p.exercise_id=e.exercise_id AND e.activity='story'
    WHERE p.exercise_id BETWEEN 1 AND 6 GROUP BY p.exercise_id ORDER BY p.exercise_id
  `,
    )
    .all();
  const results = db
    .prepare(
      `
    SELECT e.exercise_id AS id, r.skill, count(r.correct) AS assessed,
      sum(r.correct=0) AS errors, max(r.correct) AS demonstrated
    FROM tutor_ratings r JOIN tutor_events e ON e.id=r.event_id
    GROUP BY e.exercise_id,r.skill
  `,
    )
    .all();
  const history = db
    .prepare(
      `SELECT exercise_id AS id, skill, hint_level, feedback
    FROM tutor_events WHERE outcome='hint' ORDER BY hint_level`,
    )
    .all();
  for (const row of exercises) {
    row.title = tasks[row.id][0];
    row.ratings = matrix[row.id].map((skill) => {
      const result = results.find(
        (item) => item.id === row.id && item.skill === skill,
      );
      const hints = history.filter(
        (item) => item.id === row.id && item.skill === skill,
      ).length;
      const errors = result?.errors ?? 0;
      return {
        skill,
        assessed: result?.assessed ?? 0,
        demonstrated: !!result?.demonstrated,
        errors,
        hints,
        review: errors >= 2 || hints >= 3,
      };
    });
    row.review = row.ratings.some((r) => r.review);
  }
  const skills = Object.keys(lessons).map((skill) => {
    const flag = exercises.find((row) =>
      row.ratings.some((r) => r.skill === skill && r.review),
    );
    const stats = db
      .prepare(
        `SELECT count(*) AS attempts, count(CASE WHEN outcome='correct' THEN 1 END) AS solved
      FROM tutor_events WHERE activity='practice' AND skill=?`,
      )
      .get(skill);
    return {
      skill,
      lesson: lessons[skill],
      review: !!flag,
      source: flag?.id,
      practice: flag ? practice[skill][0] : null,
      ...stats,
    };
  });
  const last = db
    .prepare(
      `SELECT skill FROM tutor_events WHERE exercise_id=? AND activity='story'
    AND sql_text IS NOT NULL AND outcome NOT IN ('correct','system') ORDER BY id DESC LIMIT 1`,
    )
    .get(current ?? null);
  const focus = last?.skill;
  const hints = history
    .filter((h) => h.id === current && h.skill === focus)
    .map((h) => h.feedback);
  return { exercises, skills, hints, focus };
}

function hint(db, id, level, skill) {
  const current = getGameState(db).currentExercise;
  if (!current || current !== id)
    throw Error("This exercise is no longer active.");
  const { focus, hints } = report(db, id);
  if (
    !hints.length ||
    hints.length >= 3 ||
    level !== hints.length + 1 ||
    (skill && skill !== focus)
  )
    throw Error("This hint is unavailable.");
  recordHint(db, id, focus, level);
}

function recordHint(db, id, skill, level) {
  db.prepare(
    `INSERT OR IGNORE INTO tutor_events(exercise_id,skill,activity,outcome,hint_level,feedback)
    VALUES(?,?,'story','hint',?,?)`,
  ).run(id, skill, level, hintsFor(id, skill)[level - 1]);
}

async function submit(db, payload) {
  const state = getGameState(db);
  const extra = payload.practice !== undefined;
  const skill = payload.practice;
  const source = extra
    ? report(db).skills.find((row) => row.skill === skill && row.review)?.source
    : state.currentExercise;
  if (
    !source ||
    (!extra &&
      payload.exerciseId !== undefined &&
      payload.exerciseId !== source)
  )
    throw Error("This exercise is unavailable. Refresh the page.");
  const employees = db.prepare("SELECT * FROM employees").all();
  const flow = state.orderFlow;
  const tables = {};
  if (!extra) {
    for (const name of ["supplier_offers", "assembly_check", "reviews"])
      tables[name] = db.prepare("SELECT * FROM " + name).all();
  }
  const result = await runQuery(
    payload.sql,
    employees,
    extra ? skill : source,
    extra ? [] : db.prepare("SELECT * FROM orders").all(),
    tables,
    extra ? null : flow,
  );
  const correct = result.feedback?.correct === true;
  const outcome = correct ? "correct" : result.errorType || "system";
  db.exec("BEGIN IMMEDIATE");
  try {
    const latest = getGameState(db);
    const stale =
      !extra &&
      (latest.currentExercise !== source ||
        latest.orderFlow?.product_id !== flow?.product_id ||
        latest.orderFlow?.order_id !== flow?.order_id);
    const event = db
      .prepare(
        `INSERT INTO tutor_events(exercise_id,skill,activity,sql_text,outcome,feedback)
      VALUES(?,?,?,?,?,?)`,
      )
      .run(
        source,
        skill ?? result.focus ?? "overall",
        extra ? "practice" : "story",
        payload.sql,
        stale ? "system" : outcome,
        stale
          ? "Exercise changed."
          : result.feedback?.message || result.message,
      );
    if (!extra && !stale) {
      const insert = db.prepare(
        "INSERT INTO tutor_ratings(event_id,skill,correct) VALUES(?,?,?)",
      );
      for (const [name, passed] of Object.entries(result.scores || {})) {
        insert.run(
          event.lastInsertRowid,
          name,
          passed === null ? null : Number(passed),
        );
      }
      if (correct) completeExercise(db, source);
      else if (result.focus) recordHint(db, source, result.focus, 1);
    }
    db.exec("COMMIT");
    return stale
      ? { ok: false, message: "Exercise changed. Please try again." }
      : result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

module.exports = { initialize, report, hint, submit };
