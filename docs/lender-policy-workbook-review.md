# Supplied lender policies: review and product implications

Reviewed 24 November 2026. This is a review of the supplied workbook and the user's clarifications, not confirmation that these are currently approved policies for a particular lending channel. No applicant has been evaluated and no provider has been called.

The original workbook is unchanged. A byte-identical [reference copy](../reference/policies/lender-policies-received-2026-11-24.xlsx) and a [structured draft reference](../reference/policies/lender-policy-reference-2026-11-24.json) are saved in this project. Every extracted value retains its sheet, cell, raw value, Excel type, and number format. The JSON contains quantities and unresolved text; it is not an executable rule pack.

Source SHA-256: `1c5cd5fff5c98f1ad49fb37be87946c92146abf35c826a6cb06e334f4b8ec484`.

## Coverage and confirmed interpretation

| Product | Lender/product entries | Data range | Additional policy fields |
| --- | ---: | --- | --- |
| GST Surrogate | 31 | `A4:AL34` | Margins for retail traders, wholesale traders, manufacturing, and services. |
| Banking | 34 | `A4:AN37` | Bank clubbing, additional FOIR fields, co-operative banks, credits, and ABB dates. |
| Income | 31 | `A4:AH34` | Business, profile, bureau, and assessment criteria. |
| Total | 96 | Three visible sheets | Separate lender/product records. |

There are 36 distinct verbatim lender/channel labels. `CREDIT SAI SON` and `CREDIT SAISON` appear to be spacing variants; accepting that alias would give 35 groups. This grouping is provisional. Keep legal lender identity and distribution channel separate, including `BAJAJ FIN SERV` versus `BAJAJ B MARKETS`, and Axis Bank versus Axis Finance. Absence from one sheet means no policy was supplied for that product; it does not establish that the lender does not offer it.

The user confirmed:

1. **These are three different products.** Evaluate a lender's GST Surrogate, Banking, and Income products separately. Do not require all three products' criteria to pass and do not combine the easiest criteria into a fourth, invented product.
2. **Vintage uses years and months.** `2.5 YEARS` = 29 months; `2.6 YEARS` = 30 months; `2.10 YEARS` = 34 months. Preserve the original text. This interpretation applies to vintage, not decimal amounts such as `2.5 CR` or `10.50LACS`.
3. **The DPD columns contain counts of delayed-payment/bounce instances.** They are not thresholds measured in days overdue. Keep the source windows—up to 3 months, 3–6 months, and 6–12 months—attached to each count. Separately retain actual days-past-due observations from bureau reports.

The effective date, policy owner, region, and partner channel are not established by the workbook. File creation/modification dates are not policy effective dates.

## How this changes our product

The recommendation detail becomes **lender + product + policy version**. The final shortlist can group entries by lender, with the qualifying or pending products beneath it. An applicant could meet Banking criteria while their GST Surrogate assessment requires review. A missing Income policy must not inherit the Banking rules.

Product differences should remain intact. For example:

- ASHV vintage is `2 YEARS` for Banking (`C25`) and `3 YEARS` for GST Surrogate (`C24`) and Income (`C25`).
- Credit Saison's 3–6 month delinquency entry is `3 BOUNCES` for GST Surrogate (`AA26`), `CASE TO CASE` for Banking (`AA27`), and numeric `3` for Income (`AA26`). The user's clarification resolves the count unit; the discretionary Banking rule remains different.
- HDFC's co-applicant field says `YES (EXCEPT PROPRIETORSHIP)` for GST Surrogate (`R4`), versus `ONLY PROPERTORSHIP` for Banking and Income (`R4`). Preserve these product-specific conditions. The co-applicant column is not a general business-constitution eligibility column.

The dashboard should support filtering by product, lender, policy readiness, missing evidence, failed criteria, and review requirements. Show the source and explanation behind each result. No numerical approval probability can be derived from this workbook alone.

### Amount scope

The platform's ₹20 lakh cap remains in force. NeoGrowth's minimum is `30 LACS` in all three products (`GST Surrogate!L21`, `Banking!L22`, `Income!L23`). These supplied entries are outside our current amount scope; retain them as inactive candidates pending correction or a future scope change. This is not a rejection of any applicant.

For other products, check the requested amount against the lender minimum and the lower of its confirmed maximum and ₹20 lakh. An amount-range overlap is not overall eligibility. A lender maximum above ₹20 lakh does not exclude the product. Federal Bank's GST maximum remains unresolved because the supplied text is `30 LCAS` (`M27`).

### Consolidated banking and lender-specific calculations

Continue combining **all business accounts** in the financial overview, with internal transfers deduplicated and account coverage visible. Separately calculate a lender product's eligible bank subset where its policy restricts bank clubbing or co-operative banks. Do not hide other business accounts or remove their liabilities from the overall assessment.

The Banking sheet calls clubbing `# Banks`; it does not establish whether multiple accounts at one bank count separately. Its `Credits` column mixes transaction counts and monetary amounts, and its `ABB Dates` column mixes `180 DAYS`, `365 DAYS`, and `1 - 30 DAYS`. These need distinct definitions before calculations are enabled.

### Delinquency events and sales

Store the confirmed quantities as instance counts. Before applying a count limit, define which events qualify, which person/account is assessed, the inclusive/exclusive limit, the reference date and window boundaries, and whether events are counted across accounts or per account. One continuing delinquency reported in several months must not automatically become several distinct payment events; a bank return and a bureau delinquency also must not be silently counted twice.

Show sales trends alongside the event timeline as investigation evidence. A sales improvement does not override a lender's delinquency policy. `CASE TO CASE` and `DEPENDS ON CIBIL` route to review. Blank cells, `NA`, and an unresolved `NO` are not automatic passes or numeric zeros.

## Entries requiring clarification

These findings are recorded without repairing the workbook or inventing replacement thresholds.

| Finding | Exact source | Treatment in the draft |
| --- | --- | --- |
| ICICI enquiry limit is `LESS THAN 0`. A nonnegative count cannot satisfy this literal comparison. | `X6` in all three sheets | Confirm whether zero enquiries, no restriction, or another threshold was intended. |
| SBM GST minimum tenure is 48 months while maximum is 36 months. | `GST Surrogate!N31:O31` | Unresolved tenure range; do not swap values. |
| YES Bank GST BTO is numeric `805`, with General formatting, in a percentage-labelled column. | `GST Surrogate!AG34` | Preserve `805`; do not change to 80%, 805%, or 80,500%. Banking and Income values do not establish the correction for this product. |
| IndusInd FOIR is numeric `2` formatted as `0%`, meaning a displayed 200%. | `GST Surrogate!AF32`, `Banking!AF35`, `Income!AF32` | Confirm intended threshold and formula. Do not silently reduce to 20%. |
| SBM enquiry text is `LESS THAN 22CLEAR PROOF MANDATORY`; adjacent Overdue is blank. | `Banking!X33:Y33` | Likely a transcription problem, but neither the enquiry threshold nor a split is inferred. |
| Federal GST maximum reads `30 LCAS`. | `GST Surrogate!M27` | Unparsed currency unit pending confirmation. |
| Numeric credit scores appear under the merged Co-Applicant header, while the separate bureau Score is `NA` throughout. | `R2:T3`, `T4:T34`, `V4:V34` in GST; equivalent columns in Banking and Income | Confirm whether T applies to the main applicant, co-applicant, or all assessed persons. Do not silently treat the header as wrong. |
| All new-to-credit entries are `NA`. | `W4:W34` in GST and Income; `Banking!W4:W37` | Do not infer acceptance or rejection of a no-score/no-hit applicant. |
| Income delinquency rules are blank for Hero and IIFL; some other product windows are also blank. | `Income!Z12:AB12`, `Income!Z28:AB28`, `Income!AB22`, `Banking!AB21`, `GST Surrogate!AA22:AB22` | Unknown policy for those windows. Do not copy another product's limits. |
| Credit Saison ABB says `1 LAC / 4`. | `GST Surrogate!AH26`, `Banking!AH27`, `Income!AH26` | Confirm whether alternatives, a ratio, or another formula were intended. |
| Credits can mean a count or money, despite the money-unit header. | `Banking!AM3:AM37`; e.g. HDFC `5 CREDITS` at AM4 and SMFG `2 LACS` at AM5 | Separate count and amount metrics; qualifying credits, period, and comparison remain unspecified. |
| ABB dates include `1 - 30 DAYS`. | `Banking!AN15` | Confirm date sampling versus history length; do not interpret as 180/365 days. |
| Clubbing is missing for Shriram; co-operative bank treatment is missing for IndusInd. | `Banking!AI29`, `Banking!AL35` | Unknown policy; not zero banks or an automatic co-operative bank exclusion. |
| SMFG PAT minimum/maximum are numeric zero for Banking and Income; GST uses `NOT REQUIRED` / `NO LIMIT`. | `Banking!F5:G5`, `Income!F5:G5`, `GST Surrogate!F5:G5` | Preserve product differences; confirm zero versus placeholder semantics. |
| EBITDA is `5` with an `In nos` header for NeoGrowth. | `GST Surrogate!I3,I21`, `Banking!I22`, `Income!I23` | Unit and formula unresolved. |
| A 7.5% GST margin can display rounded to 8% in Excel. | `GST Surrogate!AI8` stores `0.075` with `0%` formatting | Preserve the underlying 7.5% quantity; displayed rounding must not change a policy value. |

The terms `NO`, `NA`, `NIL`, numeric zero, `NOT REQUIRED`, and `NO LIMIT` must retain their distinct source text. Interpretation depends on the field. For example, `NO` under co-operative banks and `NO` under DSCR do not have the same meaning.

## What is usable, and what is still missing

| Policy area | Supplied information | Additional definition needed |
| --- | --- | --- |
| Business/profile | Vintage, turnover bounds, PAT/history, amount/tenure bounds, age, co-applicant text | Applicable constitutions, industries, locations, age measurement date, turnover periods/basis, guarantor and ownership conditions. |
| Bureau | CMR text, credit-score entries, enquiries, overdue proof, event counts, loan counts | Party scope, report model/freshness, event definition, enquiries lookback outside Banking, active versus historical loans, settlements/write-offs, unavailable reports/ranks. |
| Financial assessment | DSCR, D/E, FOIR, BTO and ABB values/text | Exact formulas and comparisons, accepted periods/sources, obligation treatment, proposed EMI denominator, cash-flow exclusions. |
| GST Surrogate | Sector-specific margin values or discretionary text | Margin application formula, turnover basis, financial obligations, interest/tenure assumptions. A margin is not a direct loan-to-turnover percentage. |
| Banking | Clubbing, co-operative bank flags, credits, ABB dates | Eligible account/bank counting, credit frequency/value periods, bank subset selection, ABB calculation and sample dates. |
| Document requests | GST return periods, profit-history wording, clearance-proof requirements | Complete checklist by product/constitution/person, accepted document alternatives, statement and ITR periods, freshness rules. A profit-history rule alone is not a full ITR checklist. |

Public website research remains a separate reference. It must not overwrite a supplied product rule or fill a missing cell without identifying and confirming the applicable programme/channel.

## Relationship to Kredy

Reuse Kredy for the documented PAN/GST lookups and BSA/GSTRA/ITR/financial analysis capabilities. Map verified results to the facts needed by these product rules. The supplied API package still lacks result schemas sufficient to prove that every required metric is returned, personal/commercial bureau contracts, and a callable lender-decision/policy API.

| Needed fact or behaviour | Intended source/integration | Current status |
| --- | --- | --- |
| PAN/GST identity and business linkage | Kredy documented lookups plus reviewed application evidence | UAT and response mapping pending. |
| Receipts, balances, returns, accounts and obligations | Kredy BSA | Validate sections, periods, daily balances and multi-account handling; then derive only confirmed missing metrics. |
| GST turnover/filing history | Kredy GSTRA | Validate form/period/registration-level output and reconciliation. |
| PAT, turnover, income, debt/equity inputs | Kredy ITR/ITR_CORP/FINANCIAL where available | Validate constitution support, schema, and calculation definitions. |
| Personal score, commercial rank and repayment events | Bureau provider | Callable contract absent from supplied Kredy package. |
| Evaluate these exact lender/product rules | Kredy decision service if it supports the required contract | Decision API and policy-version/source/explanation support unconfirmed. Keep an independent product-facing interface. |
| Workspace access, uploads/OTP/consent, review and recommendation | Our platform | Design specified; application not implemented yet. |

The first draft can show these three products and source-backed policy details with synthetic cases, explicit unresolved-rule states, and manually verified inputs. Demonstrations must distinguish supplied draft rules from approved production rules and from fictional workflow fixtures. Publication of a complete policy version remains a separate review step.
