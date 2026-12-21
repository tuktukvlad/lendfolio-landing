export const MARKET = Object.freeze({
  serviceFee: 0.05,
  incomeTax: 0.13,
  maxInterestShare: 0.5,
  maxPenaltyShare: 0.5,
  penaltyShare: 0.45,
  okFreezeDays: 10,
  checkMin: 200,
  checkMax: 1500,
  maxActiveLoans: 100
});

export const PORTFOLIO_ASSUMPTIONS = Object.freeze({
  problemRecovery: 0.8,
  problemFreezeDays: 180
});

export const RISK = Object.freeze({ high: "high", moderate: "moderate", low: "low" });

export const PROFILES = Object.freeze({
  lottery: Object.freeze({
    label: "Без системы (лотерея)",
    isSystem: false,
    borrower: "без отбора",
    risk: RISK.high,
    riskLabel: "Высокий риск · 60% проблемных (лотерея)",
    dailyRate: 0.025,
    termDays: 20,
    problemShare: 0.6,
    problemRecovery: 0.65,
    problemFreezeDays: 330,
    avgCheck: 1000
  }),
  cautious: Object.freeze({
    label: "Осторожная стратегия",
    isSystem: true,
    borrower: "надёжный с историей",
    risk: RISK.low,
    riskLabel: "Низкий риск · 22% проблемных",
    dailyRate: 0.006,
    termDays: 35,
    problemShare: 0.22,
    problemRecovery: 0.85,
    problemFreezeDays: 180,
    avgCheck: 300
  }),
  balanced: Object.freeze({
    label: "Сбалансированная стратегия",
    isSystem: true,
    borrower: "средний рейтинг с проверкой",
    risk: RISK.moderate,
    riskLabel: "Умеренный риск · 35% проблемных",
    dailyRate: 0.012,
    termDays: 30,
    problemShare: 0.35,
    problemRecovery: 0.8,
    problemFreezeDays: 180,
    avgCheck: 600
  })
});

/**
 * Yearly economics of a P2P portfolio under RB rules: interest and penalty are each capped
 * at 50% of the loan body. `reinvest` is null when a cycle loses money.
 */
export function calculatePortfolio({ principal, dailyRate, termDays, problemShare, problemRecovery, problemFreezeDays }) {
  const { serviceFee, incomeTax, maxInterestShare, maxPenaltyShare, penaltyShare, okFreezeDays } = MARKET;

  const cycleGrossRate = Math.min(maxInterestShare, dailyRate * termDays);
  const overdueGrossRate = Math.min(maxInterestShare + maxPenaltyShare, cycleGrossRate + Math.min(maxPenaltyShare, penaltyShare));

  const okPrincipal = principal * (1 - problemShare);
  const recoveredPrincipal = principal * problemShare * problemRecovery;
  const lostPrincipal = principal * problemShare * (1 - problemRecovery);
  const okInterest = okPrincipal * cycleGrossRate;
  const overdueInterest = recoveredPrincipal * overdueGrossRate;
  const grossInterest = okInterest + overdueInterest;
  const fee = serviceFee * (okPrincipal + okInterest + recoveredPrincipal + overdueInterest);
  const tax = grossInterest * incomeTax;
  const netCycle = grossInterest - fee - tax - lostPrincipal;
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

  const singleLoanNetRate = cycleGrossRate - serviceFee * (1 + cycleGrossRate) - incomeTax * cycleGrossRate;

  return {
    principal,
    dailyRate,
    termDays,
    problemShare,
    cycleGrossRate,
    singleLoanNetRate,
    cleanAnnualRate: singleLoanNetRate * (365 / (termDays + okFreezeDays)),
    problemPrincipal: Math.round(principal * problemShare),
    netCycleRate,
    effectiveTermDays,
    turnovers,
    feePerYear: fee * turnovers,
    taxPerYear: tax * turnovers,
    simple,
    reinvest
  };
}

/** Splits a budget into at most 100 loans; above that only the average check grows. */
export function planDiversification(budget, avgCheck) {
  const loans = Math.min(MARKET.maxActiveLoans, Math.max(1, Math.round(budget / avgCheck)));
  return { loans, check: Math.round(budget / loans) };
}

/** Contract counts that keep the average check within the 200–1 500 BYN range. */
export function contractBounds(principal, sliderMax) {
  return {
    min: Math.max(1, Math.ceil(principal / MARKET.checkMax)),
    max: Math.max(1, Math.min(sliderMax, Math.floor(principal / MARKET.checkMin)))
  };
}
