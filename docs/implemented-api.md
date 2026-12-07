# Implemented API reference

24 November 2026. Base path `/v1`; implemented in `server/app.js` and `server/customer.js`. JSON requests use `Content-Type: application/json`. Errors return `{ "error": "Readable message" }`.

Staff sessions use HTTP-only, SameSite=Strict cookies. Workspace identity comes from the signed-in membership; caller-supplied tenant IDs do not authorize access. Customer sessions are separate. State-changing browser requests are origin-checked.

## Staff endpoints

| Method | Path | Behaviour |
| --- | --- | --- |
| GET | `/health` | Service/database health. |
| GET | `/demo-users` | Demo login accounts; this build refuses non-demo mode. |
| POST | `/auth/login` | `{email,password}`; rate limited, eight-hour session. |
| POST | `/auth/logout` | Invalidate current staff session. |
| GET | `/me` | User, workspace, roles and provider readiness. |
| PATCH | `/workspace` | Administrator: `{name,initials,accent}`. |
| GET | `/members` | Current workspace members. |
| GET | `/applications` | Scoped work queue, including current recommendation state. |
| POST | `/applications` | Operations/administrator: create case; returns 201. |
| GET | `/applications/:id` | Case, people/accounts, requests, facts, files, artifacts, invitations and audit. |
| PATCH | `/applications/:id` | Operations/administrator: editable business fields plus current `version`; 409 on conflict. Cannot change synthetic/real mode. |
| POST | `/applications/:id/parties` | Operations/administrator: `{name,role,mobile,pan?}`. |
| POST | `/applications/:id/bank-accounts` | Operations/administrator: `{bank,last4}`. |
| POST | `/applications/:id/document-requests` | Operations/administrator: `{label,type,subjectId,period}`. |
| POST | `/applications/:id/consents` | Operations/administrator: `{subjectId,evidence,accepted:true}`. Collection consent only. |
| POST | `/applications/:id/consents/:consentId/withdraw` | Operations/administrator: withdraw receipt use. |
| POST | `/applications/:id/documents` | Operations/administrator/analyst: multipart `file`, `requestId`, optional `accountId` and current `version`; valid consent required; returns 201. |
| GET | `/documents/:id/preview` | Signed-in, tenant-scoped inline PDF/image bytes. |
| POST | `/documents/:id/review` | Analyst/approver: `{status,note}`; status `Accepted` or `Replacement requested`. Only latest request/account version. |
| POST | `/applications/:id/facts` | Operations/administrator/analyst: proposed financial input and source document; returns 201. |
| POST | `/applications/:id/facts/:factId/review` | Analyst/approver: `{decision:"verified"}` or `rejected`; source must be current and accepted. |
| POST | `/applications/:id/analyses` | Analyst/approver: `{mode:"sample"}` on synthetic cases only, or `{mode:"manual"}`; returns 201. |
| GET | `/lender-products` | All 96 source-backed draft entries. |
| POST | `/applications/:id/evaluations` | Analyst/approver: save current fact/policy snapshot with independent product results. |
| POST | `/applications/:id/recommendations` | Analyst: current evaluation, selected product IDs, rationale and acknowledgement. |
| POST | `/recommendations/:id/review` | Approver: decision/note; rejects self-approval and stale records. |
| POST | `/applications/:id/invitations` | Operations/administrator: `{partyId,requestIds,includeBusiness:true}`; returns scoped 48-hour link. |
| POST | `/invitations/:id/revoke` | Operations/administrator: revoke invitation and resulting access. |
| GET | `/integrations/kredy` | Configuration and outstanding contracts. |
| GET | `/integrations/trulens` | Signed-in staff: configuration booleans, dated portal coverage, mock evidence and outstanding requirements. No credentials returned; `liveProcessing:false`. |
| POST | `/integrations/trulens/examples` | Administrator/analyst/approver: strict `{slug:"pan-basic"}` or `{slug:"cibil-report"}`. Parses a local provider fixture, audits the workspace and returns raw sample plus normalized fields. No network call, applicant inputs, case updates or live-mode override. |
| POST | `/applications/:id/provider-jobs` | Analyst/approver, `{operation:"available_analyses"}`; currently blocked by provider-specific consent/UAT prerequisites. |

View-only users cannot mutate cases. Administrators do not implicitly have analyst or approver powers. Preview is available to signed-in workspace members; restricted export tooling is not yet implemented.

## Create application example

```json
{
  "name": "Example Engineering LLP",
  "constitution": "LLP",
  "amount": 1500000,
  "city": "Bengaluru",
  "sector": "manufacturing",
  "vintageMonths": 36,
  "businessPan": "",
  "gstin": "",
  "products": ["GST Surrogate", "Banking", "Income"],
  "synthetic": true,
  "parties": [
    {"name": "Sample Partner", "role": "Partner", "mobile": "9000000009", "pan": ""}
  ]
}
```

Constitutions: `Sole Proprietorship`, `Partnership`, `LLP`, `Private Limited`. Sectors: `retail`, `wholesale`, `manufacturing`, `services`. Amount: positive, at most 2,000,000 INR. Party roles: `Proprietor`, `Partner`, `Director`, `Owner`, `Guarantor`. At least one person and product are required.

Document request types: `bank_statement`, `gst`, `itr`, `pan`, `other`. A subject is `business` or a person ID from the same application. Bank statement upload requires a registered account ID. Upload limit: 10 MiB, one PDF/PNG/JPEG at a time.

## Financial input example

Types: `annualTurnover`, `pat`, `gstMonths`, `existingEmi`, `gstMonthlySales`, `bankMonth`. Scalar inputs use `value`; money is INR and GST history is whole months. Period is `YYYY-MM`; annual figures use the financial year ending month plus evidence notes.

```json
{
  "type": "bankMonth",
  "documentId": "doc_returned_by_upload",
  "accountId": "acc_returned_by_account_creation",
  "period": "2026-10",
  "credits": 500000,
  "debits": 350000,
  "balance": 150000,
  "internalCredits": 0,
  "internalDebits": 0,
  "note": "Monthly totals checked against the source statement."
}
```

`balance` is a manually supplied average monthly balance, not daily ABB. Confirmed internal transfers cannot exceed gross movements and must reconcile before consolidation. Missing coverage stays visible. Banking input/source account identities must match. Replacement evidence invalidates linked verified values; fact revisions preserve earlier values.

## Recommendation example

```json
{
  "evaluationId": "evaluation_returned_by_api",
  "policyIds": ["received_2026_11_24__banking__r4"],
  "rationale": "Reviewed the evidence and documented outstanding policy conditions for further lender review.",
  "acknowledgedManualReview": true
}
```

Only current candidates without known draft mismatches/amount exclusions are selectable. The exact evaluation and input version are preserved. Review body: `{decision,note}`; decisions are `Approved for lender review` or `Returned for more information`. These are internal workflow actions, not lender decisions.

## Portal endpoints

| Method | Path | Behaviour |
| --- | --- | --- |
| POST | `/portal/exchange` | `{token}`; validate invitation and set a 30-minute restricted session. Branding/masked phone only before verification. |
| GET | `/portal/session` | Resume existing invitation session. |
| POST | `/portal/otp` | Five-minute demo code returned as `demoCode`; no SMS. |
| POST | `/portal/otp/verify` | `{code}`; five attempts, session rotation on success. |
| POST | `/portal/consent` | `{accepted:true}`; exact collection text/version and permitted subjects. |
| POST | `/portal/consent/withdraw` | Withdraw receipt use. |
| GET | `/portal/requests` | Authorized requests/accounts only, after OTP and consent. |
| POST | `/portal/documents` | Multipart `file`, `requestId`, optional `accountId`; rejects out-of-scope requests. |

Existing invitations do not gain new requests automatically. Revoked/expired links cannot access the portal; portal sessions never authorize staff routes.

## Error statuses

400 invalid inputs; 401 invalid/missing session; 403 role/origin/scope denial; 404 absent/inaccessible object; 409 stale state, superseded evidence or unmet consent/processing prerequisite; 415 unsupported file content; 429 attempt/rate limit.

## Customer self-onboarding endpoints

Prefix: `/v1/customer/:workspace`, where the demo workspaces are `kredence` and `summit`. This is separate from the invitation-only `/portal` flow. The HTTP-only `customer` cookie authenticates only the workspace/mobile owner. Changing a URL or supplying an application ID does not grant ownership.

| Method | Path after prefix | Behaviour |
| --- | --- | --- |
| GET | `/config` | Public branding, supported products, amount cap and consent text. |
| POST | `/auth/otp` | `{mobile}`; creates a ten-minute challenge, returns a five-minute demo code. Five requests per IP/path per 15 minutes. |
| POST | `/auth/verify` | `{code}`; five attempts per challenge; consumes challenge and rotates into an eight-hour customer session. |
| POST | `/auth/logout` | Invalidate the customer session without affecting the staff session. |
| GET | `/session` | Current customer's profile and completion state. |
| PUT | `/profile` | `{name,pan,accepted:true}`; records contact-profile consent. PAN may be empty; not verified. |
| GET | `/applications` | Only applications created by this customer in this workspace. No PAN-based discovery. |
| POST | `/applications` | Business fields, `synthetic`, `role`, `shareholding`, `consent:true`, UUID `clientKey`; owner person comes from the authenticated profile. Repeated keys return the original case. |
| GET | `/applications/:id` | Customer-safe business/people data, scoped requests and files, and current approved lender/product recommendations. No facts, audit logs, bureau reports, storage keys or internal review notes. |
| PATCH | `/applications/:id` | Editable business fields and `version`, before submission. Cannot change ownership or synthetic mode. |
| POST | `/applications/:id/parties` | `{name,role,mobile,pan,shareholding,version}`; declared person; separate consent still required. |
| PATCH | `/applications/:id/parties/:person` | Same person fields and `version`; before submission and only customer-declared people. Contact mobile must remain the authenticated mobile. |
| DELETE | `/applications/:id/parties/:person` | `{version}`; before submission, excluding applicant contact and people with uploaded evidence. |
| POST | `/applications/:id/bank-accounts` | `{bank,last4,version}`; current collection consent required. |
| POST | `/applications/:id/consent` | `{accepted:true,version}`; renew business/applicant document-collection consent. |
| POST | `/applications/:id/consent/withdraw` | `{version}`; pauses uploads/previews. Previously submitted records remain saved. |
| POST | `/applications/:id/documents` | Multipart `file`, `requestId`, required `version`, and `accountId` for statements. Own/business requests only; uses the same file storage/versioning as staff. |
| GET | `/applications/:id/documents/:document/preview` | Owner, subject and active-consent checked file bytes. |
| POST | `/applications/:id/submit` | `{version,detailsConfirmed:true,peopleConfirmed:true,pendingReviewAcknowledged:true}`; immutable submission snapshot, staff stage and audit. Safe to retry. No lender submission. |
| GET | `/applications/:id/receipt` | Owner-only plain-text confirmation based on the submitted snapshot. |

All application mutation versions are checked on the server. Submission allows missing documents with explicit acknowledgement because the final lender checklist is unresolved. Total declared ownership cannot exceed 100%; there is no minimum ownership threshold. Additional personal-document requests are handled through separate invitation links. Customer business/person edits are locked after submission, while requested documents and bank accounts can still be supplied.

Example customer application body (after OTP and profile completion):

```json
{
  "name": "Fictional Engineering LLP",
  "constitution": "LLP",
  "amount": 1200000,
  "city": "Bengaluru",
  "sector": "manufacturing",
  "vintageMonths": 36,
  "businessPan": "",
  "gstin": "",
  "products": ["GST Surrogate", "Banking", "Income"],
  "synthetic": true,
  "role": "Partner",
  "shareholding": 60,
  "consent": true,
  "clientKey": "9d5d84b6-8011-4b12-8e6e-45bf45480b11"
}
```
