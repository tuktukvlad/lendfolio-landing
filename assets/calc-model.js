export const MARKET = Object.freeze({
  serviceFee: 0.05,
  incomeTax: 0.13,
  termDays: 24,
  problemRecovery: 0.8,
  okFreezeDays: 10,
  problemFreezeDays: 150
});

export const PROFILES = Object.freeze({
  cautious: Object.freeze({
    label: "Осторожный",
    categories: "Только проверенные заёмщики",
    dailyRate: 0.015,
    problemShare: 0.3,
    checkMin: 150,
    checkMax: 250,
    targetLoans: 80
  }),
  balanced: Object.freeze({
    label: "Сбалансированный",
    categories: "Смешанные категории риска",
    dailyRate: 0.018,
    problemShare: 0.38,
    checkMin: 100,
    checkMax: 200,
    targetLoans: 100
  }),
  stress: Object.freeze({
    label: "Без отбора (стресс-сценарий)",
    categories: "Выдачи без отбора заёмщиков",
    dailyRate: 0.02,
    problemShare: 0.55,
    checkMin: 100,
    checkMax: 200,
    targetLoans: 100
  })
});

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Yearly economics of a P2P portfolio under the RB market assumptions in MARKET.
 * `reinvest` is null when a cycle loses money: compounding a loss does not grow capital.
 */
export function calculatePortfolio({ principal, dailyRate, problemShare }) {
  const { serviceFee, incomeTax, termDays, problemRecovery, okFreezeDays, problemFreezeDays } = MARKET;

  const cycleGrossRate = dailyRate * termDays;
  const okPrincipal = principal * (1 - problemShare);
  const problemPrincipal = principal * problemShare;
  const grossInterest = okPrincipal * cycleGrossRate;
  const fee = serviceFee * (okPrincipal + grossInterest);
  const tax = grossInterest * incomeTax;
  const loss = problemPrincipal * (1 - problemRecovery);
  const netCycle = grossInterest - fee - tax - loss;
  const netCycleRate = netCycle / principal;

  const effectiveTermDays =
    (1 - problemShare) * (termDays + okFreezeDays) + problemShare * (termDays + problemFreezeDays);
  const turnovers = 365 / effectiveTermDays;

  const simple = { amount: netCycle * turnovers, rate: netCycleRate * turnovers };

  let reinvest = null;
  if (netCycleRate > 0) {
    const rate = Math.pow(1 + netCycleRate, turnovers) - 1;
    const amount = principal * rate;
    reinvest = { amount, rate, bonus: amount - simple.amount };
  }

  return {
    principal,
    dailyRate,
    problemShare,
    cycleGrossRate,
    singleLoanNetRate: cycleGrossRate - serviceFee * (1 + cycleGrossRate) - incomeTax * cycleGrossRate,
    problemPrincipal,
    netCycleRate,
    turnovers,
    feesAndTaxPerYear: (fee + tax) * turnovers,
    simple,
    reinvest
  };
}

/** Splits a budget into equal loans, keeping the check inside the profile range. */
export function planDiversification(budget, profile) {
  const check = clamp(budget / profile.targetLoans, profile.checkMin, profile.checkMax);
  const loans = Math.max(1, Math.floor(budget / check));
  return { loans, check: budget / loans };
}
