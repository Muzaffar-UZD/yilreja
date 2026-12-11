import test from "node:test";
import assert from "node:assert/strict";
import {
  addExpense,
  addPlan,
  buildMonthGrid,
  createState,
  getDuePlans,
  parseBackup,
  resolveAtmosphere,
  summarizeBudget,
  summarizeCategories,
  summarizeYear,
  togglePlanDone,
} from "./planner.js";

test("tug‘ilgan kun har yili shu sanada eslatma beradi", () => {
  let state = createState();
  state = addPlan(state, { title: "Tug‘ilgan kun", kind: "birthday", repeat: "yearly", date: "2026-04-12" });
  state = addPlan(state, { title: "Yugurish", kind: "routine", repeat: "daily", date: "2026-01-01" });

  assert.equal(getDuePlans(state, "2027-04-12").length, 2);
  assert.equal(getDuePlans(state, "2027-04-13").length, 1);
});

test("oylik va yillik byudjetni to‘g‘ri jamlaydi", () => {
  let state = { ...createState(), monthlyIncome: 10_000_000 };
  state = addExpense(state, { title: "Ijara", amount: 3_000_000, date: "2026-03-01", recurring: true, category: "ijara" });
  state = addExpense(state, { title: "Noutbuk", amount: 5_000_000, date: "2026-03-10", recurring: false, category: "boshqa" });

  const sum = summarizeBudget(state, "2026-03-15");
  assert.equal(sum.monthlyExpense, 8_000_000);
  assert.equal(sum.monthlyNet, 2_000_000);
  assert.equal(sum.yearlyExpense, 35_000_000);
});

test("fasl va yil foizini hisoblaydi", () => {
  const spring = resolveAtmosphere(new Date(2026, 3, 15, 8, 0));
  assert.equal(spring.name, "Bahor");
  assert.equal(spring.dayPart, "Tong");
  assert.ok(spring.yearProgress > 25 && spring.yearProgress < 35);
});

test("12 oylik xulosa takrorlanuvchi va bir martalik xarajatni ajratadi", () => {
  let state = { ...createState(), monthlyIncome: 8_000_000 };
  state = addPlan(state, { title: "Tug‘ilgan kun", kind: "birthday", repeat: "yearly", date: "2026-07-09" });
  state = addExpense(state, { title: "Ijara", amount: 2_500_000, date: "2026-03-01", recurring: true, category: "ijara" });
  state = addExpense(state, { title: "Sayohat", amount: 6_000_000, date: "2026-07-15", recurring: false, category: "boshqa" });

  const year = summarizeYear(state, 2026);
  assert.equal(year.length, 12);
  assert.equal(year[1].expense, 0);
  assert.equal(year[2].expense, 2_500_000);
  assert.equal(year[6].expense, 8_500_000);
  assert.equal(year[6].birthdays, 1);
  assert.equal(year[6].net, -500_000);
});

test("oy panjarasi hafta boshini tekislaydi va bajarilgan rejalarni sanaydi", () => {
  let state = createState();
  state = addPlan(state, { title: "Hisobot", kind: "goal", repeat: "once", date: "2026-12-01" });
  state = addPlan(state, { title: "Tug‘ilgan kun", kind: "birthday", repeat: "yearly", date: "2026-12-01" });
  state = togglePlanDone(state, state.plans[1].id, "2026-12-01");

  const grid = buildMonthGrid(state, 2026, 12);
  assert.equal(grid[0], null);
  assert.equal(grid[1].dateStr, "2026-12-01");
  assert.equal(grid[1].total, 2);
  assert.equal(grid[1].pending, 1);
  assert.equal(grid[1].birthday, true);
});

test("toifalar ulushini va backup importni tekshiradi", () => {
  let state = createState();
  state = addExpense(state, { title: "Kvartira", amount: 3_000_000, date: "2026-12-01", recurring: true, category: "ijara" });
  state = addExpense(state, { title: "Bozor", amount: 1_000_000, date: "2026-12-05", category: "ovqat" });

  const cats = summarizeCategories(state, "2026-12-11");
  assert.deepEqual(
    cats.map((c) => [c.category, c.percent]),
    [
      ["ijara", 75],
      ["ovqat", 25],
    ],
  );

  const restored = parseBackup(JSON.stringify(state));
  assert.equal(restored.expenses.length, 2);
  assert.throws(() => parseBackup('{"plans":"bad"}'));
});
