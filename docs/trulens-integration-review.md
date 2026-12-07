# TruLens integration review

Reviewed 24 November 2026 through the authenticated [TruLens documentation](https://dashboard.trulens.in/client/docs), [service catalogue](https://dashboard.trulens.in/client/services) and [sandbox workshop](https://dashboard.trulens.in/client/sandbox).

## Result and implementation

The provider portal returned **HTTP 200 in free Mock mode** for `pan-basic`, using its own example PAN. This was not a live PAN verification. The portal explicitly distinguishes free Mock and Dry run from wallet-charged Live. Only Mock was executed; no dry run, live upstream call, credential change, IP-allowlist change or applicant transmission was made. The console account is labelled production; a page called Sandbox does not establish that the account credentials or upstream are UAT.

The application now has:

- A separate `TrulensClient` adapter for `POST /v1/pan-basic` and `POST /v1/cibil-report`. Kredy's HMAC authentication is not reused.
- Strict request schemas, a fixed HTTPS provider origin, an explicit authentication selection/confirmation gate, a charge gate, timeout, blocked redirects, no automatic retries and transaction-reference checks.
- Conservative response parsing. Missing/mismatched PAN fields require review. Personal bureau scores are informational; missing repayment detail never becomes zero DPD or a clean bureau. Conflicting nested and top-level scores do not produce a usable score. Personal bureau results do not establish commercial bureau status.
- Staff-only integration status and local example endpoints, a provider coverage table and PAN/CIBIL example controls in the Integrations screen. Example runs are audited to the signed-in workspace, accept no applicant data and cannot change an application or recommendation.
- Provider-published examples in `reference/trulens/`. The CIBIL response contains the provider's literal placeholder strings for repayment, identity and enquiry sections; these have not been filled with invented data.

**The product is not live-connected to TruLens.** Its demonstration HTTP routes cannot invoke the live adapter, even if keys or charging flags are set. The current customer consent covers document collection, not a provider enquiry. No production secret was read or saved. This separates an implemented adapter and tested parsers from a validated external connection.

## Coverage observed

The catalogue contained 113 APIs, of which 28 were enabled for the signed-in account. These are observations on the review date, not runtime entitlement checks.

| Requirement | Portal observation | Product consequence |
| --- | --- | --- |
| PAN verification | `pan-basic`, `pan-supreme`, `mobile-to-pan` enabled | PAN Basic request and response mapped; free portal mock passed. |
| Personal CIBIL | `cibil-report`, `cibil-report-v2` enabled | `cibil-report` mapped. V2 showed a description but no complete request/response example; not implemented by guessing. |
| CRIF / Experian | `crif-report`, `crif-user-auth`, `bureau-c-report-pull`, `bureau-c-user-auth`, `experian-report` enabled | Not mapped yet; consent/authentication and full fixtures needed. |
| Bank-account verification | `bank-penny-less`, `bank-penny-drop` enabled | Verifies account ownership/status; not bank-statement cash-flow analysis. |
| ITR analysis | `itr-analysis` and related tax services locked | Provider enablement or Kredy UAT is needed. Manual review stays available. |
| GST / bank-statement analysis | Not found in the reviewed catalogue | Keep Kredy as the planned analysis provider; do not treat bank-account verification as BSA. |
| Commercial bureau | Not found in the reviewed catalogue | Obtain a separate corporate-PAN report contract. |

Other enabled identity APIs were outside this integration slice. Account-specific prices shown in the portal were not encoded as a billing promise in the application.

## Documented requests

Base origin: `https://api.trulens.in`. The docs require an allowlisted server egress IP. They describe a top-level `transaction_id` plus `X-Transaction-ID` response header for reconciliation.

PAN Basic body, using only the provider's published example:

```json
{"id_number":"BBAPD5055K"}
```

Its successful response has `status`, `timestamp`, `transaction_id` and `data.{pan_number,full_name,category,client_id}`. The response's dummy `data.client_id` is part of the provider example, not a stored authentication credential. Name/category matching to evidence still requires review.

CIBIL Report example:

```json
{
  "dob": "15-04-1990",
  "consent": {
    "ip": "203.0.113.7",
    "version": "v1.0",
    "timestamp": "2026-10-23T17:00:00Z"
  },
  "last_name": "DOE",
  "first_name": "JOHN",
  "pan_number": "ABCDE1234F",
  "mobile_number": "9876543210"
}
```

This is a provider example, not permission to submit these values as a live enquiry. The response contains top-level `score`, `summary`, `status` and `transaction_id`, plus `data.cibilData.GetCustomerAssetsResponse`. Its credit-account and enquiry arrays are abbreviated. A score of 731 in this example is not an applicant's score. No meaning, unit or period has been inferred from summary fields such as `Inquires` or `OldestCreditAccountPeriod`.

## Authentication conflict

The Quick Start specifies Basic authentication with `client_id:client_secret`. Generated sandbox cURL instead uses:

```text
Authorization: Bearer <client_id>:<client_secret>
```

The generated cURL also does not include a documented free mock/dry-run flag, so it was not executed outside the portal. There is no verified standalone mock endpoint in the supplied documentation.

The adapter supports the two observed forms as explicit configuration choices (`basic`, standard base64 pair, or `bearer_pair`, literal pair). It defaults to neither and never falls back from one to the other. `TRULENS_AUTH_CONFIRMED` is false until the provider confirms the correct format. Local fixture tests validate construction of both forms, not their acceptance by TruLens.

## Before external validation

1. Obtain dedicated provider-approved test credentials/test identities and confirm the correct authentication format, base URL and test/live billing behaviour. Do not paste credentials into chat or frontend configuration.
2. Configure the server's egress IP through the provider's approved allowlist process. No allowlist was changed during this review.
3. Add explicit provider/subject/purpose consent, with the provider's required wording and verifiable timestamp/IP/version. Current document consent cannot be reused for bureau pulls.
4. Obtain full PAN failure/no-hit examples and complete bureau success, no-hit, auth-required, delinquency, settlement/write-off and failure samples. Confirm DPD-instance calculations against the supplied lender policy meanings.
5. Build the reviewed live job workflow with per-workspace credentials or entitlement ownership, persisted consent/input snapshots, charge authorization and request reconciliation. Do not use the shared demo login/SMS flow for real enquiries. No automatic retry should duplicate a charge or enquiry.
6. Obtain GST/BSA/ITR coverage and a separate commercial bureau contract. These remain distinct from personal CIBIL and bank-account verification.

## Validation

Seven adapter/parser tests use injected local responses; no external requests. The additional integration workflow test checks staff roles, origins, rejection of applicant/live-mode fields, workspace auditing and unchanged application records. All 26 tests pass on SQLite; the frontend build passes. Earlier baseline workflow tests also passed on PostgreSQL. Browser confirmation covers the provider's free PAN mock, not the new local Integrations screen.

Evidence: `docs/screenshots/trulens-pan-mock.jpg`. No real customer documents, identifiers or bureau information were submitted.
