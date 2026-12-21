import { PROFILES, calculatePortfolio, planDiversification } from "./calc-model.js";
import { reachGoal } from "./site.js";

const MODES = Object.freeze({ budget: "budget", portfolio: "portfolio" });
const TALLY_URL = "https://tally.so/r/2jkYLM";
const MINUS = "\u2212";
const COPY_FEEDBACK_MS = 2000;

const CTA_COPY = Object.freeze({
  [MODES.budget]: {
    title: "Инвестируйте в займы по плану, а не на удачу",
    button: "Видеть реальные цифры в LendFolio"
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

const form = document.getElementById("calc-form");
const tabs = Array.from(document.querySelectorAll('[role="tab"][data-mode]'));
const modeOnly = Array.from(document.querySelectorAll("[data-mode-only]"));
const outputs = Object.fromEntries(
  Array.from(document.querySelectorAll("[data-out]"), (el) => [el.dataset.out, el])
);
const values = Object.fromEntries(
  Array.from(document.querySelectorAll("[data-value]"), (el) => [el.dataset.value, el])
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

function readInputs() {
  const fields = form.elements;
  return {
    budget: Number(fields.budget.value),
    profile: PROFILES[fields.profile.value],
    portfolio: Number(fields.portfolio.value),
    contracts: Number(fields.contracts.value),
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
        plan: planDiversification(inputs.budget, inputs.profile),
        result: calculatePortfolio({
          principal: inputs.budget,
          dailyRate: inputs.profile.dailyRate,
          problemShare: inputs.profile.problemShare
        })
      };
    case MODES.portfolio:
      return {
        mode,
        inputs,
        result: calculatePortfolio({
          principal: inputs.portfolio,
          dailyRate: inputs.dailyRate,
          problemShare: inputs.problemShare
        })
      };
    default:
      throw new Error("Unknown calculator mode: " + mode);
  }
}

function approxMoney(value) {
  return (value < 0 ? "" : "~") + money(value);
}

function scenarioLine({ amount, rate }) {
  return approxMoney(amount) + " BYN (" + percent(rate) + "%)";
}

function renderValues(inputs) {
  values.budget.textContent = money(inputs.budget) + " BYN";
  values.portfolio.textContent = money(inputs.portfolio) + " BYN";
  values.contracts.textContent = String(inputs.contracts);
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
  const budget = money(inputs.budget);

  setText("strategyTitle", "Стартовая стратегия под бюджет " + budget + " BYN");
  setText("split", "~" + plan.loans + " активных займов по " + money(plan.check) + " BYN");
  setText("categories", inputs.profile.categories + " · средний цикл 24 дня");
  setText(
    "economics",
    "ставка " + dailyRate(result.dailyRate) + "%/день, проблемные " + wholePercent(result.problemShare) +
      "%, комиссия 5% и налог 13% (~" + money(result.feesAndTaxPerYear) + " BYN/год)"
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

function renderPortfolio({ result, inputs }) {
  const problemShare = wholePercent(result.problemShare);

  setText(
    "portfolioMeta",
    "Средний договор ~" + money(inputs.portfolio / inputs.contracts) + " BYN: один невозврат — это " +
      percent(1 / inputs.contracts) + "% портфеля."
  );
  setText(
    "insightShowcase",
    "Один успешный займ под " + dailyRate(result.dailyRate) + "%/день на 24 дня даёт +" + percent(result.cycleGrossRate) +
      "% брутто и около " + signedPercent(result.singleLoanNetRate) + "% после комиссии и налога. На портфеле с " +
      problemShare + "% проблемных реальный итог цикла составляет " + signedPercent(result.netCycleRate) + "%."
  );
  setText(
    "insightFees",
    "Комиссия 5% берётся со всей суммы возврата (тело + проценты), а не только с дохода. Вместе с налогом 13% с брутто-процентов они забирают около " +
      money(result.feesAndTaxPerYear) + " BYN за год."
  );
  setText(
    "insightFrozen",
    "При " + problemShare + "% проблемных около " + money(result.problemPrincipal) +
      " BYN зависают в претензиях, судах и ОПИ и тормозят оборот. Чтобы один дефолт не ломал доходность, нужна система на 50–100 договоров с постоянным реинвестом."
  );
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
        "Стратегия P2P: бюджет " + money(inputs.budget) + " BYN, профиль «" + inputs.profile.label + "», ~" +
          plan.loans + " займов по " + money(plan.check) + " BYN.",
        yearLine,
        "Учтены проблемные " + wholePercent(result.problemShare) + "%, комиссия 5% со всего возврата и налог 13%.",
        "Посчитать свой вариант: " + shareUrl()
      ].join("\n");
    case MODES.portfolio:
      return [
        "Мой P2P-портфель: " + money(inputs.portfolio) + " BYN, ставка " + dailyRate(result.dailyRate) +
          "%/день, проблемных " + wholePercent(result.problemShare) + "%.",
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
