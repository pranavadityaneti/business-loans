# Customer self-onboarding

Implemented 24 November 2026, using the 85-second WhatsApp video supplied by the user as a visual reference. The original file was inspected locally; its identities and documents were not copied into the application.

## Journey

`/apply/kredence` and `/apply/summit` serve each workspace's branding. A customer signs in with a simulated mobile OTP, gives profile consent, then chooses one of the four supported business types. Their own saved application cards appear on subsequent visits. Other businesses associated with a PAN are not discovered or exposed.

The guided application has five steps:

1. **Business:** declared identity, GSTIN/PAN if supplied, vintage, activity, requested amount up to ₹20 lakh, applicant relationship, declared ownership and collection consent.
2. **People:** partners/directors, selected owners and guarantors, with separate status. The ownership bar shows declared percentages only. Total ownership cannot exceed 100%; no minimum coverage rule is inferred.
3. **Documents:** registered business accounts, request-scoped real files, versions, preview, outstanding items and consent withdrawal. Other people's identity evidence requires their separate upload link/consent. Bank linking is visibly unavailable pending UAT.
4. **Products:** independent Banking, GST Surrogate and Income choices, with evidence descriptions and no fabricated offer terms.
5. **Review:** business/people/document/product summary, three explicit acknowledgements and submission to the internal team. Customers may submit with outstanding documents and add them later.

The confirmation contains an application reference, downloadable text receipt and next steps. It makes no claim that email/SMS was sent or that a lender received/approved the case. Business/person corrections after submission go through staff. Current lender/product candidates appear only after independent internal approval; changes to the case make the old recommendation unavailable.

## Reference adaptations

| Video pattern | Implemented behaviour |
| --- | --- |
| PAN-only entry | Mobile OTP first; PAN remains a declared profile/business field. |
| Associated company cards | Cards show only this customer's saved applications; discovery awaits a provider contract. |
| Verified stakeholders and 51% bar | Declared ownership and pending verification; no unsupported 51% rule. |
| Bank connection or upload | Working local uploads, with bank connection explicitly pending. |
| Pre-approved offers, rates and higher limits | Three separate assessment-product cards; ₹20 lakh cap retained. |
| Lender selection / success | Internal review submission and receipt; lender recommendations follow approver review. |

## Implementation and verification

Customer records are separate from staff memberships. Workspace/customer ownership is enforced by database relationships and server checks. Tokens are hashed, challenge attempts limited and successful OTP sessions rotated. Customer application changes use transactions/version checks; repeated creation keys and submission retries do not duplicate cases.

Eighteen workflow tests pass on SQLite and PostgreSQL, including isolation, session expiry, consent, real file bytes, separate personal-document scope, concurrent draft creation/submission, frozen receipts, review visibility and returning customers. Browser checks covered the guided journey and the resulting staff-queue entry, with desktop and mobile layout inspection. File selection through browser automation remains unverified after an earlier file-picker automation failure; real multipart uploads and previews are covered by API tests.

This remains a local demo. Production identity/SMS, company/PAN verification, provider extraction, commercial/personal bureau contracts, bank linking, approved lender rules, scanning and deployment hardening remain pending. No external deployment or live Kredy call was performed.

![Assessment-product choices](screenshots/customer-products.jpg)
