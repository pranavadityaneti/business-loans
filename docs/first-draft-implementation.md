# First-draft implementation and deployment

24 November 2026. Working local application. No DigitalOcean deployment or live provider call has been performed.

## Architecture

React/Vite serves the staff interface and customer portal. Express handles sessions, role/tenant authorization, cases, private files, financial proposals/reviews, policy comparisons and recommendations. Zod validates requests. A database repository supports persistent SQLite locally and PostgreSQL through `pg`. Frontend and backend share the pure monthly-consolidation function.

Workspaces, users, sessions, applications, documents, immutable analysis/evaluation/recommendation/review artifacts, invitations, portal sessions and audits have separate tables. Tenant/application foreign keys, scoped parameterized queries and indexes enforce ownership and support case lookups. Flexible case details use JSON-encoded text for this draft. Database row-level security and formal migrations are not implemented; deployment hardening must not assume they exist.

The seeder creates all four constitutions, five staff roles and a second isolated workspace. Branding is editable; staff account provisioning and membership administration are future work.

Customer self-onboarding adds `customer_accounts`, `customer_sessions` and `customer_applications`. Workspace/mobile uniqueness and composite ownership foreign keys bind each customer to their own applications. OTP challenges are consumed with session rotation; authenticated customer sessions last eight hours and cannot authorize staff endpoints. Profiles and consent receipts are stored separately from staff memberships.

Customer draft creation, edits and submission use database transactions. PostgreSQL locks the owning account or application for conflicting writes; SQLite serializes repository operations around transactions. Client UUIDs make draft-creation retries idempotent. Submission is idempotent and preserves a submitted snapshot for receipts. Existing staff workflows still require a broader production concurrency audit.

The UI follows the provided video’s company cards, business/people/documents/product/review steps and confirmation page, while preserving the established workspace branding. Customer PAN/business/ownership information is declared, not automatically verified. There is no PAN-only authentication, inferred 51% rule, fabricated offer, interest rate or promised turnaround. A customer sees a lender shortlist only after a separate approver approves the current recommendation; internal notes remain private.

## Kredy and lender rules

The adapter signs the complete mount path/query and exact serialized JSON bytes. Multipart requests sign ordered file digests. Stable operation IDs can be supplied for idempotency. Redirects and automatic chargeable retries are disabled. Chargeable creation additionally requires an explicit gate and client ID. Tests use a fake hostname, fake credentials and an injected transport.

Live processing remains unavailable pending UAT fixtures, signing vectors, provider-purpose consent and missing bureau/decision contracts. The draft records collection consent only, so no borrower-contacting GST/ITR journey, bureau enquiry or chargeable order starts from the UI. Synthetic analysis does not claim to reproduce Kredy's undocumented response schema.

The policy library preserves all 96 entries. Amount, vintage and verified GST-history comparisons are labelled draft checks. Financial formulas, score applicability, DPD-event aggregation, sector margins, account/bank subsets and source defects remain manual review with source-cell references. NeoGrowth's supplied ₹30 lakh minimum is outside the platform cap. A draft mismatch is not a lender rejection; an internal shortlist is not a sanction.

## Evidence handling

Files use randomized private names outside the public frontend directory. Preview checks workspace access and applies restrictive content headers. Maximum size is 10 MiB. PDF/PNG/JPEG signatures are checked; HTML/SVG are rejected. Malware scanning is not configured.

Replacement versions are scoped to document request and bank account. A second account's statement does not replace the first. A generic banking request becomes accepted only after every registered account's latest statement is accepted. Source replacement/rejection marks linked verified inputs for re-verification; earlier values remain in history.

Manual banking inputs must reference that account's statement. Analysis combines verified supplied months, checks internal-transfer totals and exposes coverage gaps. Monthly balance inputs are not daily ABB. No lender-specific bank subset is silently selected.

OTP is visibly simulated, expires after five minutes and has attempt/resend limits. Successful verification rotates the session. Invitations expire in 48 hours; revocation and consent withdrawal are checked on later access. New requests do not silently broaden existing invitations.

This revision runs only with `APP_MODE=demo`. Changing an environment label cannot make the demonstration identity/OTP flow production-ready.

## DigitalOcean preparation

`Dockerfile` builds and serves the frontend/API in a Node.js container. `compose.yaml` is a local, loopback-only demonstration using PostgreSQL 17 and persistent document/database volumes:

```sh
docker compose up --build
```

The Compose credentials are local demo defaults. Do not publicly expose this configuration. The Docker image itself has not been built in this session; the frontend and database paths were tested directly.

For a future private DigitalOcean UAT environment:

1. Run the image behind HTTPS and a private access layer while demo users exist. Do not expose the demo credentials or displayed OTP codes publicly.
2. Set `DATABASE_URL`, `DATABASE_TLS=true` and `DATABASE_CA_FILE` for managed PostgreSQL. Keep certificate verification enabled. Omit SSL query parameters from the URL when using the explicit SSL object, as described in the [node-postgres TLS documentation](https://node-postgres.com/features/ssl).
3. Mount persistent private storage at `DATA_DIR`; ephemeral containers lose uploaded documents. Multiple instances require shared storage and concurrency hardening.
4. Set the exact `APP_ORIGIN` and `COOKIE_SECURE=true` behind HTTPS. Keep provider keys in server secrets, outside frontend assets.
5. Confirm server, database, files, backups, logs and provider-processing locations against the intended lender/fintech arrangement.
6. Before real external use, add production identity/SMS, malware scanning, retention/deletion, backup/restore verification and formal migrations; complete a concurrency audit across staff and customer flows, provider UAT and policy approval.

No hosting account, domain, production database or deployment credentials were supplied. No infrastructure has been created or modified.

## Verification

- Production frontend build passed.
- Eighteen workflow tests pass on SQLite: role/tenant/customer boundaries, input scope, real file bytes/preview, per-account replacements, source invalidation, consent/OTP, review/self-approval, stale records, consolidation, signing, persistence, self-onboarding, concurrent/idempotent drafts and submissions, immutable receipts and returning customers.
- The same eighteen workflow tests passed against an isolated temporary PostgreSQL 17 instance; no existing database was touched.
- Browser checks covered login, queue, three-step application creation, case detail, financial tables, product filtering, manual-review findings, analyst submission and separate approver review. The final inspected page had no captured console errors.
- Customer OTP, consent, scoped requests, session resumption and the mobile portal layout were inspected. Browser automation's file chooser stalled. Multipart upload/preview/replacement were verified through API tests; browser file selection remains a manual acceptance check.
- Self-onboarding browser checks covered profile creation, business/party entry, ownership totals, bank-account registration, draft resumption after refresh, three product choices, review/confirmation and appearance in the staff queue. Desktop and mobile layouts were inspected; the mobile confirmation had no horizontal overflow at 390px. No real applicant data from the reference video was copied into test cases.
- Dependency installation reported zero known vulnerabilities at installation time; this is not a security audit.

The earlier specification remains the longer-term design baseline. Use [the implemented API reference](implemented-api.md) for runnable endpoints.
