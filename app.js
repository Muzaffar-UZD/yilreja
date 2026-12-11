import {
  addExpense,
  addPlan,
  buildMonthGrid,
  createState,
  getDuePlans,
  MONTH_NAMES,
  parseBackup,
  resolveAtmosphere,
  summarizeBudget,
  summarizeCategories,
  summarizeYear,
  togglePlanDone,
  WEEKDAY_NAMES,
} from "./planner.js";

const KEY = "yilreja.v1";
const SVG_NS = "http://w3.org";
const KIND_LABEL = { goal: "Maqsad", routine: "Kun tartibi", birthday: "Tug‘ilgan kun", event: "Tadbir" };
const REPEAT_LABEL = { once: "Bir marta", daily: "Har kuni", weekly: "Har hafta", yearly: "Har yili" };
const CAT_LABEL = {
  ijara: "Ijara",
  ovqat: "Ovqat",
  transport: "Transport",
  kommunal: "Kommunal",
  soglik: "Sog‘liq",
  boshqa: "Boshqa",
};

let state = load();
let quickDate = null;
const notified = new Set();

const el = {
  simDate: document.getElementById("sim-date"),
  yearLabel: document.getElementById("year-label"),
  atmosphereLabel: document.getElementById("atmosphere-label"),
  notifyBtn: document.getElementById("notify-btn"),
  exportBtn: document.getElementById("export-btn"),
  importInput: document.getElementById("import-input"),
  dueBanner: document.getElementById("due-banner"),
  planForm: document.getElementById("plan-form"),
  planTitle: document.getElementById("plan-title"),
  planKind: document.getElementById("plan-kind"),
  planRepeat: document.getElementById("plan-repeat"),
  planDate: document.getElementById("plan-date"),
  planTime: document.getElementById("plan-time"),
  dueList: document.getElementById("due-list"),
  planList: document.getElementById("plan-list"),
  incomeForm: document.getElementById("income-form"),
  monthlyIncome: document.getElementById("monthly-income"),
  expenseForm: document.getElementById("expense-form"),
  expTitle: document.getElementById("exp-title"),
  expAmount: document.getElementById("exp-amount"),
  expDate: document.getElementById("exp-date"),
  expCategory: document.getElementById("exp-category"),
  expRecurring: document.getElementById("exp-recurring"),
  expenseList: document.getElementById("expense-list"),
  categoryList: document.getElementById("category-list"),
  yearCalendar: document.getElementById("year-calendar"),
  monthGridTitle: document.getElementById("month-grid-title"),
  monthGrid: document.getElementById("month-grid"),
  budgetChart: document.getElementById("budget-chart"),
};

const today = todayStr();
el.simDate.value = today;
el.planDate.value = today;
el.expDate.value = today;
el.monthlyIncome.value = state.monthlyIncome || "";

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return [y, m, day].join("-");
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...createState(), ...JSON.parse(raw) } : createState();
  } catch {
    return createState();
  }
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

function money(n) {
  return new Intl.NumberFormat("uz-UZ").format(n) + " so‘m";
}

function applyTheme(dateStr) {
  const now = new Date();
  const [y, m, d] = dateStr.split("-").map(Number);
  const probe = new Date(y, m - 1, d, now.getHours(), now.getMinutes());
  const theme = resolveAtmosphere(probe);

  document.documentElement.style.setProperty("--bg-a", theme.bgA);
  document.documentElement.style.setProperty("--bg-b", theme.bgB);
  document.documentElement.style.setProperty("--accent", theme.accent);
  el.yearLabel.textContent = String(theme.year);
  el.atmosphereLabel.textContent =
    theme.name + " • " + theme.dayPart + " • Yilning " + theme.yearProgress + "% o‘tdi";
}

function sendReminders(due, dateStr) {
  const pending = due.filter((p) => !p.doneDates.includes(dateStr));
  el.dueBanner.hidden = pending.length === 0;
  if (pending.length) {
    const items = pending.map((p) => p.time + " " + p.title).join(" | ");
    el.dueBanner.textContent = "Eslatma (" + dateStr + "): " + items;
  }

  if (!("Notification" in window) || Notification.permission !== "granted") return;
  for (const p of pending) {
    const key = dateStr + ":" + p.id;
    if (notified.has(key)) continue;
    notified.add(key);
    new Notification("YilReja eslatma", { body: p.time + " — " + p.title });
  }
}

function render() {
  const dateStr = el.simDate.value || todayStr();
  applyTheme(dateStr);

  const due = getDuePlans(state, dateStr);
  sendReminders(due, dateStr);

  el.dueList.replaceChildren(...due.map((p) => planRow(p, dateStr, true)));
  el.planList.replaceChildren(...state.plans.map((p) => planRow(p, dateStr, false)));

  const budget = summarizeBudget(state, dateStr);
  document.getElementById("kpi-m-in").textContent = money(budget.monthlyIncome);
  document.getElementById("kpi-m-out").textContent = money(budget.monthlyExpense);
  document.getElementById("kpi-m-net").textContent = money(budget.monthlyNet);
  document.getElementById("kpi-y-in").textContent = money(budget.yearlyIncome);
  document.getElementById("kpi-y-out").textContent = money(budget.yearlyExpense);
  document.getElementById("kpi-y-net").textContent = money(budget.yearlyNet);

  const ym = dateStr.slice(0, 7);
  const visibleExp = state.expenses.filter((e) =>
    e.recurring ? e.date.slice(0, 7) <= ym : e.date.slice(0, 7) === ym,
  );
  el.expenseList.replaceChildren(...visibleExp.map(expenseRow));

  const cats = summarizeCategories(state, dateStr);
  el.categoryList.replaceChildren(
    ...cats.map((c) => {
      const li = document.createElement("li");
      li.className = "cat-item";

      const top = document.createElement("div");
      top.className = "cat-top";
      const name = document.createElement("span");
      name.textContent = CAT_LABEL[c.category] || c.category;
      const val = document.createElement("strong");
      val.textContent = money(c.amount) + " (" + c.percent + "%)";
      top.append(name, val);

      const track = document.createElement("div");
      track.className = "cat-track";
      const fill = document.createElement("div");
      fill.className = "cat-fill";
      fill.style.width = c.percent + "%";
      track.append(fill);

      li.append(top, track);
      return li;
    }),
  );

  renderYearOverview(dateStr);
}

function renderYearOverview(dateStr) {
  const year = Number(dateStr.slice(0, 4));
  const activeYm = dateStr.slice(0, 7);
  const months = summarizeYear(state, year);

  el.yearCalendar.replaceChildren(
    ...months.map((m) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "month-btn" +
        (m.ym === activeYm ? " active" : "") +
        (m.expense > m.income ? " over" : "");

      const name = document.createElement("strong");
      name.textContent = m.label;

      const plans = document.createElement("small");
      plans.textContent = m.birthdays
        ? m.events + " reja • " + m.birthdays + " tug‘. kun"
        : m.events + " reja";

      const exp = document.createElement("small");
      exp.className = "money";
      exp.textContent = money(m.expense);

      btn.append(name, plans, exp);
      btn.addEventListener("click", () => {
        el.simDate.value = m.ym + "-01";
        render();
      });
      return btn;
    }),
  );

  renderMonthGrid(dateStr);
  el.budgetChart.replaceChildren(buildBudgetSvg(months));
}

function renderMonthGrid(dateStr) {
  const year = Number(dateStr.slice(0, 4));
  const month = Number(dateStr.slice(5, 7));
  el.monthGridTitle.textContent = MONTH_NAMES[month - 1] + " " + year + " — kunma-kun";

  const headers = WEEKDAY_NAMES.map((name) => {
    const div = document.createElement("div");
    div.className = "day-head";
    div.textContent = name;
    return div;
  });

  const cells = buildMonthGrid(state, year, month).map((cell) => {
    if (!cell) {
      const empty = document.createElement("div");
      empty.className = "day-empty";
      empty.setAttribute("aria-hidden", "true");
      return empty;
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = [
      "day-cell",
      cell.dateStr === dateStr ? "selected" : "",
      cell.total ? "has-due" : "",
      cell.birthday ? "birthday" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const num = document.createElement("strong");
    num.textContent = String(cell.day);
    btn.append(num);

    if (cell.total) {
      const meta = document.createElement("small");
      meta.textContent = cell.birthday
        ? "Tug‘. kun (" + cell.total + ")"
        : cell.pending + "/" + cell.total;
      btn.append(meta);
    }

    btn.addEventListener("click", () => {
      el.simDate.value = cell.dateStr;
      el.planDate.value = cell.dateStr;
      render();
    });

    btn.addEventListener("dblclick", () => {
      quickDate = cell.dateStr;
      renderMonthGrid(cell.dateStr);
    });

    return btn;
  });

  el.monthGrid.replaceChildren(...headers, ...cells);

  if (quickDate && quickDate.startsWith(dateStr.slice(0, 7))) {
    const form = document.createElement("form");
    form.className = "quick-box";

    const input = document.createElement("input");
    input.type = "text";
    input.required = true;
    input.maxLength = 100;
    input.placeholder = quickDate + " uchun tezkor reja...";

    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.textContent = "Qo‘shish";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "ghost";
    cancelBtn.textContent = "Yopish";
    cancelBtn.addEventListener("click", () => {
      quickDate = null;
      renderMonthGrid(dateStr);
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      state = addPlan(state, { title: input.value, date: quickDate });
      quickDate = null;
      save();
      render();
    });

    form.append(input, saveBtn, cancelBtn);
    el.monthGrid.append(form);
input.focus();
}
}
function buildBudgetSvg(months) {
const svg = document.createElementNS(SVG_NS, "svg");
svg.setAttribute("viewBox", "0 0 640 210");
svg.setAttribute("class", "chart");
svg.setAttribute("role", "img");
svg.setAttribute("aria-label", "12 oylik daromad va xarajat grafigi");
const maxVal = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
const baseY = 172;
const maxH = 140;
const axis = document.createElementNS(SVG_NS, "line");
axis.setAttribute("x1", "16");
axis.setAttribute("x2", "624");
axis.setAttribute("y1", String(baseY));
axis.setAttribute("y2", String(baseY));
axis.setAttribute("stroke", "rgba(226,232,240,0.2)");
svg.append(axis);
months.forEach((m, i) => {
const x = 22 + i * 50;
const inH = Math.round((m.income / maxVal) * maxH);
const outH = Math.round((m.expense / maxVal) * maxH);
svg.append(
svgRect(x, baseY - inH, 16, inH, "#34d399"),
svgRect(x + 19, baseY - outH, 16, outH, m.expense > m.income ? "#fb7185" : "#38bdf8"),
);
const lbl = document.createElementNS(SVG_NS, "text");
lbl.setAttribute("x", String(x + 17));
lbl.setAttribute("y", "192");
lbl.setAttribute("text-anchor", "middle");
lbl.textContent = m.label;
svg.append(lbl);
});
return svg;
}
function svgRect(x, y, w, h, fill) {
const r = document.createElementNS(SVG_NS, "rect");
r.setAttribute("x", String(x));
r.setAttribute("y", String(y));
r.setAttribute("width", String(w));
r.setAttribute("height", String(Math.max(2, h)));
r.setAttribute("rx", "4");
r.setAttribute("fill", fill);
return r;
}
function planRow(plan, dateStr, allowDone) {
const li = document.createElement("li");
li.className = "item";
const info = document.createElement("div");
const done = plan.doneDates.includes(dateStr);
const title = document.createElement("strong");
title.textContent = done && allowDone ? "✓ " + plan.title : plan.title;
const meta = document.createElement("small");
meta.textContent =
(KIND_LABEL[plan.kind] || plan.kind) +
" • " +
(REPEAT_LABEL[plan.repeat] || plan.repeat) +
" • " +
plan.date +
" " +
plan.time;
info.append(title, meta);
const btn = document.createElement("button");
btn.type = "button";
btn.className = "ghost";
if (allowDone) {
btn.textContent = done ? "Qaytarish" : "Bajarildi";
btn.addEventListener("click", () => {
state = togglePlanDone(state, plan.id, dateStr);
save();
render();
});
} else {
btn.textContent = "O‘chirish";
btn.addEventListener("click", () => {
state = { ...state, plans: state.plans.filter((p) => p.id !== plan.id) };
save();
render();
});
}
li.append(info, btn);
return li;
}
function expenseRow(exp) {
const li = document.createElement("li");
li.className = "item";
const info = document.createElement("div");
const title = document.createElement("strong");
title.textContent = exp.title + " — " + money(exp.amount);
const meta = document.createElement("small");
const cat = CAT_LABEL[exp.category] || exp.category || "Boshqa";
meta.textContent = exp.recurring
? cat + " • " + exp.date + " dan har oy"
: cat + " • " + exp.date;
info.append(title, meta);
const btn = document.createElement("button");
btn.type = "button";
btn.className = "ghost";
btn.textContent = "O‘chirish";
btn.addEventListener("click", () => {
state = { ...state, expenses: state.expenses.filter((e) => e.id !== exp.id) };
save();
render();
});
li.append(info, btn);
return li;
}
el.simDate.addEventListener("change", render);
el.notifyBtn.addEventListener("click", async () => {
if (!("Notification" in window)) return;
await Notification.requestPermission();
render();
});
el.exportBtn.addEventListener("click", () => {
const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
const year = (el.simDate.value || todayStr()).slice(0, 4);
a.href = url;
a.download = "yilreja-" + year + ".json";
a.click();
URL.revokeObjectURL(url);
});
el.importInput.addEventListener("change", async (e) => {
const file = e.target.files && e.target.files[0];
if (!file) return;
try {
state = parseBackup(await file.text());
el.monthlyIncome.value = state.monthlyIncome || "";
save();
render();
} catch (err) {
el.dueBanner.hidden = false;
el.dueBanner.textContent = err.message;
} finally {
el.importInput.value = "";
}
});
el.planForm.addEventListener("submit", (e) => {
e.preventDefault();
state = addPlan(state, {
title: el.planTitle.value,
kind: el.planKind.value,
repeat: el.planRepeat.value,
date: el.planDate.value,
time: el.planTime.value || "09:00",
});
el.planTitle.value = "";
save();
render();
});
el.incomeForm.addEventListener("submit", (e) => {
e.preventDefault();
state = {
...state,
monthlyIncome: Math.max(0, Math.round(Number(el.monthlyIncome.value) || 0)),
};
save();
render();
});
el.expenseForm.addEventListener("submit", (e) => {
e.preventDefault();
state = addExpense(state, {
title: el.expTitle.value,
amount: el.expAmount.value,
date: el.expDate.value,
recurring: el.expRecurring.checked,
category: el.expCategory.value,
});
el.expTitle.value = "";
el.expAmount.value = "";
el.expRecurring.checked = false;
save();
render();
});
render();
setInterval(render, 60_000);
