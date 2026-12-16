const matrix = {
  1: ["SELECT", "FROM"],
  2: ["SELECT", "FROM", "WHERE"],
  3: ["SELECT", "FROM", "WHERE"],
  4: ["SELECT", "FROM", "WHERE"],
  5: ["SELECT", "FROM", "WHERE", "AND", "OR"],
  6: ["SELECT", "FROM", "WHERE"],
};

const tasks = {
  1: ["Meet the candidates", "employees", "name, type"],
  2: ["Available candidates", "employees", "id, name, type", "available = 1"],
  3: ["Available orders", "orders", "id, payment", "status = 'available'"],
  4: [
    "Supplier offers",
    "supplier_offers",
    "supplier_id, unit_price",
    "product_id = :product_id",
  ],
  5: [
    "Inspect the assembly",
    "assembly_check",
    "product_name, required_quantity, selected_quantity, damaged_quantity",
    "order_id = :order_id AND (required_quantity <> selected_quantity OR damaged_quantity > 0)",
  ],
  6: ["Read the review", "reviews", "stars, text", "order_id = :order_id"],
};

const lessons = {
  SELECT:
    "SELECT lists output columns in order. Example: SELECT name, daily_wage FROM employees;",
  FROM: "FROM identifies the source table. Example: SELECT id FROM employees;",
  WHERE:
    "WHERE keeps rows that meet a condition. Example: WHERE daily_wage < 5.",
  AND: "AND requires both conditions to be true. Group alternatives inside parentheses.",
  OR: "OR accepts either condition, including when both are true.",
};

const practice = {
  SELECT: [
    "From employees, show type and daily_wage in that order for every worker.",
    "SELECT type, daily_wage FROM employees",
  ],
  FROM: [
    "Return name and hire_cost for every candidate. Choose the table with employee records.",
    "SELECT name, hire_cost FROM employees",
  ],
  WHERE: [
    "From employees, show name for workers whose daily_wage is at least 4. Use WHERE.",
    "SELECT name FROM employees WHERE daily_wage >= 4",
  ],
  AND: [
    "From employees, show name where daily_wage is at least 4 AND hire_cost is below 15.",
    "SELECT name FROM employees WHERE daily_wage >= 4 AND hire_cost < 15",
  ],
  OR: [
    "From employees, show name for workers of type Human OR Skeleton.",
    "SELECT name FROM employees WHERE type = 'Human' OR type = 'Skeleton'",
  ],
};

function hintsFor(id, skill) {
  const [, table, columns, filter] = tasks[id];
  switch (skill) {
    case "SELECT":
      return [
        "Check the number and order of output columns.",
        `List ${columns.split(", ").length} columns after SELECT, starting with ${columns.split(", ")[0]}.`,
        `Use SELECT ${columns}.`,
      ];
    case "FROM":
      return [
        "Which table contains the information you need?",
        "Find the table in Available tables and place its name after FROM.",
        `Use FROM ${table}.`,
      ];
    case "WHERE":
      return [
        [
          "",
          "",
          "Keep only available candidates.",
          "Check the order status.",
          "Match the chosen product, not the supplier.",
          "Restrict the inspection to the current order.",
          "Match the review to the shipped order.",
        ][id],
        `Filter the rows of ${table} using WHERE and the ${filter.split(" ")[0]} column.`,
        `Use WHERE ${filter}.`,
      ];
    case "AND":
      return [
        "Every problem must belong to the selected order.",
        "Use AND between the order condition and the whole group of possible problems.",
        "Use order_id = :order_id AND (required_quantity <> selected_quantity OR damaged_quantity > 0).",
      ];
    case "OR":
      return [
        "A position can be wrong even when only one problem is present.",
        "Use OR between a quantity mismatch and a damaged item. Group these checks together.",
        "Use (required_quantity <> selected_quantity OR damaged_quantity > 0).",
      ];
  }
}
module.exports = { matrix, tasks, lessons, practice, hintsFor };
