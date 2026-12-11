export const MONTH_NAMES = [
  "Yan", "Fev", "Mar", "Apr", "May", "Iyn",
  "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek",
];

export const WEEKDAY_NAMES = ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];

export const EXPENSE_CATEGORIES = [
  "ijara",
  "ovqat",
  "transport",
  "kommunal",
  "soglik",
  "boshqa",
];

export function createState() {
  return {
    monthlyIncome: 0,
    plans: [],
    expenses: [],
  };
}

export function addPlan(state, { title, kind = "goal", repeat = "once", date, time = "09:00" }) {
  const clean = String(title ?? "").trim();
  if (!clean) throw new Error("Reja nomi bo‘sh bo‘lmasligi kerak.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date ?? ""))) throw new Error("Sana YYYY-MM-DD bo‘lsin.");

  const item = {
    id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: clean,
    kind,
    repeat,
    date,
    time,
    doneDates: [],
  };
  return { ...state, plans: [item, ...state.plans] };
}

export function isPlanDueOn(plan, dateStr) {
  if (dateStr < plan.date) return false;
  if (plan.repeat === "once") return plan.date === dateStr;
  if (plan.repeat === "daily") return true;

  const start = new Date(`${plan.date}T00:00:00Z`);
  const cur = new Date(`${dateStr}T00:00:00Z`);
  if (plan.repeat === "weekly") return start.getUTCDay() === cur.getUTCDay();
  if (plan.repeat === "yearly") return plan.date.slice(5) === dateStr.slice(5);
  return false;
}

export function getDuePlans(state, dateStr) {
  return state.plans
    .filter((p) => isPlanDueOn(p, dateStr))
    .sort((a, b) => a.time.localeCompare(b.time));
}

export function togglePlanDone(state, id, dateStr) {
  return {
    ...state,
    plans: state.plans.map((p) => {
      if (p.id !== id) return p;
      const has = p.doneDates.includes(dateStr);
      const doneDates = has ? p.doneDates.filter((d) => d !== dateStr) : [...p.doneDates, dateStr];
      return { ...p, doneDates };
    }),
  };
}

export function addExpense(state, { title, amount, date, recurring = false, category = "boshqa" }) {
  const clean = String(title ?? "").trim();
  const num = Number(amount);
  if (!clean) throw new Error("Xarajat nomi bo‘sh bo‘lmasligi kerak.");
  if (!Number.isFinite(num) || num <= 0) throw new Error("Summa musbat bo‘lsin.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date ?? ""))) throw new Error("Sana noto‘g‘ri.");

  const safeCategory = EXPENSE_CATEGORIES.includes(category) ? category : "boshqa";
  const item = {
    id: `e_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: clean,
    amount: Math.round(num),
    date,
    recurring: Boolean(recurring),
    category: safeCategory,
  };
  return { ...state, expenses: [item, ...state.expenses] };
}

export function summarizeBudget(state, dateStr) {
  const year = dateStr.slice(0, 4);
  const ym = dateStr.slice(0, 7);
  const monthlyIncome = Number(state.monthlyIncome) || 0;

  let monthlyExpense = 0;
  let yearlyExpense = 0;

  for (const exp of state.expenses) {
    if (exp.recurring) {
      if (exp.date.slice(0, 7) <= ym) monthlyExpense += exp.amount;
      if (exp.date.slice(0, 4) <= year) {
        const startMonth = exp.date.slice(0, 4) === year ? Number(exp.date.slice(5, 7)) : 1;
        yearlyExpense += exp.amount * (13 - startMonth);
      }
    } else {
      if (exp.date.slice(0, 7) === ym) monthlyExpense += exp.amount;
      if (exp.date.slice(0, 4) === year) yearlyExpense += exp.amount;
    }
  }

  const yearlyIncome = monthlyIncome * 12;
  return {
    monthlyIncome,
    monthlyExpense,
    monthlyNet: monthlyIncome - monthlyExpense,
    yearlyIncome,
    yearlyExpense,
    yearlyNet: yearlyIncome - yearlyExpense,
  };
}

export function summarizeCategories(state, dateStr) {
  const ym = dateStr.slice(0, 7);
  const totals = new Map();

  for (const exp of state.expenses) {
    const active = exp.recurring ? exp.date.slice(0, 7) <= ym : exp.date.slice(0, 7) === ym;
    if (!active) continue;
    const cat = EXPENSE_CATEGORIES.includes(exp.category) ? exp.category : "boshqa";
    totals.set(cat, (totals.get(cat) || 0) + exp.amount);
  }

  const sum = [...totals.values()].reduce((a, b) => a + b, 0);
  return [...totals.entries()]
    .map(([category, amount]) => ({
      category,
      amount,
      percent: sum ? Math.round((amount / sum) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function summarizeYear(state, year) {
  const y = Number(year);
  const monthlyIncome = Number(state.monthlyIncome) || 0;

  return Array.from({ length: 12 }, (_, idx) => {
    const month = idx + 1;
    const ym = `${y}-${String(month).padStart(2, "0")}`;
    const days = new Date(Date.UTC(y, month, 0)).getUTCDate();

    let events = 0;
    let birthdays = 0;
    for (const plan of state.plans) {
      if (plan.repeat === "daily") {
        if (`${ym}-${String(days).padStart(2, "0")}` >= plan.date) events += 1;
        continue;
      }
      let hit = false;
      for (let d = 1; d <= days; d += 1) {
        const dateStr = `${ym}-${String(d).padStart(2, "0")}`;
        if (isPlanDueOn(plan, dateStr)) {
          hit = true;
          break;
        }
      }
      if (hit) {
        events += 1;
        if (plan.kind === "birthday") birthdays += 1;
      }
    }

    let expense = 0;
    for (const exp of state.expenses) {
      if (exp.recurring) {
        if (exp.date.slice(0, 7) <= ym) expense += exp.amount;
      } else if (exp.date.slice(0, 7) === ym) {
        expense += exp.amount;
      }
    }

    return {
      month,
      ym,
      label: MONTH_NAMES[idx],
      events,
      birthdays,
      income: monthlyIncome,
      expense,
      net: monthlyIncome - expense,
    };
  });
}

export function buildMonthGrid(state, year, month) {
  const y = Number(year);
  const m = Number(month);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const firstDay = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const leadingEmpty = (firstDay + 6) % 7;

  const cells = Array.from({ length: leadingEmpty }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateStr = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const due = getDuePlans(state, dateStr);
    const pending = due.filter((p) => !p.doneDates.includes(dateStr)).length;
    const birthday = due.some((p) => p.kind === "birthday");
    cells.push({
      day,
      dateStr,
      total: due.length,
      pending,
      birthday,
    });
  }

  return cells;
}

export function parseBackup(rawJson) {
  const parsed = JSON.parse(rawJson);
  if (!parsed || !Array.isArray(parsed.plans) || !Array.isArray(parsed.expenses)) {
    throw new Error("Backup faylida plans va expenses ro‘yxati bo‘lishi kerak.");
  }

  const plans = parsed.plans.map((p) => {
    if (!p || typeof p.title !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(String(p.date ?? ""))) {
      throw new Error("Reja yozuvi buzilgan.");
    }
    return {
      id: typeof p.id === "string" ? p.id : `p_${Math.random().toString(36).slice(2, 8)}`,
      title: p.title.trim(),
      kind: p.kind || "goal",
      repeat: p.repeat || "once",
      date: p.date,
      time: typeof p.time === "string" ? p.time : "09:00",
      doneDates: Array.isArray(p.doneDates) ? p.doneDates : [],
    };
  });

  const expenses = parsed.expenses.map((e) => {
    if (!e || typeof e.title !== "string" || !Number.isFinite(Number(e.amount)) || Number(e.amount) <= 0) {
      throw new Error("Xarajat yozuvi buzilgan.");
    }
    return {
      id: typeof e.id === "string" ? e.id : `e_${Math.random().toString(36).slice(2, 8)}`,
      title: e.title.trim(),
      amount: Math.round(Number(e.amount)),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(e.date ?? "")) ? e.date : "2026-01-01",
      recurring: Boolean(e.recurring),
      category: EXPENSE_CATEGORIES.includes(e.category) ? e.category : "boshqa",
    };
  });

  return {
    monthlyIncome: Math.max(0, Math.round(Number(parsed.monthlyIncome) || 0)),
    plans,
    expenses,
  };
}

export function resolveAtmosphere(date) {
  const hour = date.getHours();
  const month = date.getMonth() + 1;
  const year = date.getFullYear();

  const seasons = {
    winter: { name: "Qish", bgA: "#0f172a", bgB: "#1e3a5f" },
    spring: { name: "Bahor", bgA: "#0d2824", bgB: "#1b4d3e" },
    summer: { name: "Yoz", bgA: "#2b1d0e", bgB: "#5c3415" },
    autumn: { name: "Kuz", bgA: "#2a1618", bgB: "#5a2824" },
  };

  const seasonKey =
    month === 12 || month <= 2 ? "winter" : month <= 5 ? "spring" : month <= 8 ? "summer" : "autumn";

  let dayPart = "Tun";
  let accent = "#38bdf8";
  if (hour >= 5 && hour < 11) {
    dayPart = "Tong";
    accent = "#fbbf24";
  } else if (hour >= 11 && hour < 17) {
    dayPart = "Kunduz";
    accent = "#34d399";
  } else if (hour >= 17 && hour < 21) {
    dayPart = "Kech";
    accent = "#fb923c";
  }

  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const cur = Date.UTC(year, month - 1, date.getDate());
  const yearProgress = Math.min(100, Math.max(0, Math.round(((cur - start) / (end - start)) * 100)));

  return {
    ...seasons[seasonKey],
    dayPart,
    accent,
    year,
    yearProgress,
  };
}
