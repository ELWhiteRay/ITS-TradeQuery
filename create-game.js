const crypto = require("node:crypto");
const path = require("node:path");
const { createGame } = require("./database");

const companyName = process.argv.slice(2).join(" ").trim();

if (!companyName) {
  console.error('Set company name: node create-game.js "My Company"');
  process.exitCode = 1;
} else {
  const filename = path.join(
    __dirname,
    "saves",
    `game-${crypto.randomUUID()}.sqlite`
  );

  try {
    const db = createGame(filename, companyName);

    const company = db
      .prepare(
        `
      SELECT name, gold, current_day, current_hour
      FROM company
      WHERE id = 1
    `).get();

    console.log("New Game created:");
    console.log(`Company: ${company.name}`);
    console.log(`Budget: ${company.gold} gold`);
    console.log(`Time: day ${company.current_day}, ${company.current_hour}:00`);
    console.log(`File: ${filename}`);

    db.close();
  } catch (error) {
    console.error(`Can't create the Game: ${error.message}`);
    process.exitCode = 1;
  }
}
