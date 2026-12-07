# Kredy integration review and revised product boundary

Reviewed on 23 November 2026. Source: [Kredy.zip](/Users/pranavaditya/Downloads/Kredy.zip), containing a four-page integration guide, a Postman collection with 19 requests, and eight shell examples. The collection has no saved response examples. Source documents were read as reference material; their suggested actions were not executed.

**Product decision:** use Kredy as the primary financial-data and analysis service and build the white-label operations product around it. Reuse Kredy's decision service if the promised lender-matching contract is supplied and validated. Do not build replacement PAN/GST retrieval, bank-statement parsing, or ITR analysis engines as part of the preliminary draft.

This is a static contract review. No Kredy requests were sent, credentials were not tested, no borrower was contacted, and no analysis was ordered. The documented capabilities below still require UAT verification.

Update, 24 November 2026: the user has supplied a lender workbook covering 96 entries across three distinct products—GST Surrogate, Banking, and Income. The [policy review](lender-policy-workbook-review.md) records confirmed interpretations and remaining source issues. These draft policies can inform the product catalogue and required data mapping; they do not resolve the missing Kredy decision/bureau contracts or establish approved production policies.

## What the supplied API actually documents

All provider paths below are relative to the supplied `/api/external/v1` base path.

| Requirement | Documented operation | Coverage and limits |
| --- | --- | --- |
| PAN verification | `GET /pan/{pan}` | Registered name, entity type, and CIN where applicable. This does not document customer mobile authentication or all companies owned by an individual. |
| GST discovery | `GET /pan/{pan}/gstins` | GST registrations against that PAN; an empty list is a successful result. This is different from discovering every business in which someone is a director. |
| GST identity and registration | `GET /gstin/{gstin}` and `/identity` | Registration/filing information and PAN/CIN linkage where available. |
| Available analyses | `GET /entities/{gstin}/available-analyses` | Constitution-dependent availability. `ITR` and `ITR_CORP` have different applicability; `FINANCIAL` is documented as restricted to firms. Unknown constitution has its own state. |
| Create or extend analysis case | `POST /analyses` | Request codes against an entity; optional existing `ko_id`; duplicate/in-progress case handling. Examples use GSTIN. A PAN-only/non-GST ordering contract is not supplied. |
| Bank-statement analysis | `BSA` analysis, document upload, start, result | PDF ingestion and up to 18 named result sections, including cash flow, transactions, counterparties, returns, transfers, utilisation, and risk parameters. Section schemas and multi-account consolidation behaviour need sample results. |
| GST-return analysis | `GSTRA` analysis | Hosted consent and partner-collected GST OTP journeys are described. The Postman description and shell scripts disagree about where the username is supplied. |
| ITR analysis | `ITR` / `ITR_CORP` | Provider-hosted taxpayer authentication; result is raw provider JSON. An uploaded-ITR-document workflow is not established by the collection. |
| Calculated financials | `FINANCIAL` | `calculated_financials` and `financial_score` are named outputs; field definitions, input dependencies, and applicability need confirmation. |
| Status and results | `GET /orders/{ko_id}` and `/analyses/{code}/result` | Asynchronous results; `202` while pending and `200` when ready. Optional `sections` selection; absent sections are omitted. |
| Usage and spend | `/usage`, `/usage/events`, `/billing` | Lookup metering and order-based analysis billing are separate. Use `/billing` for total spend. |
| Diagnostics | `/logs`, `/trace/{request_id}`, `/webhooks/deliveries` | Request tracing and delivery inspection. Webhook registration, payload schemas, signature verification, and retry contract are not included. |

Personal bureau/CIBIL, commercial bureau, associated-company/ownership discovery, customer-login OTP, Account Aggregator connection, lender matching, and lender submission do not have callable contracts in the supplied collection. Some of these are described as capabilities in the Word guide; that description is not enough to implement their API integration. This does not establish that Kredy cannot supply them.

## What our product owns

Our application owns fintech workspace isolation and branding; the five user roles; one-business applications and party relationships; document requests and customer upload links; portal OTP and application consent; internal review, permissions, audit history, and provider job tracking.

Kredy supplies the documented lookups and financial analysis. Our backend signs requests, submits documents, records external IDs, handles progress/errors, accounts for permitted use and spend, and maps returned data into stable dashboard models. The frontend never receives Kredy credentials or calls Kredy directly.

The lender-decision interface should accept either a validated Kredy decision response or a clearly fictional demonstration result. Production policy evaluation remains pending the actual lender-decision API and approved lender policies. A full custom BRE should be a deliberate later decision if Kredy's API cannot provide the required functionality.

Suggested application route:

```mermaid
flowchart LR
    UI[White-label staff dashboard] --> API[Our backend]
    Portal[Customer OTP and upload portal] --> API
    API --> Adapter[Kredy integration adapter]
    Adapter --> Lookup[PAN and GST lookups]
    Adapter --> Jobs[BSA, GSTRA, ITR and financial analyses]
    Jobs --> Mapper[Result mapping and evidence references]
    Mapper --> UI
    Mapper --> Decision[Lender decision interface]
    Decision --> Review[Analyst and approver review]
    KredyDecision[Kredy decision API: contract pending] -.-> Decision
    Bureau[Bureau provider: contract pending] -.-> Decision
```

Keep our application ID independent of Kredy's `ko_id`. Map provider orders to the workspace, application, business, and applicable subject. A provider-side duplicate case must never accidentally attach one customer's results to another workspace or unrelated application.

## Agreed scope takes precedence over the sample guide

The guide describes a different, applicant-led prototype and includes assumptions that have not been adopted:

| Guide assumption | Our product decision |
| --- | --- |
| Existing client frontend remains unchanged | Our product starts from the requirements agreed in this chat; no existing frontend was supplied. |
| Offers up to ₹50 lakh and an illustrative rate | Requested unsecured loans remain capped at ₹20 lakh. Amounts/rates require actual policy or lender evidence. |
| Fixed minimum 51% verified ownership | Do not hardcode this threshold; ownership and party requirements depend on the applicable lender policy. |
| Twelve months of statements for every applicant | Document periods are lender/programme-specific. |
| An ABB-based instant pre-approved offer | Initially show analysed findings and reviewed lender recommendations. Do not represent a calculated score as a sanction. |
| More GST/ITR data automatically unlocks larger/better offers | Additional evidence can improve, reduce, or leave an assessment unchanged. No automatic uplift without an applicable policy. |
| Consent at final submission | Obtain the relevant permission before uploads or provider processing; final submission consent can be additional. |
| Customer OTP to a PAN-linked mobile | Our portal requires mobile verification, but the collection does not establish PAN-to-mobile lookup or login OTP. GST OTP is a separate provider-consent step. |

The document's references to SBI, its phased plan, and its suggestion to share the mapping are reference content, not instructions to select a lender, contact anyone, or change our scope.

## Integration issues found in the package

### Embedded credentials

Six shell files contain non-empty literal API key/secret values; the two GST flow examples use placeholders. Their validity and environment are unverified. Values have not been copied into project documentation or configuration. Confirm ownership and environment; any valid keys intended for ongoing use should be replaced with securely provisioned credentials rather than reused from a distributed sample archive.

### Request signing needs correction and verification

The collection uses HMAC-SHA256 over a timestamp, method, path/query, and payload hash. That is implementable, but the sample signs unresolved values:

- `base_url` contains `/api/external/v1`, while the exported URL path for the creation request is only `/analyses`. The pre-request script calls `getPathWithQuery()` without first resolving the full URL.
- The creation body contains `{{employee_email}}`, but the script hashes the raw template. An offline comparison confirmed that the template hash differs from the hash after substituting the supplied example value.
- Multipart `X-Content-Sha256` is also templated and read without explicit resolution.

These are static signing defects/risks, not an observed live authentication failure. Resolve and freeze the exact URL, query, body bytes, and file digests before signing; then verify against a known Kredy test vector. Postman's SDK returns the stored path/query, and its variable API supplies explicit substitution. [Postman SDK implementation](https://www.postmanlabs.com/postman-collection/collection_url.js.html), [variable substitution documentation](https://learning.postman.com/docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-variables/).

### Incomplete executable examples

- The Postman upload request has no multipart body; its description requires `files` and file digests.
- The GST OTP submission request has no JSON body; the shell example supplies `otp`.
- The create-analysis example has an empty `analyses` array and hardcoded `client_id: 1`; their intended semantics are not explained.
- `sample_analyses_start.sh` describes an unbilled start operation but actually calls `POST /analyses`, which the collection describes as the potentially billable order operation. Its `KO_ID` is unused, it omits the employee attribution used in the other order examples, and it combines `FINANCIAL` with a differently named GST username field. It must not be run as a start example unchanged.
- The Postman description supplies `gst.username` during order creation; the dedicated OTP shell script supplies `gst_username` during `/GSTRA/start`. Confirm the accepted API version and flow. The A/B labels for hosted versus partner OTP flows are also reversed between the collection and scripts; use descriptive flow names.
- The shell examples generate idempotency keys from the current second. That does not preserve the same logical operation ID across retries and may collide within a second. Our adapter needs persistent operation-specific keys and the provider's deduplication contract.

All eight scripts passed syntax-only parsing; that does not validate their API semantics. The collection's tests primarily check `request_id`; they can pass for an error response that contains that field. There are no saved success/error responses or result schemas to validate mapping against.

## Banking flow to implement first

For documents uploaded to our portal, prefer the explicit byte-upload flow:

1. Check consent, subject identity, allowed analyses, and the intended document set.
2. Create/reuse a correctly scoped Kredy order and record `ko_id`.
3. Upload PDFs to `/orders/{ko_id}/documents`, hashing each file in the required order.
4. Persist success/failure per file in our own document registry; the collection says multipart uploads are not included in the order's `documents[]` polling list.
5. Start `BSA` only after the required set is complete or a reviewer explicitly chooses a partial analysis with visible coverage limitations.
6. Poll order/result status; request summary sections first and load transaction detail on demand.
7. Map the returned sections to our financial views while preserving provider IDs, report periods, account identity, and calculation provenance.

The documented upload limits are 50 files, 50 MB each, and one bank per PDF. URL ingestion is an alternative: each URL needs a SHA-256 digest, and successful retrieval of the whole batch triggers automatic analysis. Its partial-failure behaviour needs deliberate handling; silently starting on only the successful files would distort coverage.

Confirm how Kredy combines accounts, matches transfers across different banks, handles duplicate/overlapping statements, and treats additional documents after a completed analysis. The named intra-bank-transfer section alone does not establish cross-bank deduplication.

## Provider information needed for UAT

1. Confirm whether the embedded credentials and supplied hostname are sandbox/UAT or production; provide a dedicated scoped integration credential through secure configuration.
2. Supply corrected requests, a canonical HMAC test vector, response fixtures, error codes, rate limits, timestamp tolerance, and idempotency rules.
3. Provide personal and commercial bureau APIs, or confirm those need another provider. Include report models, DPD history, consent requirements, and party linkage.
4. Provide lender matching/decisioning and policy configuration/version APIs, lender coverage, explanations, and evidence of actual offer versus indicative recommendation.
5. Clarify `client_id`, credentials-per-fintech options, order visibility/deduplication boundaries, non-GST/PAN-only businesses, and one business with several GST registrations.
6. Supply representative multi-bank BSA, GSTRA, ITR/ITR_CORP, and FINANCIAL results, with dependencies and refresh/reanalysis behaviour.
7. Confirm hosted-consent branding, manual-link mode, ITR document-upload support, AA endpoints, callback verification, retention/deletion, and billing on failures/retries.

These are questions to resolve with Kredy; no message has been sent. Until the environment and contracts are confirmed, use explicitly synthetic responses behind the same adapter interface. The first demonstrated journey should be application → upload → Kredy-style analysis → internal review, with the unavailable bureau/decision components visibly pending or explicitly simulated.
