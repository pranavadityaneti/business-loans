import { readFileSync } from "node:fs";
const source = JSON.parse(
  readFileSync(
    new URL(
      "../reference/policies/lender-policy-reference-2026-11-24.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
export const policyVersion = `draft-${source.received_on}-${source.source.sha256.slice(0, 10)}`;
export const productLabels = {
  gst_surrogate: "GST Surrogate",
  banking: "Banking",
  income: "Income",
};
const issueMap = {
  "GST Surrogate:31": ["Tenure minimum 48 months exceeds maximum 36 months."],
  "GST Surrogate:34": [
    "BTO contains 805; intended percentage needs confirmation.",
  ],
  "Banking:33": ["Enquiries and overdue proof appear joined in one cell."],
  "GST Surrogate:27": [
    "Loan maximum says “30 LCAS”; amount unit needs confirmation.",
  ],
};
export const policies = source.records.map((r) => {
  const issues = [...(issueMap[`${r.source_sheet}:${r.source_row}`] || [])];
  if (r.lender_label === "ICICI BANK")
    issues.push("Enquiries says “LESS THAN 0”; threshold needs confirmation.");
  if (r.lender_label === "INDUSIND BANK")
    issues.push("FOIR displays 200%; calculation needs confirmation.");
  if (r.lender_label.includes("CREDIT SAI"))
    issues.push("ABB “1 LAC / 4” needs a calculation definition.");
  for (const key of [
    "delinquency_instances_0_3m",
    "delinquency_instances_3_6m",
    "delinquency_instances_6_12m",
  ])
    if (r.cells[key].raw == null)
      issues.push(
        `${r.cells[key].cell}: delinquency-window policy is missing.`,
      );
  return {
    id: r.reference_id,
    lender: r.lender_label,
    product: productLabels[r.product_type],
    productType: r.product_type,
    version: policyVersion,
    sheet: r.source_sheet,
    row: r.source_row,
    raw: r.cells,
    quantities: r.normalized_quantities,
    amountScope: r.platform_amount_scope,
    issues,
    status: "Draft · manual review",
    effectiveDate: null,
  };
});
export function evaluate(application) {
  return policies
    .filter((p) => application.products.includes(p.product))
    .map((p) => {
      const checks = [];
      const add = (label, outcome, detail, cell) =>
        checks.push({
          label,
          outcome,
          detail,
          source: `${p.sheet}!${cell}${p.row}`,
        });
      const q = p.quantities,
        min = q.loan_min_inr.value,
        max = q.loan_max_inr.value;
      if (min > 2000000)
        add(
          "Product amount scope",
          "OUT_OF_SCOPE",
          "Listed minimum ₹30 lakh exceeds the ₹20 lakh platform cap.",
          "L",
        );
      else if (min == null || max == null)
        add(
          "Requested amount",
          "MANUAL_REVIEW",
          "Amount range needs clarification.",
          "L",
        );
      else
        add(
          "Requested amount",
          application.amount >= min &&
            application.amount <= Math.min(max, 2000000)
            ? "MATCH"
            : "MISMATCH",
          `Requested ₹${application.amount.toLocaleString("en-IN")}; draft range ₹${min.toLocaleString("en-IN")}–₹${Math.min(max, 2000000).toLocaleString("en-IN")}.`,
          "L",
        );
      add(
        "Business vintage",
        q.business_vintage_months.value == null
          ? "MANUAL_REVIEW"
          : application.vintageMonths == null
            ? "MISSING_DATA"
            : application.vintageMonths >= q.business_vintage_months.value
              ? "MATCH"
              : "MISMATCH",
        `Listed vintage ${q.business_vintage_months.value} months; applicant ${application.vintageMonths ?? "unknown"}. Declared business vintage needs supporting evidence.`,
        "C",
      );
      add(
        "Personal credit score",
        "MANUAL_REVIEW",
        `Listed value: ${p.raw.credit_score_under_co_applicant_header.raw}. Applicable people and bureau model are unconfirmed.`,
        "T",
      );
      const gst = application.facts?.gstMonths;
      if (q.gst_return_history_months.value != null)
        add(
          "GST return history",
          gst?.status !== "verified"
            ? "MISSING_DATA"
            : gst.value >= q.gst_return_history_months.value
              ? "MATCH"
              : "MISMATCH",
          `Listed history ${q.gst_return_history_months.value} months; verified supplied history ${gst?.status === "verified" ? gst.value : "not available"}. Filing continuity and period alignment require review.`,
          "K",
        );
      else
        add(
          "GST return history",
          "MANUAL_REVIEW",
          `Source says “${p.raw.gst_returns.raw}”; confirm product applicability.`,
          "K",
        );
      const turnover = application.facts?.annualTurnover;
      add(
        "Turnover basis",
        "MANUAL_REVIEW",
        `Source range: ${p.raw.turnover_min.raw} to ${p.raw.turnover_max.raw}. ${turnover?.status === "verified" ? `Verified ${turnover.source === "synthetic" ? "sample " : ""}input: ₹${turnover.value.toLocaleString("en-IN")}.` : "Verified annual turnover is missing."} Confirm the accepted turnover source and period before applying the range.`,
        "D",
      );
      for (const [key, label] of [
        ["pat_min", "Profit after tax"],
        ["profitable_history", "Profit history"],
        ["dscr", "Debt service coverage"],
        ["debt_equity_ratio", "Debt / equity"],
        ["foir", "Obligation / income ratio"],
        ["bto", "Banking turnover"],
        ["abb", "Average bank balance"],
      ]) {
        const cell = p.raw[key];
        const value =
          typeof cell.raw === "number" && cell.number_format.includes("%")
            ? `${Number((cell.raw * 100).toFixed(4))}%`
            : cell.raw;
        checks.push({
          label,
          outcome: "MANUAL_REVIEW",
          detail: `Listed criterion: ${value ?? "not supplied"}. Confirm the formula, period, eligible inputs and comparison before applying this criterion.`,
          source: `${p.sheet}!${cell.cell}`,
        });
      }
      if (p.productType === "banking")
        checks.push({
          label: "Eligible banking subset",
          outcome: "MANUAL_REVIEW",
          detail: `Clubbing: ${p.raw.bank_clubbing_count.raw ?? "not supplied"}; cooperative banks: ${p.raw.cooperative_banks.raw ?? "not supplied"}; credits: ${p.raw.credits.raw ?? "not supplied"}; ABB dates: ${p.raw.abb_dates.raw ?? "not supplied"}. Bank/account counting and periods need confirmation; no automatic account exclusion is applied.`,
          source: `${p.sheet}!AI${p.row}:AN${p.row}`,
        });
      if (p.productType === "gst_surrogate")
        checks.push({
          label: "Sector margin",
          outcome: "MANUAL_REVIEW",
          detail:
            "Sector margins are preserved in the policy library. The accepted turnover basis, margin formula and affordability calculation are not yet defined.",
          source: `${p.sheet}!AI${p.row}:AL${p.row}`,
        });
      for (const [key, label] of [
        ["delinquency_instances_0_3m", "Repayment events · 0–3 months"],
        ["delinquency_instances_3_6m", "Repayment events · 3–6 months"],
        ["delinquency_instances_6_12m", "Repayment events · 6–12 months"],
      ]) {
        const c = p.raw[key];
        checks.push({
          label,
          outcome: "MANUAL_REVIEW",
          detail: `Source: ${c.raw ?? "not supplied"}. Counts are instances; event aggregation and comparison definitions remain pending.`,
          source: `${p.sheet}!${c.cell}`,
        });
      }
      for (const issue of p.issues)
        checks.push({
          label: "Source clarification",
          outcome: "MANUAL_REVIEW",
          detail: issue,
          source: `${p.sheet}!row ${p.row}`,
        });
      checks.push({
        label: "Policy completeness",
        outcome: "MANUAL_REVIEW",
        detail:
          "Effective date, channel, full checklist, financial formulas and approval are pending. No approval probability is calculated.",
        source: p.version,
      });
      return {
        policyId: p.id,
        lender: p.lender,
        product: p.product,
        policyVersion: p.version,
        status: checks.some((c) => c.outcome === "OUT_OF_SCOPE")
          ? "Outside amount scope"
          : checks.some((c) => c.outcome === "MISMATCH")
            ? "Draft criteria mismatch"
            : "Manual review",
        checks,
        matched: checks.filter((c) => c.outcome === "MATCH").length,
      };
    });
}
