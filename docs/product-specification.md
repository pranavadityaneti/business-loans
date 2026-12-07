# Preliminary product specification

Version 0.3 — 24 November 2026. This specifies the first draft; it does not describe an implemented product. Confirmed requirements are distinguished from proposed implementation defaults. Build on Kredy's APIs rather than implement the financial-processing stack from scratch. The supplied lender workbook and subsequent user clarifications now establish three distinct product types.

## Confirmed scope

- Internal assessment platform and business rules engine (BRE), intended for future white-label use by multiple fintech companies on one platform with isolated workspaces.
- Roles: administrator, operations, credit analyst, approver, and view-only.
- One business per application. The same individual may be related to several separate applications.
- Supported constitutions: sole proprietorship, partnership, LLP, private limited company. Trusts, societies, and NGOs are excluded. Other constitutions are outside the initial scope.
- Unsecured business loans with a requested amount up to ₹20 lakh.
- Business PAN, GST, ITR, banking, and relevant commercial bureau analysis, plus separate personal assessments of every partner/director, selected owners, and guarantors.
- Consolidation across all business bank accounts, with detailed account views retained.
- Lender-specific policies, DPD handling, document requests, and recommendations.
- Three separate products: GST Surrogate, Banking, and Income. Each lender/product pair has its own policy and result; an application is not required to meet all three products' rules.
- Workbook vintage such as `2.5 YEARS` means two years and five months. Values in its DPD windows count delayed-payment/bounce instances, not days overdue.
- Operations uploads and customer uploads through mobile OTP verification, explicit consent, and an outstanding-document checklist.
- Sample cases covering the complete journey; real uploads with preview, tracking, and manually verified inputs when UAT extraction is unavailable.
- DigitalOcean hosting and database. Kredy is the primary analysis integration following review of the supplied archive. Surepass, Fineye, DigiO, and BifiSc remain earlier candidate providers for capabilities that Kredy does not expose. Kredy UAT environment and missing bureau/decision contracts require confirmation.

## Proposed first-draft workflow

1. **Create application.** Select business constitution; enter identity, operating address/pincode, industry, establishment date, loan amount, purpose, and proposed tenure. Mark facts as declared until verified.
2. **Identify parties and accounts.** Record every partner/director, selected owners, guarantors, roles, ownership information where relevant, and available business bank accounts/GST registrations. Related businesses remain separate applications.
3. **Collect consent.** Operations creates an invitation for the intended contact. The customer verifies the registered mobile, reviews the relevant purposes, and provides explicit consent. Personal bureau permissions are tied to the correct individual; another director's OTP is not their consent.
4. **Select candidate products.** Run preliminary screening using available declared/verified facts. A lender with incomplete policy information remains a research candidate.
5. **Generate document requests.** Derive requests from candidate product versions and borrower constitution. Each request names the party/account, period, acceptable alternatives, and lender dependency.
6. **Upload and verify.** Staff or customers upload documents. Files are checked, previewed, classified, and assigned. Provider extraction or manual entry creates proposed facts; verification produces a new accepted fact version.
7. **Analyse.** Obtain supported financial analyses from Kredy and map them to the dashboard; assess available business and related-party evidence; display coverage, source, freshness, and unresolved discrepancies. Manual data remains visibly distinct from provider results.
8. **Evaluate lender products.** Use Kredy's decision service when its contract and applicable policies are confirmed, retaining fact/policy provenance and explanations. Keep GST Surrogate, Banking, and Income results separate. Production decisioning is pending; demonstrations distinguish supplied draft policies from fictional workflow fixtures. Show missing documents, facts and unresolved policy separately from failed rules.
9. **Review and record recommendation.** The analyst adds evidence-backed findings; the approver records a lender shortlist or returns the case for more information. This action approves an internal recommendation, not a lender's credit sanction.

Application workflow and lender-specific readiness are separate. One candidate may be ready for review while another requires additional documents.

## Screens

| Screen | Primary purpose |
| --- | --- |
| Work queue | Assigned cases, stage, pending action, age, amount, analyst, and lender readiness. |
| Application overview | Business, requested loan, related parties, consent, evidence coverage, issues, and next action. |
| Documents | Requests, outstanding periods, uploads, previews, versions, verification, and customer link management. |
| Financial analysis | Consolidated banking, account drill-down, GST, ITR/financials, obligations, and reconciliation. |
| Party assessment | Personal bureau and evidence for each person; business bureau has its own view. |
| Lender comparison | Product-specific outcome, reasons, unresolved policy, unmet criteria, missing information, and policy version. |
| Review history | Analyst notes, approver actions, changed facts, prior evaluations, and recommendation versions. |
| Administration | Branding, members/roles, lender products, draft/approved policies, and provider configuration status. |
| Customer upload portal | Workspace branding, OTP, consent, authorised requests, upload, replacement request, and submission status. |

## Proposed role permissions

These are implementation defaults for the first draft, rather than additional user-confirmed policy.

| Capability | Administrator | Operations | Credit analyst | Approver | View-only |
| --- | --- | --- | --- | --- | --- |
| Branding, membership, integrations | Manage | No | No | No | No |
| View permitted applications | Yes | Yes | Yes | Yes | Yes |
| Create cases, manage requests and invitations | Yes | Yes | No | No | No |
| Upload, classify, propose financial inputs | Yes | Yes | Yes | No | No |
| Verify financial inputs and run evaluations | Requires analyst role | Propose only | Yes | Yes | No |
| Write analytical recommendation | Requires analyst role | No | Yes | Yes | No |
| Approve or return a recommendation | Requires approver role | No | No | Yes | No |
| Draft policy configuration | Yes | No | Yes | Yes | No |
| Publish policy configuration | After separate approver review | No | No | Review | No |

Document download/export permission is separate from read access and disabled for view-only by default. Users can have explicitly assigned role combinations. Final approval of one's own recommendation is disabled by default. Tenant administrators do not receive platform-wide access.

## Initial financial analysis catalogue

All metrics carry subject, currency/unit, period, calculation version, source references, verification status, and coverage. Unsupported inputs produce an unavailable result, not a fabricated zero. Filters change the view; they do not alter evidence used by the BRE.

This catalogue describes desired views, not a commitment to rebuild the underlying engines. Prefer Kredy's BSA, GSTRA, ITR/ITR_CORP, and FINANCIAL outputs where supported. Validate returned schemas and calculation definitions in UAT. A missing section remains unavailable; implement additional calculations only for confirmed gaps with adequate source data.

| Area | Initial analyses |
| --- | --- |
| Banking coverage | Accounts supplied, ownership confirmation, covered dates, missing months/days, overlapping statements, duplicate transactions, balance reconciliation, and unclassified transactions. |
| Cash movement | Monthly credits/debits; identified business receipts and operating payments; cash deposits/withdrawals; transfers between own accounts; loan disbursements; capital injections; exceptional flows. |
| Balances | Account-level daily/monthly trends, average daily balance when reconstruction is supported, minimum closing balance, low-balance periods, overdraft usage where limit data is available. |
| Debt service | Identified EMI/loan repayments, observed returns/bounces, recurring obligations, and unresolved duplication between banking and bureau. |
| Business patterns | Revenue trend, seasonality when history supports it, customer/supplier concentration where counterparties are reliably identified, and large unexplained movements. |
| GST | Registrations, status where supplied, filing coverage, periodic reported turnover, trends, and comparisons across appropriate GST forms/periods. |
| ITR and financials | Financial-year coverage, declared turnover/income, profits, margin and growth, assets/liabilities where available, and source/verification differences. |
| Reconciliation | GST versus financials versus qualifying bank receipts, using comparable periods and documented tax, timing, refund, and transfer adjustments. |
| Personal bureau | Score/model, report date, account-level repayment history, current overdue, historical DPD windows, enquiries, utilisation, and adverse/disputed statuses where provided. |
| Commercial bureau | Rank/model, report date, trade lines, exposure, repayment history, overdue/adverse classifications, and available related-party information. |
| Repayment scenarios | Existing obligations and proposed EMI; lender-specific affordability calculations only when inputs and the applicable formula are defined. |

Combined banking requires a stable account registry. Confirmed internal transfers are excluded from consolidated external receipts/payments but retained in each account ledger. Ambiguous transfers remain flagged for review. Missing account coverage must remain visible on consolidated totals.

Retain this all-account overview even when a Banking product limits bank clubbing or accepted bank types. A lender-specific calculation uses an identified eligible subset and explains its selection. The workbook's `# Banks` must not silently become `# Accounts`; the counting definition is pending.

Align sales and DPD observations by period to help the analyst investigate. A sales improvement does not automatically excuse a delinquency or demonstrate why it happened. The applicable lender policy determines the treatment.

## BRE and lender ranking

Expose a provider-independent lender-decision interface. Kredy's guide describes a policy/ranking engine, but the supplied collection has no decision or policy-management endpoint. Obtain that contract before committing to a custom production BRE. Keep the policy approval and review requirements below regardless of where evaluation runs.

The [supplied policy review](lender-policy-workbook-review.md) covers 31 GST Surrogate, 34 Banking, and 31 Income entries. Pin each evaluation to a lender/product/version, with sheet/cell provenance. Group products under the lender in the final shortlist without merging their rules. Do not inherit rules from another product when a policy or cell is absent. NeoGrowth's supplied ₹30 lakh minimum is outside the current ₹20 lakh platform scope in all three products.

Keep delinquency event counts separate from actual DPD days. Event definitions, account/person aggregation, window anchors and duplicate treatment need confirmation before a count becomes executable. The credit-score column's subject scope is also unresolved. The workbook's blank/NA/NO entries and incomplete formulas must remain explicit policy gaps.

Maintain three independent layers:

- **Facts and metrics:** what the evidence establishes, with declared, extracted, manually verified, or provider-verified provenance.
- **Policy evaluations:** how an approved version treats those facts, including subject scope and exceptions.
- **Reviewer recommendation:** the human decision, rationale, any authorised override, and the exact evaluation used.

Rule outcomes: `PASS`, `FAIL`, `UNKNOWN_DATA`, `UNKNOWN_POLICY`, `REVIEW_REQUIRED`, or `NOT_APPLICABLE`. Provider failures and missing consent are processing/access states, not adverse credit findings.

Proposed lender-result states:

| State | Meaning |
| --- | --- |
| Policy pending | Applicable rules are incomplete, conflicting, or not approved. |
| Information required | Necessary evidence is missing, stale, or not verified. |
| Review required | Policy requires discretion or evidence conflicts. |
| Does not meet policy | A confirmed required criterion fails; reasons are visible. |
| Meets evaluated policy | All required rules under the approved version were evaluated successfully. This remains a recommendation input. |

Separate result groups before ranking. Do not assign numerical approval probabilities from public eligibility criteria. Within the ready group, display evidence completeness and explicit product fit; use only reviewed, documented ranking criteria. An unexplained weighted score is outside the first draft.

For each lender show the product, requested amount, policy version/date, state, passed/failed/pending requirements, party-specific impact, document gaps, and reviewer notes. Policy changes or material fact edits make existing recommendations stale and require a new evaluation.

## Customer upload and consent

An invitation is scoped to a workspace, application, intended person, and permitted request IDs. Before OTP verification, expose only the minimal branding and masked destination required for the flow. Use a verified session before displaying the document checklist.

OTP establishes control of the destination phone; explicit consent is recorded separately with the exact text/version, purposes, subject, recipient/provider scope, time, and verification evidence. Consent cannot silently expand to other individuals or a new provider purpose.

Support expiring/revocable invitations, OTP retry limits and expiry, re-requests, consent withdrawal, and restricted previews. Customers do not receive access to other parties' documents, bureau findings, or internal recommendations. The app should let operations generate/copy an invitation; notification delivery is a separate integration.

The prototype may simulate OTP only in a clearly marked sample environment. Real customer verification requires a working SMS integration. No universal production OTP or silent bypass is permitted.

## First-draft acceptance criteria

1. Demonstrate all four constitutions and a multi-person application using entirely synthetic sample data.
2. Exercise all five roles and prove that one workspace cannot retrieve another workspace's cases, files, jobs, or results.
3. Complete application creation through analyst review and recorded recommendation with clearly fictional workflow fixtures. Show supplied draft policies separately, including product-specific differences and unresolved policy states.
4. Support actual document upload, safe preview, replacement/version tracking, and manual fact verification. Provider extraction remains capability-gated until UAT proves it works.
5. Show a candidate-specific checklist with required periods, accepted alternatives, and clear outstanding requests.
6. Combine two or more sample bank accounts without double counting confirmed internal transfers; expose missing coverage and ambiguous classifications.
7. Show separate business and personal assessments, including a missing report and a party with delinquency.
8. Demonstrate different fictional lender treatment of the same DPD, a missing-policy state, and a failed published eligibility check without claiming approval likelihood.
9. Preserve the fact/policy versions behind the recommendation; edits trigger visible reevaluation requirements.
10. Exercise OTP, consent, invitation expiry/revocation, and document access boundaries in the appropriate test mode.
11. Show separate outcomes for the same lender's GST Surrogate, Banking, and Income products; preserve vintage in months and delinquency counts as instances. Show the all-account financial view alongside a product-specific eligible banking subset.

## Remaining external inputs

The initial policy workbook has been received and preserved. Remaining inputs are its effective date/channel/region, approved clarifications and formulas, complete document checklists, credit-score subject scope, confirmed Kredy environment and securely provisioned credentials, corrected requests and response fixtures, bureau and lender-decision contracts, SMS provider configuration, and lender/fintech data-storage responsibilities and retention arrangements. These inputs refine integrations and production readiness; they do not prevent a synthetic workflow demonstration. See the [policy review](lender-policy-workbook-review.md) and [Kredy review](kredy-integration-review.md) for specific findings.

The regulatory and source-specific basis for the design is recorded in [lender research](lender-research.md). Backend boundaries and endpoint behaviour are in the [API outline](backend-api-outline.md).
