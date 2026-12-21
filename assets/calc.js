import {
  MARKET,
  PORTFOLIO_ASSUMPTIONS,
  PROFILES,
  RISK,
  calculatePortfolio,
  contractBounds,
  planDiversification
} from "./calc-model.js";
import { reachGoal } from "./site.js";

const MODES = Object.freeze({ budget: "budget", portfolio: "portfolio" });
const TALLY_URL = "https://tally.so/r/2jkYLM";
const MINUS = "\u2212";
const COPY_FEEDBACK_MS = 2000;

const CTA_COPY = Object.freeze({
  [MODES.budget]: {
    title: "Инвестируйте в займы по плану, а не на удачу",
    button: "Запустить стратегию в LendFolio"
  },
  [MODES.portfolio]: {
    title: "Хватит гадать по средним цифрам: посмотрите реальную картину своего портфеля",
    button: "Увидеть реальные цифры своего портфеля"
  }
});

const moneyFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const percentFormat = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dailyRateFormat = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 2 });

function sign(value) {
  if (value > 0) return "+";
  if (value < 0) return MINUS;
  return "";
}

function money(value) {
  return (value < 0 ? MINUS : "") + moneyFormat.format(Math.round(Math.abs(value)));
}

function approxMoney(value) {
  return (value < 0 ? "" : "~") + money(value);
}

function signedMoney(value) {
  return sign(Math.round(value)) + moneyFormat.format(Math.round(Math.abs(value)));
}

function percent(share) {
  return (share < 0 ? MINUS : "") + percentFormat.format(Math.abs(share) * 100);
}

function signedPercent(share) {
  return sign(share) + percentFormat.format(Math.abs(share) * 100);
}

function dailyRate(rate) {
  return dailyRateFormat.format(rate * 100);
}

function wholePercent(share) {
  return String(Math.round(share * 100));
}

function riskBadgeClass(risk) {
  switch (risk) {
    case RISK.high:
      return "badge-red";
    case RISK.moderate:
      return "badge-amber";
    case RISK.low:
      return "badge-green";
    default:
      throw new Error("Unknown risk level: " + risk);
  }
}

const form = document.getElementById("calc-form");
const tabs = Array.from(document.querySelectorAll('[role="tab"][data-mode]'));
const modeOnly = Array.from(document.querySelectorAll("[data-mode-only]"));
const outputs = Object.fromEntries(
  Array.from(document.querySelectorAll("[data-out]"), (el) => [el.dataset.out, el])
);
const values = Object.fromEntries(
  Array.from(document.querySelectorAll("[data-value]"), (el) => [el.dataset.value, el])
);
const scales = Object.fromEntries(
  Array.from(document.querySelectorAll("[data-scale]"), (el) => [el.dataset.scale, el])
);
const compareRows = Object.fromEntries(
  Array.from(document.querySelectorAll("[data-scenario]"), (el) => [el.dataset.scenario, el])
);
const bars = Object.fromEntries(
  Array.from(document.querySelectorAll("[data-bar]"), (el) => [el.dataset.bar, el])
);
const ctaLink = document.querySelector("[data-cta]");
const copyButton = document.querySelector("[data-copy]");
const mobileSummary = document.querySelector("[data-mobile-summary]");

let mode = new URLSearchParams(location.search).get("mode") === MODES.portfolio ? MODES.portfolio : MODES.budget;
let hasInteracted = false;
let lastScenario = null;

function setText(key, text) {
  outputs[key].textContent = text;
}

/** Renders text parts; parts wrapped with strong() are emphasised in bold. */
function strong(text) {
  return { strong: text };
}

function setRich(key, parts) {
  outputs[key].replaceChildren(
    ...parts.map((part) => {
      if (typeof part === "string") {
        return part;
      }
      const el = document.createElement("strong");
      el.textContent = part.strong;
      return el;
    })
  );
}

function syncContractBounds() {
  const { portfolio, contracts } = form.elements;
  const bounds = contractBounds(Number(portfolio.value), Number(contracts.dataset.sliderMax));
  contracts.min = String(bounds.min);
  contracts.max = String(bounds.max);
  scales.contractsMin.textContent = String(bounds.min);
  scales.contractsMax.textContent = String(bounds.max);
}

function readInputs() {
  const fields = form.elements;
  return {
    budget: Number(fields.budget.value),
    profile: PROFILES[fields.profile.value],
    portfolio: Number(fields.portfolio.value),
    contracts: Number(fields.contracts.value),
    termDays: Number(fields.termDays.value),
    dailyRate: Number(fields.rate.value) / 100,
    problemShare: Number(fields.problemShare.value) / 100,
    reinvestOn: fields.reinvest.checked
  };
}

function buildScenario(inputs) {
  switch (mode) {
    case MODES.budget:
      return {
        mode,
        inputs,
        plan: planDiversification(inputs.budget, inputs.profile.avgCheck),
        result: calculatePortfolio({ principal: inputs.budget, ...inputs.profile })
      };
    case MODES.portfolio:
      return {
        mode,
        inputs,
        plan: { loans: inputs.contracts, check: Math.round(inputs.portfolio / inputs.contracts) },
        result: calculatePortfolio({
          principal: inputs.portfolio,
          dailyRate: inputs.dailyRate,
          termDays: inputs.termDays,
          problemShare: inputs.problemShare,
          ...PORTFOLIO_ASSUMPTIONS
        })
      };
    default:
      throw new Error("Unknown calculator mode: " + mode);
  }
}

function scenarioLine({ amount, rate }) {
  return approxMoney(amount) + " BYN (" + percent(rate) + "%)";
}

function singleDefault(loans) {
  return MINUS + percent(1 / loans) + "%";
}

function renderValues(inputs) {
  values.budget.textContent = money(inputs.budget) + " BYN";
  values.portfolio.textContent = money(inputs.portfolio) + " BYN";
  values.contracts.textContent = String(inputs.contracts);
  values.termDays.textContent = inputs.termDays + " дн.";
  values.rate.textContent = dailyRate(inputs.dailyRate) + "%";
  values.problemShare.textContent = wholePercent(inputs.problemShare) + "%";
}

function renderSummary({ result, inputs }) {
  const { simple, reinvest } = result;
  const showReinvest = inputs.reinvestOn && reinvest !== null;
  const selected = showReinvest ? reinvest : simple;

  setText("kpiLabel", "Чистый доход за 12 мес. · " + (showReinvest ? "с постоянным реинвестом" : "без реинвеста"));
  setText("kpiRate", signedPercent(selected.rate) + "%");
  outputs.kpiRate.classList.toggle("is-negative", selected.rate < 0);
  setText("kpiAmount", signedMoney(selected.amount) + (selected.amount < 0 ? " BYN за год" : " BYN на руки"));
  setText("mobileSummary", signedPercent(selected.rate) + "% · " + signedMoney(selected.amount) + " BYN");

  setText("simple", scenarioLine(simple));
  setText("reinvest", reinvest ? scenarioLine(reinvest) : "—");
  compareRows.simple.classList.toggle("is-active", !showReinvest);
  compareRows.reinvest.classList.toggle("is-active", showReinvest);

  const scale = Math.max(Math.abs(simple.rate), reinvest ? reinvest.rate : 0) || 1;
  bars.simple.style.width = (Math.abs(simple.rate) / scale) * 100 + "%";
  bars.simple.classList.toggle("is-negative", simple.rate < 0);
  bars.reinvest.style.width = reinvest ? (reinvest.rate / scale) * 100 + "%" : "0%";

  outputs.warning.hidden = reinvest !== null;
}

function renderBudget({ result, inputs, plan }) {
  const { profile } = inputs;
  const budget = money(inputs.budget);

  outputs.risk.className = "badge calc-risk " + riskBadgeClass(profile.risk);
  setText("risk", profile.riskLabel);
  setRich("turnover", [
    "Оборачиваемость капитала: ",
    strong(percentFormat.format(result.turnovers) + " оборота/год"),
    " · средний оборот ",
    strong(Math.round(result.effectiveTermDays) + " дн."),
    " с учётом заморозки проблемных в судах и ОПИ"
  ]);

  setText(
    "strategyTitle",
    profile.isSystem ? "Стартовая стратегия под бюджет " + budget + " BYN" : "Без системы на бюджете " + budget + " BYN — лотерея"
  );
  setText("split", "~" + plan.loans + " активных займов по ~" + money(plan.check) + " BYN");
  setText(
    "splitHint",
    "Потолок " + MARKET.maxActiveLoans + " договоров, 1 невозврат = " + singleDefault(plan.loans) + " портфеля"
  );
  setText(
    "issue",
    "средний срок " + result.termDays + " дн. · ставка " + dailyRate(result.dailyRate) + "%/день · заёмщик: " + profile.borrower
  );
  setText(
    "frozenTurnover",
    wholePercent(result.problemShare) + "% портфеля (~" + money(result.problemPrincipal) +
      " BYN) в просрочках/ОПИ · средний оборот " + Math.round(result.effectiveTermDays) + " дн."
  );

  const effect = "без реинвеста " + scenarioLine(result.simple);
  setText(
    "effect",
    result.reinvest
      ? effect + " → с постоянным реинвестом ~" + money(result.reinvest.amount) + " BYN (" +
          percent(result.reinvest.rate) + "%, " + signedMoney(result.reinvest.bonus) + " BYN сверху)"
      : effect
  );

  setText(
    "budgetInsight",
    "Почему 1–3 займа не работают: если разделить " + budget + " BYN всего на 2 договора, один невозврат сжигает половину бюджета. В системе на " +
      plan.loans + " договоров с постоянным реинвестом возвращающиеся платежи сразу снова работают, а единичный дефолт перекрывается доходом с остальных займов."
  );
}

function renderPortfolio({ result, plan }) {
  const fee = "~" + money(result.feePerYear) + " BYN";
  const tax = "~" + money(result.taxPerYear) + " BYN";
  const problemShare = wholePercent(result.problemShare) + "%";

  setText("feeYear", fee);
  setText("taxYear", tax);
  setRich("frozen", [strong("~" + money(result.problemPrincipal) + " BYN"), " (", strong(problemShare), " портфеля)"]);

  setRich("insightShowcase", [
    "Один успешный займ под ",
    strong(dailyRate(result.dailyRate) + "%/день"),
    " на ",
    strong(result.termDays + " дн."),
    " даёт ",
    strong("+" + percent(result.cycleGrossRate) + "%"),
    " брутто (",
    strong(signedPercent(result.singleLoanNetRate) + "%"),
    " на руки). На портфеле с ",
    strong(problemShare),
    " проблемных реальный итог цикла — ",
    strong(signedPercent(result.netCycleRate) + "%"),
    "."
  ]);
  setRich("insightFees", [
    "Комиссия ",
    strong("5%"),
    " берётся со всего возврата (тело + проценты), налог ",
    strong("13%"),
    " — со всех начисленных процентов и пени. За год это ",
    strong(fee),
    " комиссии и ",
    strong(tax),
    " налога (итого ",
    strong("~" + money(result.feePerYear + result.taxPerYear) + " BYN"),
    ")."
  ]);
  setRich("insightFrozen", [
    "Около ",
    strong(money(result.problemPrincipal) + " BYN"),
    " постоянно лежат в претензиях и ОПИ и тормозят оборот. При ",
    strong(String(plan.loans)),
    " договорах один невозврат бьёт на ",
    strong(singleDefault(plan.loans)),
    " портфеля."
  ]);
}

function renderMode() {
  tabs.forEach((tab) => {
    const isActive = tab.dataset.mode === mode;
    tab.setAttribute("aria-selected", String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
  });
  modeOnly.forEach((el) => {
    el.hidden = el.dataset.modeOnly !== mode;
  });

  const cta = CTA_COPY[mode];
  setText("ctaTitle", cta.title);
  ctaLink.textContent = cta.button;
  ctaLink.href = TALLY_URL + "?" + new URLSearchParams({ source: "calc", mode }).toString();
}

function render() {
  syncContractBounds();
  const inputs = readInputs();
  const scenario = buildScenario(inputs);

  renderValues(inputs);
  renderSummary(scenario);
  switch (scenario.mode) {
    case MODES.budget:
      renderBudget(scenario);
      break;
    case MODES.portfolio:
      renderPortfolio(scenario);
      break;
    default:
      throw new Error("Unknown calculator mode: " + scenario.mode);
  }

  lastScenario = scenario;
}

function shareUrl() {
  const url = new URL(location.origin + location.pathname);
  if (mode === MODES.portfolio) {
    url.searchParams.set("mode", MODES.portfolio);
  }
  url.searchParams.set("utm_source", "calc_share");
  url.searchParams.set("utm_medium", "copy");
  return url.toString();
}

function buildShareText({ mode: scenarioMode, result, inputs, plan }) {
  const reinvestLine = result.reinvest ? scenarioLine(result.reinvest) : "в минус, реинвест не помогает";
  const yearLine = "За 12 мес. чистыми: " + scenarioLine(result.simple) + " без реинвеста / " + reinvestLine + " с постоянным реинвестом.";

  switch (scenarioMode) {
    case MODES.budget:
      return [
        inputs.profile.label + " на бюджете " + money(inputs.budget) + " BYN: ~" + plan.loans + " займов по ~" +
          money(plan.check) + " BYN, " + result.termDays + " дн., " + dailyRate(result.dailyRate) + "%/день.",
        yearLine,
        "Учтены " + wholePercent(result.problemShare) + "% проблемных, комиссия 5%, налог 13% и потолки РБ по процентам и пене.",
        "Посчитать свой вариант: " + shareUrl()
      ].join("\n");
    case MODES.portfolio:
      return [
        "P2P-портфель " + money(inputs.portfolio) + " BYN: " + dailyRate(result.dailyRate) + "%/день, " + result.termDays +
          " дн., проблемных " + wholePercent(result.problemShare) + "%.",
        "Реальный итог цикла " + signedPercent(result.netCycleRate) + "% вместо +" + percent(result.cycleGrossRate) + "% по витрине.",
        yearLine,
        "Проверить свой портфель: " + shareUrl()
      ].join("\n");
    default:
      throw new Error("Unknown calculator mode: " + scenarioMode);
  }
}

async function writeClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const copied = document.execCommand("copy");
  area.remove();
  if (!copied) {
    throw new Error("Clipboard is not available");
  }
}

async function copyCalculation() {
  const label = copyButton.textContent;
  try {
    await writeClipboard(buildShareText(lastScenario));
    copyButton.textContent = "Скопировано ✓";
    reachGoal("calc_copy", { mode });
  } catch (error) {
    copyButton.textContent = "Не удалось скопировать";
  }
  setTimeout(() => {
    copyButton.textContent = label;
  }, COPY_FEEDBACK_MS);
}

function trackInteraction() {
  if (hasInteracted) {
    return;
  }
  hasInteracted = true;
  reachGoal("calc_interact", { mode });
}

function switchMode(nextMode) {
  if (nextMode === mode) {
    return;
  }
  mode = nextMode;
  trackInteraction();
  renderMode();
  render();
}

function onTabKeydown(event) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
    return;
  }
  const index = tabs.findIndex((tab) => tab.dataset.mode === mode);
  const next = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
  switchMode(next.dataset.mode);
  next.focus();
}

function watchMobileSummary() {
  if (!("IntersectionObserver" in window)) {
    return;
  }
  const observer = new IntersectionObserver(([entry]) => {
    mobileSummary.classList.toggle("is-hidden", entry.isIntersecting);
  });
  observer.observe(document.getElementById("calc-result"));
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => switchMode(tab.dataset.mode));
  tab.addEventListener("keydown", onTabKeydown);
});

form.addEventListener("input", () => {
  trackInteraction();
  render();
});
form.addEventListener("submit", (event) => event.preventDefault());

ctaLink.addEventListener("click", () => reachGoal("calc_cta_click", { mode }));
copyButton.addEventListener("click", copyCalculation);

renderMode();
render();
watchMobileSummary();
