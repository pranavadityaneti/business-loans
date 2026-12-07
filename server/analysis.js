export function consolidate(finance) {
  const months = new Map();
  for (const account of finance.accounts || [])
    for (const m of account.months) {
      const row = months.get(m.month) || {
        month: m.month,
        credits: 0,
        debits: 0,
        balance: 0,
        internalCredits: 0,
        internalDebits: 0,
      };
      for (const key of [
        "credits",
        "debits",
        "balance",
        "internalCredits",
        "internalDebits",
      ])
        row[key] += m[key] || 0;
      months.set(m.month, row);
    }
  const ordered = [...months.values()];
  if (ordered.every((m) => /^\d{4}-\d{2}$/.test(m.month)))
    ordered.sort((a, b) => a.month.localeCompare(b.month));
  const trend = ordered.map((m, i) => ({
    ...m,
    externalCredits: m.credits - m.internalCredits,
    externalDebits: m.debits - m.internalDebits,
    gstSales: finance.gstByMonth?.[m.month] ?? finance.gstMonthly?.[i] ?? null,
  }));
  return {
    ...finance,
    trend,
    summary: {
      totalCredits: trend.reduce((s, m) => s + m.externalCredits, 0),
      totalDebits: trend.reduce((s, m) => s + m.externalDebits, 0),
      internalTransfers: trend.reduce((s, m) => s + m.internalCredits, 0),
      averageMonthlyBalance: trend.length
        ? trend.reduce((s, m) => s + m.balance, 0) / trend.length
        : null,
      accountCount: finance.accounts?.length || 0,
    },
  };
}
