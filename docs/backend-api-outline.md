# Preliminary backend and API outline

Version 0.3 — 24 November 2026. Proposed contracts, not implemented endpoints. The user has selected DigitalOcean and Kredy as the primary data/analysis integration; runtime, framework, and database engine remain implementation choices. The received workbook supplies draft policies for three distinct products.

## Structure

Start with one backend divided into modules, plus background workers for provider calls and document processing. Keep authentication, application records, documents/consent, financial analysis, lender policies, evaluation, and review as separate modules. The frontend consumes this backend; it does not call data providers directly.

Financial analysis primarily means mapping Kredy's results into our dashboard models, preserving provenance and coverage. Avoid building competing bank-statement, GST-return, or ITR processing engines. The lender-decision module is an interface to a confirmed Kredy decision API or explicit demonstration implementation; its production contract is still missing. The policy endpoints below describe our product-facing needs and are not claims about available Kredy endpoints.

Use the same analysis and evaluation interfaces for the dashboard and a future externally accessible BRE. Public partner API access, billing, and custom domains can follow the internal first draft without changing the core application records.

```mermaid
flowchart LR
    Staff[Internal dashboard] --> API[Authenticated API]
    Portal[OTP and consent upload portal] --> API
    API --> Cases[Application and party records]
    API --> Docs[Requests and document storage]
    API --> Jobs[Background jobs]
    Jobs --> Providers[Kredy adapter and confirmed gap providers]
    Jobs --> Facts[Evidence and verified facts]
    Facts --> Analysis[Kredy result mapping and evidence]
    Analysis --> BRE[Lender decision interface]
    Policies[Approved policy versions] --> BRE
    BRE --> Review[Analyst and approver review]
    Review --> Result[Recorded lender recommendation]
```

Workspace isolation, permissions, and audit events apply to every module, storage operation, and background job.

## Core records

| Record group | Responsibilities |
| --- | --- |
| Workspace, membership, role grants | Branding, authorised members, role combinations, configuration, and isolation. |
| Application and business | Exactly one business per application, constitution, declared/verified identity, requested amount, purpose, stage, and assignment. |
| Person and application-party link | A person's roles in a specific application, ownership/guarantee relationships, evidence, and consent. Cross-application reuse stays workspace-scoped and consent-aware. |
| GST registration and bank account | Multiple registrations/accounts attached to the correct business, with identity checks and coverage. |
| Invitation, OTP challenge, portal session | Intended contact, request access scope, expiry/revocation, verification and attempt state. |
| Consent receipt | Subject, purpose, exact policy text/version, provider/recipient scope, evidence, validity, and withdrawal. |
| Document requirement and document version | Policy provenance, subject, periods, alternatives, file metadata, security checks, preview eligibility, and verification. |
| Provider job and result reference | Capability, environment, provider request ID, consent reference, status, retry rules, and permitted result retention. |
| Fact proposal and accepted fact version | Value/unit, subject, period, source locator, confidence where available, verifier, and correction history. |
| Analysis run and metric | Frozen input versions, formula/version, coverage, outputs, and exceptions. |
| Lender, product, policy version, rule | Applicable scope, effective dates, source, approval state, document requirements, formulas, and explanations. |
| Evaluation and rule result | Fact snapshot, policy version, outcome, evidence, affected party, and missing input. |
| Recommendation and review action | Shortlist, rationale, approvals/returns, exceptions, immutable version reference, and staleness. |
| Audit event | Actor, workspace, action, target, timestamp, and safe change metadata without unnecessary sensitive content. |

Product types are `GST_SURROGATE`, `BANKING`, and `INCOME`. A lender-product ID identifies a lender/channel and one product type; policy versions do not cross product boundaries. Preserve source workbook hash, sheet, row/cell, raw text/type/format, interpretation source, unresolved issues, effective date, applicability and approval state. The [reference JSON](../reference/policies/lender-policy-reference-2026-11-24.json) is discovery evidence, not a database schema or executable policy.

Store business vintage as months: confirmed examples are 29, 30 and 34 months for `2.5`, `2.6` and `2.10 YEARS`. Keep delinquency event counts distinct from DPD-day metrics and from bank-return counts until source/event equivalence is established. Each event calculation needs a subject, window, reference date and deduplication definition. Preserve unknown values without converting them to zero.

An account-selection record for a lender calculation must identify included/excluded accounts, bank identity, source coverage, and selection reason. It does not alter the all-account analysis or erase other liabilities. Exact selection rules remain pending the Banking policy definitions.

Keep evidence source, verification state, and operating environment separate: for example, `source=manual`, `verification=verified`, `environment=uat`. A verified manual entry is not a provider-verified fact. Never mix synthetic demo results into an actual customer's evidence.

## Internal API

All routes below are under `/v1`. IDs are opaque. Workspace context comes from the authenticated membership and is validated by the server; a caller-supplied workspace ID alone cannot confer access.

| Method and route | Behaviour |
| --- | --- |
| `GET /me` | Memberships, active workspace, and permissions. |
| `GET /workspace` / `PATCH /workspace` | Read/update permitted branding and configuration. |
| `GET /members` / `POST /members` / `PATCH /members/{id}` | Workspace membership and roles, administrator-only writes. |
| `POST /applications` | Create a single-business application; validate allowed constitution and positive amount no greater than ₹20 lakh. |
| `GET /applications` | Paginated work queue with permitted filters. |
| `GET /applications/{id}` / `PATCH /applications/{id}` | Read/update authorised fields with concurrency/version checks. |
| `POST /applications/{id}/parties` / `PATCH /applications/{id}/parties/{partyId}` | Add/update related persons and application-specific roles. |
| `POST /applications/{id}/bank-accounts` / `POST /applications/{id}/gst-registrations` | Register accounts/registrations before assigning evidence. |
| `PUT /applications/{id}/candidate-products` | Select product candidates and pin the policy versions used for requests. |
| `POST /applications/{id}/document-requests/reconcile` | Recompute requirements idempotently; preserve manual requests and request history. |
| `GET /applications/{id}/document-requests` | Outstanding and satisfied requests, subjects, periods, and lender dependencies. |
| `POST /applications/{id}/invitations` / `POST /invitations/{id}/revoke` | Create a restricted upload invitation or revoke it. Creation returns a link; delivery is separate. |
| `POST /applications/{id}/consent-evidence` | Record permitted external/offline consent evidence with subject, scope and review; staff cannot simply assert consent for another person. |
| `POST /applications/{id}/uploads` | Reserve a subject/request-bound upload after permission and consent checks. |
| `POST /uploads/{id}/complete` | Verify upload metadata and queue file checks; do not expose unverified files. |
| `GET /documents/{id}/preview` | Authorise and return a short-lived preview after file checks. |
| `POST /documents/{id}/reviews` | Record classification, period coverage, acceptance, or a replacement request. |
| `POST /applications/{id}/fact-proposals` | Enter manual values with evidence references. |
| `POST /fact-proposals/{id}/reviews` | Accept/reject a proposal with authorised verifier and audit history. |
| `POST /applications/{id}/provider-jobs` | Consent- and capability-gated provider operation; returns a job ID. |
| `GET /jobs/{id}` | Authorised job state, processing errors, and safe result references. |
| `POST /applications/{id}/analysis-runs` / `GET /analysis-runs/{id}` | Compute/retrieve metrics against explicit accepted fact versions. |
| `GET /applications/{id}/assessments` | Business and individual assessments with coverage and evidence. |
| `GET /lender-products` | Filter by lender and product type; return applicable scope, amount limits, policy availability, source issues, and draft/approved status. |
| `POST /lender-products/{id}/policy-versions` | Create a draft, sourced policy version. |
| `POST /policy-versions/{id}/reviews` / `POST /policy-versions/{id}/publish` | Review and publish a version using separate permissions; published versions are immutable. |
| `POST /applications/{id}/evaluations` / `GET /evaluations/{id}` | Evaluate a frozen snapshot against specified lender-product policy versions; return independent results for each product, affected parties, calculation account subsets, source references and unresolved rules. |
| `POST /applications/{id}/recommendations` | Record an analyst's shortlist and rationale tied to an evaluation. |
| `POST /recommendations/{id}/reviews` | Approve, return, or decline to recommend; do not label it a lender sanction. |
| `GET /applications/{id}/audit-events` | Paginated, redacted history subject to permissions. |

Internal endpoints require server-side role and object access checks regardless of frontend visibility. Sensitive exports/downloads require explicit permission beyond viewing summaries.

## Customer portal API

| Method and route | Behaviour |
| --- | --- |
| `POST /portal/sessions/exchange` | Exchange an invitation secret for a restricted pre-verification session; expose minimal branding and a masked phone destination. |
| `POST /portal/otp-challenges` | Send a rate-limited OTP to the invitation's intended phone, not an arbitrary replacement. |
| `POST /portal/otp-challenges/{id}/verify` | Validate expiry/attempt limits and rotate into a verified session. |
| `GET /portal/consent-requests` / `POST /portal/consents` | Display the applicable version and record explicit, subject-scoped consent. |
| `POST /portal/consents/{id}/withdraw` | Record withdrawal and prevent new processing outside remaining authority. |
| `GET /portal/document-requests` | Return only the requests this recipient may see. |
| `POST /portal/uploads` / `POST /portal/uploads/{id}/complete` | Upload against an authorised request after valid consent and file checks. |
| `GET /portal/submission-status` | Show submitted, accepted, pending-review, and replacement-required items without internal credit findings. |

Invitation/session secrets must not appear in application logs, analytics, or referrers. Invitation revocation also invalidates associated portal access. Session possession never authorises access to another party's documents.

## Example evaluation result

This is an illustrative contract using a fictional lender and no invented real-lender DPD limit.

```json
{
  "evaluation_id": "eval_demo_01",
  "application_id": "app_demo_01",
  "environment": "demo",
  "fact_snapshot_id": "facts_demo_v3",
  "lender_product_id": "fictional_lender_product_a",
  "policy_version_id": "demo_policy_v1",
  "status": "INFORMATION_REQUIRED",
  "rule_results": [
    {
      "rule_id": "required_party_bureau",
      "subject_id": "party_demo_02",
      "outcome": "UNKNOWN_DATA",
      "reason": "The required personal bureau report has not been received.",
      "evidence_ids": [],
      "missing_inputs": ["personal_bureau_report"]
    }
  ],
  "approval_probability": null,
  "requires_review": true
}
```

## Provider adapter contracts

Adapters expose capability discovery, job submission, status reconciliation, webhook verification where supported, normalized result references, and structured errors. Implement only documented operations; confirm request/response details and missing capabilities against the provider's UAT contract.

Kredy's supplied collection now documents HMAC signing, PAN/GST lookups, analysis ordering, uploads, start/status/result operations, and billing. Use the exact reviewed contracts in [Kredy integration review](kredy-integration-review.md); resolve its signing/sample discrepancies before UAT. Do not infer personal/commercial bureau, customer OTP, or lender-matching endpoints from the workflow guide alone.

Track PAN verification, GST retrieval, ITR extraction/retrieval, banking analysis, personal bureau, and commercial bureau as separate capabilities. A vendor's support for one does not imply support for the others. Keep credentials on the backend and separate sandbox, UAT, and production configuration.

Use idempotency keys for submissions and a state machine such as `QUEUED → SUBMITTED → PROCESSING → SUCCEEDED/FAILED/NEEDS_INPUT`. On an ambiguous timeout, reconcile with the provider before repeating a potentially chargeable bureau/data request. Verify webhook signatures and resolve the application/workspace from the stored job, not untrusted webhook fields. Polling is the fallback when the provider does not support callbacks.

Normalize units, dates, subject identity, report models, and provider error states. Keep enough permitted provenance for review without retaining unnecessary raw personal data. Manual entry uses the same fact-review pipeline as extracted data.

## Reliability and access requirements

- Use idempotency keys for create, upload finalization, provider submission, and evaluation operations where retries could duplicate work.
- Return validation errors for malformed fields, permission errors for denied actions, conflict errors for stale versions, and a distinct missing-consent/capability result. Do not present an unavailable provider as a failed credit rule.
- Long-running work returns `202` and a job ID; final results are retrieved by authorised polling or event delivery.
- Store currency with an explicit unit and decimal-safe representation. Keep fiscal years, calendar periods, report dates, and timestamps distinct.
- Scope file objects, indexes, caches, export jobs, background work, and audit access to the workspace. Never expose the storage bucket publicly.
- Check file type/content, size, malware status, and preview readiness. Handle password-protected or unreadable files as a request for action; never place document passwords in logs.
- Material input changes invalidate dependent analysis and recommendations, while preserving earlier runs for audit.
- Retention, deletion, backup treatment, data location, and permitted document storage must follow the actual deployment arrangement described in the research. A storage adapter should support a lender-controlled evidence repository where required.

## Implementation sequence

1. Workspace authentication and role checks; application and party records; synthetic fixtures.
2. Document requests, upload/preview, manual fact verification, and the OTP/consent portal.
3. Kredy BSA/GSTRA/ITR result mapping and evidence-backed financial views using synthetic fixtures, followed by validated UAT results.
4. Lender-decision interface, three-product catalogue and supplied draft policy views, fictional demonstration results, review, and recommendation history. Keep draft/reference-only records out of production decision execution.
5. Confirmed Kredy decision/bureau contracts or specifically chosen gap providers, plus approved lender policies. Consider a custom BRE only if provider capability is insufficient.
6. DigitalOcean deployment after verifying service locations, storage responsibilities, and operational configuration.

Verification should focus on workspace isolation, role boundaries, OTP/consent scopes, unsafe file handling, financial deduplication, missing-data outcomes, rule boundaries, idempotency, and stale recommendations. End-to-end demo checks should cover every supported constitution and the manual-processing fallback.
