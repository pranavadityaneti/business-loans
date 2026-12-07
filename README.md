# Kredence — business loan workspace

Working first draft, 24 November 2026. “Kredence” is a placeholder product brand; an administrator can change the workspace name, initials and accent colour.

A complete local frontend/backend journey around Kredy and the three supplied products: **GST Surrogate, Banking, and Income**. Includes persistent cases, sample data, real uploads, manual financial verification, draft lender comparisons, analyst recommendations and separate approver review. This is a demonstration build, not a production underwriting system.

Customers can also **self-onboard and apply** at `/apply/kredence`, using the supplied video as the UI reference. The customer journey and staff dashboard share the same application records.

## Run locally

Requires Node.js 24+ and npm.

```sh
npm ci
npm run build
npm start
```

Open **http://127.0.0.1:4100**. The login page lists the demo users; all use `Demo@2026`. Start as **Ananya Rao / Operations**. Use the sidebar user switcher for **Arjun Mehta / Credit analyst**, **Priya Shah / Approver**, Administrator and View only. Summit Finance is a separate workspace.

For live development, run `npm run dev` and open **http://127.0.0.1:5173**. It proxies `/v1` to port 4100. Do not run both launch commands simultaneously.

Cases persist in `.data/workspace.sqlite`; files persist in `.data/uploads/`. Both are excluded from source control, as is `.env`. Keep this demo bound to loopback: its login credentials and simulated OTP codes are deliberately visible.

## Try customer self-onboarding

Open **http://127.0.0.1:4100/apply/kredence** (or `/apply/summit` for the second workspace). The staff login and dashboard also have a customer-journey link.

1. Enter a test Indian mobile number and use the displayed demo OTP. No SMS is sent. Complete a contact profile and consent.
2. Choose a business type. Add business details, requested amount, your relationship/ownership and document-collection consent. Tick the fictional-sample option when testing with invented data.
3. Add partners, directors, relevant owners and guarantors. Ownership is declared; there is no invented 51% threshold or automatic PAN verification.
4. Register business accounts and upload real PDF/PNG/JPEG files. Only business and the applicant's own identity documents are available here; other people's documents require separate consent and upload links from the team.
5. Select Banking, GST Surrogate and/or Income, review the details and submit to the workspace. Missing documents remain visible and can be added later.
6. Download a confirmation and return to the same workspace with the same mobile number to resume drafts, track applications or create a separate application for another business.

Drafts appear in the staff queue as **Customer draft**; submission changes the stage to **Submitted for review**. Business/people details become read-only for the customer after submission; document requests remain accessible. Independently approved, current lender recommendations are shown without internal analyst notes. No rates, pre-approvals, bureau checks or lender submissions are invented.

The video is a visual reference, not a source of approved lending rules. Its company-discovery, netbanking, offer and pricing screens require confirmed provider contracts and policies. See [customer journey notes](docs/customer-self-onboarding.md).

## Try the journey

1. As Operations, create one business application, select products and add related people. Keep “synthetic test case” off for an actual applicant.
2. Register bank accounts. Record evidence of existing document consent, or create a customer link scoped to one contact and selected requests.
3. In the customer portal, enter the displayed **demo OTP**, consent and upload a file. No SMS is sent. Localhost links work only on the machine running the app.
4. Use PDF, PNG or JPEG files up to 10 MiB. The [synthetic sample PDF](samples/synthetic-upload-demo.pdf) is available for a safe trial. Uploads, previews and replacements use real saved bytes.
5. Switch to Credit analyst. Accept a source document; add financial inputs and verify them. Bank inputs must reference a statement assigned to that account. Replacing evidence marks affected verified inputs for re-verification.
6. Run **verified manual analysis**, or clearly labelled **sample analysis** on a synthetic case. Combined receipts/payments exclude entered confirmed own-account transfers; source account movements remain visible.
7. Evaluate the lender products. Inspect the checks and spreadsheet references. Unclear rules remain **Manual review**.
8. Prepare a lender/product shortlist with rationale and acknowledgement of unresolved rules. Switch to Approver to approve it for further lender review or return it for more information. This is not a loan sanction.

Case edits invalidate previous recommendations. Prior fact, analysis/evaluation and review snapshots remain available. An author cannot approve their own recommendation, even with both roles.

## Implemented

- Responsive React interface: queue, case overview, documents, financial charts, people/commercial bureau views, lender policies, review, history and branding.
- Express API: validation, signed-in sessions, server-side roles, tenant-scoped queries, versions and audit events.
- SQLite locally and a PostgreSQL adapter for DigitalOcean; both database paths tested.
- Four supported constitutions, ₹20 lakh cap, five roles and two isolated sample workspaces.
- All 96 lender/product references, with raw values and source cells preserved.
- Private file storage, signature/size checks, previews, per-request/account versions and source-linked manual figures.
- Expiring/revocable customer invitations, simulated OTP with attempt limits, consent and withdrawal.
- Customer-owned accounts, saved/resumable applications, declared ownership, real uploads, explicit submission, receipts and customer/staff handoff. Customer sessions cannot access staff APIs or another customer's cases.
- Kredy adapter methods for full-path HMAC signing, available analyses, gated order creation, upload, BSA start, status and results. Signing and charge gates tested with synthetic fixtures.
- TruLens adapter for PAN Basic and personal CIBIL Report, conservative response parsing, and staff-only local example controls in Integrations. Provider coverage is recorded separately from Kredy.

## Integration boundaries

**Kredy is not live-connected.** Sample analysis is our synthetic fixture, not an actual Kredy response. Dedicated UAT access, canonical signing vectors, response fixtures and provider-purpose consent must be validated before live processing. Adding keys alone does not enable real customer processing. Bureau and lender-decision contracts were absent from the supplied package.

**TruLens is not live-connected to the application.** Its authenticated portal returned a successful free PAN mock. The product now parses saved provider PAN/CIBIL examples, but these are not applicant checks. Its documentation conflicts on Basic versus Bearer authentication; dedicated test credentials, approved server IP, provider-purpose consent and complete bureau fixtures are still needed. The demo's HTTP routes never invoke the live adapter. See [TruLens integration review](docs/trulens-integration-review.md).

The draft collects document-collection consent only. It does not send SMS/email, pull bureau reports, place chargeable orders, contact lenders or produce approval probabilities. Real-case bureau views show missing evidence.

Financial views cover monthly credits/debits/balances, confirmed internal transfers, EMI input, GST comparisons where supplied and coverage. Daily ABB, lender-specific bank subsets, FOIR/DSCR/sector-margin sizing and automated GST/ITR extraction await confirmed definitions and schemas. The complete source policy remains inspectable.

## Verification

```sh
npm test
npm run build
```

All 26 tests pass on SQLite, and the frontend build passes. The original 18 workflow tests also passed on PostgreSQL. Coverage includes authorization/isolation, scope limits, file bytes/preview/replacement, two-account handling, source invalidation, OTP/consent, independent products, manual review, self-approval, stale recommendations, snapshots, consolidation, signing, persistence, customer self-onboarding and TruLens request/response handling. See [implementation notes](docs/first-draft-implementation.md) and [TruLens notes](docs/trulens-integration-review.md) for verification limits.

## References

- [Implementation and deployment notes](docs/first-draft-implementation.md)
- [Implemented API reference](docs/implemented-api.md)
- [Product specification](docs/product-specification.md) — design baseline, including future production requirements.
- [Original backend outline](docs/backend-api-outline.md) — proposed long-term contracts, not the runnable route list.
- [Kredy integration review](docs/kredy-integration-review.md)
- [TruLens integration review](docs/trulens-integration-review.md)
- [Supplied policy review](docs/lender-policy-workbook-review.md)
- [Preserved workbook](reference/policies/lender-policies-received-2026-11-24.xlsx) and [draft policy data](reference/policies/lender-policy-reference-2026-11-24.json)
- [Public lender research](docs/lender-research.md) — separate context; never automatically overrides supplied policies.
