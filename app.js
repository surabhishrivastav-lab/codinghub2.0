(() => {
  "use strict";

  const STORAGE_KEY = "moneta.personal-finance.v1";
  const EXPENSE_CATEGORIES = ["Housing", "Food", "Transportation", "Utilities", "Health", "Entertainment", "Other"];
  const INCOME_CATEGORIES = ["Salary", "Freelance", "Investment", "Other"];
  const CATEGORY_COLORS = ["#6e5cdb", "#a28fe9", "#6dbda0", "#f0b857", "#e7868c", "#69a9d2", "#a5adba"];
  const INCOME_CHART_COLOR = "#16a34a";
  const EXPENSE_CHART_COLOR = "#ef4444";
  const EXPENSE_CHART_LIGHT = "#fca5a5";
  const SYMBOLS = {
    Housing: "⌂", Food: "◒", Transportation: "↗", Utilities: "ϟ",
    Health: "+", Entertainment: "♫", Other: "·",
    Salary: "↙", Freelance: "✳", Investment: "⌁"
  };
  const DEFAULT_STATE = {
    version: 1,
    transactions: [],
    budgets: {},
    savingsGoal: { targetAmountCents: 0, targetMonths: 12 },
    currency: "USD"
  };
  const ALLOWED_CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "INR"];
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const stateResult = loadState();
  let state = stateResult.state;
  let storageHealthy = stateResult.storageHealthy;
  let activeView = "overview";
  let selectedMonth = monthKey(new Date());
  let reportPeriod = "week";
  let spendingChart = null;
  let categoryChart = null;
  let reportFlowChart = null;
  let reportCategoryChart = null;
  let toastTimer;

  const money = (cents) => {
    const amount = (Number(cents) || 0) / 100;
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency", currency: state.currency, minimumFractionDigits: 2, maximumFractionDigits: 2
      }).format(amount);
    } catch (error) {
      return `${state.currency} ${amount.toFixed(2)}`;
    }
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === null) return { state: structuredCloneFallback(DEFAULT_STATE), storageHealthy: true };
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.transactions) ||
          !parsed.budgets || typeof parsed.budgets !== "object") {
        throw new Error("The saved finance data is not in a supported format.");
      }
      const validTransactions = parsed.transactions.every((item) =>
        item && typeof item.id === "string" && (item.type === "income" || item.type === "expense") &&
        Number.isSafeInteger(item.amountCents) && item.amountCents > 0 &&
        typeof item.date === "string" && typeof item.category === "string"
      );
      if (!validTransactions) throw new Error("One or more saved transactions are invalid.");
      const savedCurrency = ALLOWED_CURRENCIES.includes(parsed.currency) ? parsed.currency : "USD";
      const budgets = {};
      Object.entries(parsed.budgets).forEach(([month, amount]) => {
        if (/^\d{4}-\d{2}$/.test(month) && Number.isSafeInteger(amount) && amount > 0) budgets[month] = amount;
      });
      const goal = parsed.savingsGoal || {};
      return {
        state: {
          version: 1,
          transactions: parsed.transactions,
          budgets,
          savingsGoal: {
            targetAmountCents: Number.isSafeInteger(goal.targetAmountCents) && goal.targetAmountCents > 0 ? goal.targetAmountCents : 0,
            targetMonths: Number.isInteger(goal.targetMonths) && goal.targetMonths > 0 ? goal.targetMonths : 12
          },
          currency: savedCurrency
        },
        storageHealthy: true
      };
    } catch (error) {
      return { state: structuredCloneFallback(DEFAULT_STATE), storageHealthy: false, error };
    }
  }

  function structuredCloneFallback(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function saveState(nextState) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      storageHealthy = true;
      return true;
    } catch (error) {
      storageHealthy = false;
      showStorageNotice(error);
      return false;
    }
  }

  function commit(nextState, successMessage) {
    state = nextState;
    const saved = saveState(state);
    renderAll();
    showToast(saved ? successMessage : "This change is only in memory and could not be saved in this browser.", !saved);
  }

  function monthKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }

  function parseMonth(key) {
    const [year, month] = key.split("-").map(Number);
    return new Date(year, month - 1, 1);
  }

  function monthLabel(key) {
    return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(parseMonth(key));
  }

  function getTodayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function formatDate(isoDate, options = { month: "short", day: "numeric", year: "numeric" }) {
    const [year, month, day] = isoDate.split("-").map(Number);
    return new Intl.DateTimeFormat(undefined, options).format(new Date(year, month - 1, day));
  }

  function selectedMonthTransactions() {
    return state.transactions.filter((transaction) => transaction.date.slice(0, 7) === selectedMonth);
  }

  function sumCents(transactions, type) {
    return transactions.reduce((sum, transaction) =>
      transaction.type === type ? sum + transaction.amountCents : sum, 0);
  }

  function currencySymbol() {
    try {
      return new Intl.NumberFormat(undefined, { style: "currency", currency: state.currency })
        .formatToParts(0).find((part) => part.type === "currency").value;
    } catch (error) {
      return "$";
    }
  }

  function showToast(message, isError = false) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.toggle("error", isError);
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 3300);
  }

  function showStorageNotice(error) {
    const notice = $("#storage-notice");
    const reason = error && error.message ? ` (${error.message})` : "";
    notice.textContent = `Browser storage is unavailable or invalid. Your data is not being saved to this device${reason}`;
    notice.hidden = false;
  }

  function renderStorageStatus() {
    const notice = $("#storage-notice");
    if (storageHealthy) {
      notice.hidden = true;
      notice.textContent = "";
    } else if (notice.hidden) {
      showStorageNotice();
    }
  }

  function setView(view) {
    activeView = view;
    $$(".view").forEach((section) => {
      const isActive = section.id === `view-${view}`;
      section.hidden = !isActive;
      section.classList.toggle("active", isActive);
    });
    $$(".nav-link").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
    $("#page-title").textContent = view === "overview" ? "Overview"
      : view === "transactions" ? "Transactions"
        : view === "reports" ? "Reports" : "Savings plan";
    $("#month-picker").hidden = view === "transactions" || view === "reports";
    renderAll();
  }

  function renderAll() {
    $("#month-label").textContent = monthLabel(selectedMonth);
    $("#currency-select").value = state.currency;
    $("#today-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date());
    $("#transaction-currency-symbol").textContent = currencySymbol();
    $("#budget-currency-symbol").textContent = currencySymbol();
    $("#goal-currency-symbol").textContent = currencySymbol();
    renderStorageStatus();
    renderOverview();
    renderHistory();
    renderSavings();
    if (activeView === "reports") renderReports();
    else destroyReportCharts();
  }

  function renderOverview() {
    const transactions = selectedMonthTransactions();
    const income = sumCents(transactions, "income");
    const expenses = sumCents(transactions, "expense");
    $("#income-total").textContent = money(income);
    $("#expense-total").textContent = money(expenses);
    $("#balance-total").textContent = money(income - expenses);
    $("#balance-total").classList.toggle("negative-value", income < expenses);
    $("#income-caption").textContent = `${transactions.filter((item) => item.type === "income").length} ${transactions.filter((item) => item.type === "income").length === 1 ? "transaction" : "transactions"} this month`;
    $("#expense-caption").textContent = `${transactions.filter((item) => item.type === "expense").length} ${transactions.filter((item) => item.type === "expense").length === 1 ? "transaction" : "transactions"} this month`;
    renderTrend(transactions);
    renderCategories(transactions);
    renderBudget(expenses);
    renderRecent(transactions);
  }

  function renderTrend(transactions) {
    const expenses = transactions.filter((item) => item.type === "expense");
    const container = $("#trend-chart");
    if (spendingChart) {
      spendingChart.destroy();
      spendingChart = null;
    }
    if (expenses.length === 0) {
      container.innerHTML = '<div class="chart-empty">No expenses recorded for this month yet.</div>';
      return;
    }
    const daysInMonth = new Date(parseMonth(selectedMonth).getFullYear(), parseMonth(selectedMonth).getMonth() + 1, 0).getDate();
    const daily = Array(daysInMonth).fill(0);
    expenses.forEach((item) => {
      const day = Number(item.date.slice(8, 10));
      if (day > 0 && day <= daysInMonth) daily[day - 1] += item.amountCents;
    });
    if (!window.Chart) {
      container.innerHTML = '<div class="chart-empty">Chart.js could not be loaded. Keep chart.umd.min.js beside index.html.</div>';
      return;
    }
    container.innerHTML = `<canvas id="spending-chart-canvas" role="img" aria-label="Daily expenses for ${escapeHTML(monthLabel(selectedMonth))}"></canvas>`;
    const canvas = $("#spending-chart-canvas");
    const isCurrentMonth = selectedMonth === monthKey(new Date());
    spendingChart = new window.Chart(canvas, {
      type: "bar",
      data: {
        labels: daily.map((amount, index) => String(index + 1)),
        datasets: [{
          label: "Expenses",
          data: daily,
          backgroundColor: daily.map((amount, index) =>
            isCurrentMonth && index + 1 === new Date().getDate() ? EXPENSE_CHART_COLOR : EXPENSE_CHART_LIGHT
          ),
          borderRadius: 4,
          borderSkipped: false,
          maxBarThickness: 14
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 180 },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => formatDate(
                `${selectedMonth}-${String(Number(items[0].label)).padStart(2, "0")}`,
                { month: "short", day: "numeric" }
              ),
              label: (context) => `Expenses: ${money(context.raw)}`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { color: "#a6aeb9", maxTicksLimit: 5, maxRotation: 0 }
          },
          y: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: "#edf0f4" },
            ticks: { color: "#a6aeb9", maxTicksLimit: 3, callback: compactMoney }
          }
        }
      }
    });
  }

  function compactMoney(cents) {
    const amount = cents / 100;
    const formatter = new Intl.NumberFormat(undefined, { style: "currency", currency: state.currency, notation: "compact", maximumFractionDigits: 1 });
    return formatter.format(amount);
  }

  function renderCategories(transactions) {
    const expenses = transactions.filter((item) => item.type === "expense");
    const totals = new Map();
    expenses.forEach((item) => totals.set(item.category, (totals.get(item.category) || 0) + item.amountCents));
    const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]);
    const container = $("#category-chart");
    if (categoryChart) {
      categoryChart.destroy();
      categoryChart = null;
    }
    if (!sorted.length) {
      container.innerHTML = '<div class="category-empty">Your category breakdown will show up once you add expenses.</div>';
      return;
    }
    const total = sorted.reduce((sum, [, amount]) => sum + amount, 0);
    const chartEntries = sorted.length > 6
      ? [...sorted.slice(0, 5), ["Other categories", sorted.slice(5).reduce((sum, [, amount]) => sum + amount, 0)]]
      : sorted;
    const hasOtherCategories = sorted.length > 6;
    const colors = chartEntries.map((entry, index) =>
      hasOtherCategories && index === chartEntries.length - 1
        ? "#a5adba"
        : CATEGORY_COLORS[index % CATEGORY_COLORS.length]
    );
    const legend = chartEntries.map(([category, amount], index) =>
      `<div class="legend-item"><span class="legend-color" style="background:${colors[index]}"></span><span class="legend-name">${escapeHTML(category)}</span><span class="legend-value">${escapeHTML(compactMoney(amount))}</span></div>`
    ).join("");
    if (!window.Chart) {
      container.innerHTML = '<div class="category-empty">Chart.js could not be loaded. Keep chart.umd.min.js beside index.html.</div>';
      return;
    }
    container.innerHTML = `<div class="donut-wrap"><canvas class="donut" id="category-chart-canvas" role="img" aria-label="Expense categories totaling ${escapeHTML(money(total))}"></canvas><div class="donut-center"><strong>${escapeHTML(compactMoney(total))}</strong><span>spent</span></div></div><div class="category-legend">${legend}</div>`;
    categoryChart = new window.Chart($("#category-chart-canvas"), {
      type: "doughnut",
      data: {
        labels: chartEntries.map(([category]) => category),
        datasets: [{
          data: chartEntries.map(([, amount]) => amount),
          backgroundColor: colors,
          borderColor: "#ffffff",
          borderWidth: 2,
          hoverOffset: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "72%",
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (context) => `${context.label}: ${money(context.raw)}`
            }
          }
        }
      }
    });
  }

  function renderBudget(expenses) {
    $("#budget-month-label").textContent = monthLabel(selectedMonth);
    const budget = state.budgets[selectedMonth];
    const container = $("#budget-content");
    if (!budget) {
      container.innerHTML = `<div class="budget-unset"><p>No budget set for ${escapeHTML(monthLabel(selectedMonth))}. Add a limit to keep your spending in view.</p><button class="button button-quiet" type="button" id="set-budget-inline">Set budget</button></div>`;
      $("#set-budget-inline").addEventListener("click", openBudgetDialog);
      return;
    }
    const over = expenses > budget;
    const percentage = Math.min(100, expenses / budget * 100);
    const remaining = Math.abs(budget - expenses);
    container.innerHTML = `<div class="budget-content"><div class="budget-amount-row"><span class="budget-spent">${escapeHTML(money(expenses))}</span><span class="budget-of">of ${escapeHTML(money(budget))}</span></div><div class="budget-progress${over ? " over" : ""}" role="progressbar" aria-label="Monthly budget used" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round(percentage))}"><span style="width:${percentage}%"></span></div><div class="budget-foot"><span>${Math.round(percentage)}% used</span><strong class="${over ? "over-budget" : ""}">${over ? `${escapeHTML(money(remaining))} over budget` : `${escapeHTML(money(remaining))} remaining`}</strong></div></div>`;
  }

  function sortedByDate(transactions) {
    return [...transactions].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || "").localeCompare(a.createdAt || ""));
  }

  function renderRecent(transactions) {
    const recent = sortedByDate(transactions).slice(0, 4);
    const container = $("#recent-transactions");
    if (!recent.length) {
      container.innerHTML = '<div class="recent-empty">Nothing here yet. Add your first transaction to get started.</div>';
      return;
    }
    container.innerHTML = recent.map((item) => transactionRowHTML(item)).join("");
  }

  function transactionRowHTML(item) {
    const symbol = SYMBOLS[item.category] || "·";
    const title = item.description || item.category;
    const sign = item.type === "income" ? "+" : "−";
    return `<div class="transaction-row"><div class="transaction-main"><span class="transaction-symbol ${item.type}" aria-hidden="true">${escapeHTML(symbol)}</span><span class="transaction-text"><strong>${escapeHTML(title)}</strong><small>${escapeHTML(item.category)} · ${escapeHTML(formatDate(item.date, { month: "short", day: "numeric" }))}</small></span></div><span class="transaction-amount ${item.type}">${sign}${escapeHTML(money(item.amountCents))}</span></div>`;
  }

  function currentFilterResults() {
    const from = $("#filter-from").value;
    const to = $("#filter-to").value;
    const type = $("#filter-type").value;
    const category = $("#filter-category").value;
    const error = $("#filter-error");
    if (from && to && from > to) {
      error.textContent = "The start date must be on or before the end date.";
      return null;
    }
    error.textContent = "";
    return sortedByDate(state.transactions).filter((item) =>
      (!from || item.date >= from) && (!to || item.date <= to) &&
      (!type || item.type === type) && (!category || item.category === category)
    );
  }

  function renderHistory() {
    const categorySelect = $("#filter-category");
    const previousCategory = categorySelect.value;
    const categories = [...new Set(state.transactions.map((item) => item.category))].sort((a, b) => a.localeCompare(b));
    categorySelect.innerHTML = '<option value="">All categories</option>' +
      categories.map((category) => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`).join("");
    if (categories.includes(previousCategory)) categorySelect.value = previousCategory;
    const results = currentFilterResults();
    const body = $("#history-body");
    const empty = $("#history-empty");
    const table = $(".table-wrap");
    const filtered = Boolean($("#filter-from").value || $("#filter-to").value || $("#filter-type").value || $("#filter-category").value);
    if (results === null) {
      body.innerHTML = "";
      $("#history-count").textContent = "Fix the date range to view transactions";
      empty.hidden = true;
      table.hidden = false;
      return;
    }
    $("#history-count").textContent = `${results.length} ${results.length === 1 ? "transaction" : "transactions"}${filtered ? " found" : " total"}`;
    table.hidden = results.length === 0;
    empty.hidden = results.length !== 0;
    if (!results.length) {
      $("#history-empty-title").textContent = state.transactions.length ? "No matching transactions" : "No transactions yet";
      $("#history-empty-copy").textContent = state.transactions.length ? "Try changing the filters or clear them to see your full history." : "Add your first transaction to see it here.";
      $("#empty-add-transaction").hidden = state.transactions.length > 0;
    }
    body.innerHTML = results.map((item) => {
      const amountSign = item.type === "income" ? "+" : "−";
      return `<tr><td><span class="transaction-main"><span class="transaction-symbol ${item.type}" aria-hidden="true">${escapeHTML(SYMBOLS[item.category] || "·")}</span><span class="transaction-text"><strong>${escapeHTML(item.description || item.category)}</strong><small>${escapeHTML(item.type === "income" ? "Income" : "Expense")}</small></span></span></td><td><span class="table-category">${escapeHTML(item.category)}</span></td><td>${escapeHTML(formatDate(item.date))}</td><td class="table-amount ${item.type}">${amountSign}${escapeHTML(money(item.amountCents))}</td><td><div class="row-actions"><button class="row-action" type="button" data-edit="${escapeHTML(item.id)}" aria-label="Edit ${escapeHTML(item.description || item.category)}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m13.5 4.5 2 2M4 16l3.8-.8 8.7-8.7a1.4 1.4 0 0 0-2-2l-8.7 8.7L4 16Z"/></svg></button><button class="row-action delete" type="button" data-delete="${escapeHTML(item.id)}" aria-label="Delete ${escapeHTML(item.description || item.category)}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2m3 0-.7 10H5.7L5 6m3 3v4m4-4v4"/></svg></button></div></td></tr>`;
    }).join("");
  }

  function isoDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function dateFromISO(value) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function getReportRange() {
    if (reportPeriod === "week") {
      const selectedDate = $("#report-week-date").value || getTodayISO();
      const start = dateFromISO(selectedDate);
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      const end = new Date(start);
      end.setDate(end.getDate() + 6);
      return { start: isoDate(start), end: isoDate(end) };
    }

    const selected = $("#report-month-date").value || monthKey(new Date());
    const [year, month] = selected.split("-").map(Number);
    return {
      start: `${selected}-01`,
      end: isoDate(new Date(year, month, 0))
    };
  }

  function getReportTransactions(range = getReportRange()) {
    return sortedByDate(state.transactions).filter((item) => item.date >= range.start && item.date <= range.end);
  }

  function reportLabel(range) {
    return `${formatDate(range.start, { month: "short", day: "numeric", year: "numeric" })} – ${formatDate(range.end, { month: "short", day: "numeric", year: "numeric" })}`;
  }

  function destroyReportCharts() {
    if (reportFlowChart) {
      reportFlowChart.destroy();
      reportFlowChart = null;
    }
    if (reportCategoryChart) {
      reportCategoryChart.destroy();
      reportCategoryChart = null;
    }
  }

  function renderReports() {
    const range = getReportRange();
    const transactions = getReportTransactions(range);
    const income = sumCents(transactions, "income");
    const expenses = sumCents(transactions, "expense");
    const netSavings = income - expenses;
    $("#report-week-field").hidden = reportPeriod !== "week";
    $("#report-month-field").hidden = reportPeriod !== "month";
    $("#report-period-range").textContent = reportLabel(range);
    $("#report-flow-caption").textContent = reportPeriod === "week"
      ? "Daily cash flow, Monday to Sunday"
      : "Cash flow grouped by week";
    $("#report-income-total").textContent = money(income);
    $("#report-expense-total").textContent = money(expenses);
    $("#report-savings-total").textContent = money(netSavings);
    $("#report-savings-total").classList.toggle("income-value", netSavings >= 0);
    $("#report-savings-total").classList.toggle("expense-value", netSavings < 0);
    renderReportFlow(transactions, range);
    renderReportCategories(transactions);
  }

  function renderReportFlow(transactions, range) {
    if (reportFlowChart) {
      reportFlowChart.destroy();
      reportFlowChart = null;
    }
    const canvas = $("#report-flow-canvas");
    const empty = $("#report-flow-empty");
    if (!transactions.length) {
      canvas.hidden = true;
      empty.hidden = false;
      return;
    }

    const startDate = dateFromISO(range.start);
    const bucketCount = reportPeriod === "week"
      ? 7
      : Math.ceil(new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0).getDate() / 7);
    const buckets = Array.from({ length: bucketCount }, () => ({ income: 0, expenses: 0 }));
    transactions.forEach((item) => {
      const date = dateFromISO(item.date);
      const bucketIndex = reportPeriod === "week"
        ? Math.round((date - startDate) / 86400000)
        : Math.floor((date.getDate() - 1) / 7);
      if (buckets[bucketIndex]) {
        buckets[bucketIndex][item.type === "income" ? "income" : "expenses"] += item.amountCents;
      }
    });
    const labels = reportPeriod === "week"
      ? Array.from({ length: 7 }, (_, index) => {
        const date = new Date(startDate);
        date.setDate(date.getDate() + index);
        return new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date);
      })
      : buckets.map((bucket, index) => `${index * 7 + 1}-${Math.min(index * 7 + 7, Number(range.end.slice(-2)))}`);

    canvas.hidden = false;
    empty.hidden = true;
    reportFlowChart = new window.Chart(canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          { label: "Income", data: buckets.map((bucket) => bucket.income), backgroundColor: INCOME_CHART_COLOR, borderRadius: 4, maxBarThickness: 26 },
          { label: "Expenses", data: buckets.map((bucket) => bucket.expenses), backgroundColor: EXPENSE_CHART_COLOR, borderRadius: 4, maxBarThickness: 26 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 180 },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${money(context.raw)}` } }
        },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: "#7d8796", maxRotation: 0 } },
          y: { beginAtZero: true, border: { display: false }, grid: { color: "#e9edf2" }, ticks: { color: "#7d8796", maxTicksLimit: 4, callback: compactMoney } }
        }
      }
    });
  }

  function renderReportCategories(transactions) {
    if (reportCategoryChart) {
      reportCategoryChart.destroy();
      reportCategoryChart = null;
    }
    const canvas = $("#report-category-canvas");
    const empty = $("#report-category-empty");
    const center = $("#report-category-center");
    const body = $("#report-category-body");
    const totals = new Map();
    transactions.filter((item) => item.type === "expense").forEach((item) => {
      totals.set(item.category, (totals.get(item.category) || 0) + item.amountCents);
    });
    const categories = [...totals.entries()].sort((a, b) => b[1] - a[1]);
    const total = categories.reduce((sum, [, amount]) => sum + amount, 0);
    if (!categories.length) {
      canvas.hidden = true;
      center.hidden = true;
      empty.hidden = false;
      body.innerHTML = '<tr><td colspan="3" class="report-empty-cell">No category spending to show.</td></tr>';
      return;
    }

    const colors = categories.map((category, index) => CATEGORY_COLORS[index % CATEGORY_COLORS.length]);
    canvas.hidden = false;
    center.hidden = false;
    empty.hidden = true;
    $("#report-category-total").textContent = compactMoney(total);
    body.innerHTML = categories.map(([category, amount], index) => {
      const share = total ? (amount / total * 100).toFixed(1) : "0.0";
      return `<tr><td><span class="report-category-name"><span class="legend-color" style="background:${colors[index]}"></span>${escapeHTML(category)}</span></td><td>${share}%</td><td class="report-category-amount">${escapeHTML(money(amount))}</td></tr>`;
    }).join("");
    reportCategoryChart = new window.Chart(canvas, {
      type: "doughnut",
      data: {
        labels: categories.map(([category]) => category),
        datasets: [{
          data: categories.map(([, amount]) => amount),
          backgroundColor: colors,
          borderColor: "#ffffff",
          borderWidth: 2,
          hoverOffset: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "70%",
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (context) => `${context.label}: ${money(context.raw)}` } }
        }
      }
    });
  }

  function csvCell(value) {
    return `"${String(value).replace(/"/g, '""')}"`;
  }

  function downloadReport() {
    const range = getReportRange();
    const transactions = getReportTransactions(range);
    const income = sumCents(transactions, "income");
    const expenses = sumCents(transactions, "expense");
    const categoryTotals = new Map();
    transactions.filter((item) => item.type === "expense").forEach((item) => {
      categoryTotals.set(item.category, (categoryTotals.get(item.category) || 0) + item.amountCents);
    });
    const categoryTotal = [...categoryTotals.values()].reduce((sum, amount) => sum + amount, 0);
    const rows = [
      ["Moneta finance report"],
      ["Report type", reportPeriod === "week" ? "Weekly" : "Monthly"],
      ["Period start", range.start],
      ["Period end", range.end],
      ["Currency", state.currency],
      ["Total income", (income / 100).toFixed(2)],
      ["Total expenses", (expenses / 100).toFixed(2)],
      ["Net savings", ((income - expenses) / 100).toFixed(2)],
      [],
      ["Category-wise spending"],
      ["Category", "Expense total", "Share"],
      ...[...categoryTotals.entries()].sort((a, b) => b[1] - a[1]).map(([category, amount]) => [
        category, (amount / 100).toFixed(2), `${categoryTotal ? (amount / categoryTotal * 100).toFixed(1) : "0.0"}%`
      ]),
      [],
      ["Transaction date", "Type", "Category", "Description", "Amount"]
    ];
    sortedByDate(transactions).reverse().forEach((item) => {
      rows.push([
        item.date,
        item.type,
        item.category,
        item.description || "",
        `${item.type === "income" ? "" : "-"}${(item.amountCents / 100).toFixed(2)}`
      ]);
    });

    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    const suffix = reportPeriod === "week" ? range.start : range.start.slice(0, 7);
    link.href = url;
    link.download = `moneta-${reportPeriod}-report-${suffix}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderSavings() {
    const monthTransactions = selectedMonthTransactions();
    const income = sumCents(monthTransactions, "income");
    const expenses = sumCents(monthTransactions, "expense");
    const net = income - expenses;
    $("#savings-actual").textContent = money(net);
    $("#savings-month-copy").textContent = `Based on ${monthLabel(selectedMonth).toLowerCase()}'s income and expenses.`;
    const monthlyNet = new Map();
    state.transactions.forEach((item) => {
      const key = item.date.slice(0, 7);
      monthlyNet.set(key, (monthlyNet.get(key) || 0) + (item.type === "income" ? item.amountCents : -item.amountCents));
    });
    const monthlyValues = [...monthlyNet.values()];
    const average = monthlyValues.length ? Math.round(monthlyValues.reduce((sum, amount) => sum + amount, 0) / monthlyValues.length) : null;
    $("#savings-average").textContent = average === null ? "Not enough history yet" : money(average);
    $("#goal-amount").value = state.savingsGoal.targetAmountCents ? (state.savingsGoal.targetAmountCents / 100).toFixed(2) : "";
    $("#goal-months").value = state.savingsGoal.targetMonths || 12;
    const target = state.savingsGoal.targetAmountCents;
    const months = state.savingsGoal.targetMonths;
    if (!target || !months) {
      $("#required-monthly").textContent = "Set a goal to get started";
      $("#plan-comparison").textContent = "Your plan will appear here once you enter a savings goal.";
      $("#plan-progress").hidden = true;
      return;
    }
    const required = Math.ceil(target / months);
    $("#required-monthly").textContent = `${money(required)} / month`;
    if (average === null) {
      $("#plan-comparison").textContent = `Save this amount each month for ${months} months to reach ${money(target)}. Add transactions to compare with your actual savings.`;
      $("#plan-progress").hidden = true;
    } else {
      const difference = average - required;
      $("#plan-comparison").textContent = difference >= 0
        ? `Your recorded average is ${money(difference)} above the monthly target. Keep it up.`
        : `Your recorded average is ${money(Math.abs(difference))} below the monthly target. Adjust the plan to fit your budget.`;
      $("#plan-progress").hidden = false;
      $("#progress-value").style.width = `${Math.max(0, Math.min(100, average / required * 100))}%`;
      $("#plan-progress").setAttribute("aria-label", `Average monthly net savings is ${Math.max(0, Math.min(100, Math.round(average / required * 100)))} percent of monthly target`);
    }
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function populateCategories(type, selected = "") {
    const categories = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const select = $("#transaction-category");
    select.innerHTML = categories.map((category) => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`).join("");
    if (categories.includes(selected)) select.value = selected;
  }

  function openTransactionDialog(transaction = null) {
    const dialog = $("#transaction-dialog");
    $("#transaction-form").reset();
    $("#transaction-error").textContent = "";
    $("#transaction-id").value = transaction ? transaction.id : "";
    $("#transaction-dialog-title").textContent = transaction ? "Edit transaction" : "Add transaction";
    $("#save-transaction").textContent = transaction ? "Save changes" : "Save transaction";
    const type = transaction ? transaction.type : "expense";
    $(`input[name="type"][value="${type}"]`).checked = true;
    populateCategories(type, transaction ? transaction.category : "");
    $("#transaction-amount").value = transaction ? (transaction.amountCents / 100).toFixed(2) : "";
    $("#transaction-date").value = transaction ? transaction.date : getTodayISO();
    $("#transaction-description").value = transaction ? transaction.description || "" : "";
    dialog.showModal();
    window.setTimeout(() => $("#transaction-amount").focus(), 0);
  }

  function openBudgetDialog() {
    $("#budget-error").textContent = "";
    $("#budget-dialog-description").textContent = `Set an expense limit for ${monthLabel(selectedMonth)}.`;
    const existing = state.budgets[selectedMonth];
    $("#budget-amount").value = existing ? (existing / 100).toFixed(2) : "";
    $("#budget-dialog").showModal();
    window.setTimeout(() => $("#budget-amount").focus(), 0);
  }

  function parseAmountToCents(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0 || !/^\d+(\.\d{1,2})?$/.test(String(value).trim())) return null;
    const cents = Math.round(amount * 100);
    return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
  }

  function newId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function init() {
    if (!storageHealthy) showStorageNotice(stateResult.error);
    $("#currency-select").value = state.currency;
    $$(".nav-link").forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
    $$("[data-navigate]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.navigate)));
    $("#open-add-transaction").addEventListener("click", () => openTransactionDialog());
    $("#empty-add-transaction").addEventListener("click", () => openTransactionDialog());
    $("#save-data-now").addEventListener("click", () => {
      const saved = saveState(state);
      renderStorageStatus();
      showToast(
        saved ? "Your finance data is saved in this browser." : "Your finance data could not be saved in this browser.",
        !saved
      );
    });
    $("#previous-month").addEventListener("click", () => {
      const date = parseMonth(selectedMonth);
      date.setMonth(date.getMonth() - 1);
      selectedMonth = monthKey(date);
      renderAll();
    });
    $("#next-month").addEventListener("click", () => {
      const date = parseMonth(selectedMonth);
      date.setMonth(date.getMonth() + 1);
      selectedMonth = monthKey(date);
      renderAll();
    });
    $("#report-week-date").value = getTodayISO();
    $("#report-month-date").value = monthKey(new Date());
    $$("[data-report-period]").forEach((button) => button.addEventListener("click", () => {
      reportPeriod = button.dataset.reportPeriod;
      $$("[data-report-period]").forEach((periodButton) => {
        const selected = periodButton === button;
        periodButton.classList.toggle("active", selected);
        periodButton.setAttribute("aria-pressed", String(selected));
      });
      renderReports();
    }));
    $("#report-week-date").addEventListener("change", renderReports);
    $("#report-month-date").addEventListener("change", renderReports);
    $("#download-report").addEventListener("click", downloadReport);
    $("#edit-budget").addEventListener("click", openBudgetDialog);

    $$('input[name="type"]').forEach((radio) => radio.addEventListener("change", (event) => {
      const category = $("#transaction-category").value;
      populateCategories(event.target.value, category);
    }));

    $("#transaction-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const error = $("#transaction-error");
      error.textContent = "";
      const amountCents = parseAmountToCents($("#transaction-amount").value);
      if (!amountCents) {
        error.textContent = "Enter an amount greater than zero with no more than two decimal places.";
        return;
      }
      const id = $("#transaction-id").value;
      const existing = state.transactions.find((item) => item.id === id);
      const now = new Date().toISOString();
      const transaction = {
        id: existing ? existing.id : newId(),
        type: $('input[name="type"]:checked').value,
        amountCents,
        date: $("#transaction-date").value,
        category: $("#transaction-category").value,
        description: $("#transaction-description").value.trim(),
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now
      };
      if (!transaction.date || !transaction.category) {
        error.textContent = "Please enter a date and choose a category.";
        return;
      }
      const transactions = existing
        ? state.transactions.map((item) => item.id === id ? transaction : item)
        : [...state.transactions, transaction];
      $("#transaction-dialog").close();
      commit({ ...state, transactions }, existing ? "Transaction updated." : "Transaction saved.");
    });

    $("#budget-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const amountCents = parseAmountToCents($("#budget-amount").value);
      if (!amountCents) {
        $("#budget-error").textContent = "Enter a budget greater than zero with no more than two decimal places.";
        return;
      }
      $("#budget-dialog").close();
      commit({ ...state, budgets: { ...state.budgets, [selectedMonth]: amountCents } }, "Monthly budget saved.");
    });

    $("#filters-form").addEventListener("input", renderHistory);
    $("#filters-form").addEventListener("change", renderHistory);
    $("#clear-filters").addEventListener("click", () => {
      $("#filters-form").reset();
      renderHistory();
    });
    $("#history-body").addEventListener("click", (event) => {
      const editButton = event.target.closest("[data-edit]");
      const deleteButton = event.target.closest("[data-delete]");
      if (editButton) {
        const transaction = state.transactions.find((item) => item.id === editButton.dataset.edit);
        if (transaction) openTransactionDialog(transaction);
      }
      if (deleteButton) {
        const transaction = state.transactions.find((item) => item.id === deleteButton.dataset.delete);
        if (transaction && window.confirm(`Delete "${transaction.description || transaction.category}"? This cannot be undone.`)) {
          commit({ ...state, transactions: state.transactions.filter((item) => item.id !== transaction.id) }, "Transaction deleted.");
        }
      }
    });

    $("#savings-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const targetAmountCents = parseAmountToCents($("#goal-amount").value);
      const targetMonths = Number($("#goal-months").value);
      if (!targetAmountCents || !Number.isInteger(targetMonths) || targetMonths <= 0) {
        showToast("Enter a positive goal amount and a whole number of months.", true);
        return;
      }
      commit({ ...state, savingsGoal: { targetAmountCents, targetMonths } }, "Savings plan updated.");
    });

    $("#currency-select").addEventListener("change", (event) => {
      const currency = event.target.value;
      if (!ALLOWED_CURRENCIES.includes(currency)) return;
      commit({ ...state, currency }, "Display currency updated.");
    });

    $("#clear-data").addEventListener("click", () => {
      if (!window.confirm("Clear all transactions, budgets, and savings goals saved by Moneta in this browser? This cannot be undone.")) return;
      const cleared = structuredCloneFallback(DEFAULT_STATE);
      if (storageHealthy) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch (error) {
          storageHealthy = false;
          showStorageNotice(error);
        }
      }
      state = cleared;
      renderAll();
      showToast(storageHealthy ? "Your local finance data has been cleared." : "Data cleared for this session, but browser storage could not be updated.", !storageHealthy);
    });

    $$("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
    [$("#transaction-dialog"), $("#budget-dialog")].forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
    });
    renderAll();
  }

  init();
})();
