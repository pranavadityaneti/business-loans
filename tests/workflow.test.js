import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { createApp } from "../server/app.js";
import { openDatabase } from "../server/db.js";
import { consolidate } from "../server/analysis.js";
import { fixtureFinance } from "../server/seed.js";
import { policies, evaluate } from "../server/policies.js";
import { signRequest, KredyClient } from "../server/kredy.js";
import { createHash, createHmac, randomUUID } from "node:crypto";

let service, dir, ops, analyst, approver, viewer, other, admin;
const samplePdf = Buffer.from(
  "%PDF-1.4\n1 0 obj <</Type /Catalog>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF",
);
const body = {
  name: "Workflow Test Business",
  constitution: "LLP",
  amount: 1000000,
  city: "Bengaluru",
  sector: "services",
  vintageMonths: 48,
  businessPan: "",
  gstin: "",
  products: ["GST Surrogate", "Banking", "Income"],
  synthetic: false,
  parties: [
    { name: "Test Director", role: "Director", mobile: "9000000009", pan: "" },
  ],
};
async function login(email) {
  const a = request.agent(service.app);
  await a
    .post("/v1/auth/login")
    .send({ email, password: "Demo@2026" })
    .expect(200);
  return a;
}
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "business-loans-tests-"));
  const db = await openDatabase({
    dataDir: dir,
    databaseUrl: process.env.TEST_DATABASE_URL || "",
  });
  service = await createApp({ dataDir: dir, db });
  ops = await login("operations@kredence.demo");
  analyst = await login("analyst@kredence.demo");
  approver = await login("approver@kredence.demo");
  viewer = await login("viewer@kredence.demo");
  other = await login("operations@summit.demo");
  admin = await login("admin@kredence.demo");
});
after(async () => {
  await service?.close();
  await rm(dir, { recursive: true, force: true });
});

test("authentication, role boundaries, origin checks and workspace isolation", async () => {
  await request(service.app).get("/v1/applications").expect(401);
  await ops
    .post("/v1/applications")
    .set("Origin", "https://untrusted.example")
    .send(body)
    .expect(403);
  await viewer.post("/v1/applications").send(body).expect(403);
  await ops.post("/v1/applications/app_aarav/evaluations").send({}).expect(403);
  await admin
    .post("/v1/applications/app_aarav/evaluations")
    .send({})
    .expect(403);
  await analyst.post("/v1/applications").send(body).expect(403);
  const foreign = await other.get("/v1/applications").expect(200);
  assert.equal(foreign.body.length, 1);
  assert.equal(foreign.body[0].id, "app_summit");
  await other.get("/v1/applications/app_aarav").expect(404);
  await ops.get("/v1/applications/app_summit").expect(404);
  const own = await viewer.get("/v1/applications").expect(200);
  assert.equal(own.body.length, 4);
});

test("business scope validation rejects oversized loans and excluded constitutions", async () => {
  await ops
    .post("/v1/applications")
    .send({ ...body, amount: 2000001 })
    .expect(400);
  await ops
    .post("/v1/applications")
    .send({ ...body, constitution: "Trust" })
    .expect(400);
  await ops
    .post("/v1/applications")
    .send({ ...body, parties: [] })
    .expect(400);
  await ops
    .post("/v1/applications")
    .send({ ...body, products: ["Banking", "Banking"] })
    .expect(400);
  const { body: created } = await ops
    .post("/v1/applications")
    .send(body)
    .expect(201);
  await ops
    .patch(`/v1/applications/${created.id}`)
    .send({ version: created.version, amount: 900000 })
    .expect(200);
  await ops
    .patch(`/v1/applications/${created.id}`)
    .send({ version: created.version, amount: 800000 })
    .expect(409);
  const extraRequest = {
    label: "Lender clarification",
    type: "other",
    subjectId: "business",
    period: "Current assessment",
  };
  await ops
    .post(`/v1/applications/${created.id}/document-requests`)
    .send({ ...extraRequest, subjectId: "unrelated-person" })
    .expect(400);
  await ops
    .post(`/v1/applications/${created.id}/document-requests`)
    .send(extraRequest)
    .expect(201);
});

test("real file upload, preview, replacement, verification and manual financial analysis", async () => {
  const { body: c } = await ops.post("/v1/applications").send(body).expect(201);
  const account = (
    await ops
      .post(`/v1/applications/${c.id}/bank-accounts`)
      .send({ bank: "Example Bank", last4: "1234" })
      .expect(200)
  ).body;
  const req = c.requests.find((r) => r.type === "bank_statement");
  await ops
    .post(`/v1/applications/${c.id}/documents`)
    .field("requestId", req.id)
    .field("accountId", account.id)
    .attach("file", samplePdf, "test.pdf")
    .expect(409);
  await ops
    .post(`/v1/applications/${c.id}/consents`)
    .send({
      subjectId: "business",
      evidence: "Test-only applicant authorization reference",
      accepted: true,
    })
    .expect(201);
  await ops
    .post(`/v1/applications/${c.id}/documents`)
    .field("requestId", req.id)
    .field("accountId", account.id)
    .attach("file", Buffer.from("<script>alert(1)</script>"), {
      filename: "fake.pdf",
      contentType: "application/pdf",
    })
    .expect(415);
  const uploaded = (
    await ops
      .post(`/v1/applications/${c.id}/documents`)
      .field("requestId", req.id)
      .field("accountId", account.id)
      .attach("file", samplePdf, "test.pdf")
      .expect(201)
  ).body;
  assert.equal(uploaded.storageKey, undefined);
  assert.equal(uploaded.version, 1);
  const preview = await ops
    .get(`/v1/documents/${uploaded.id}/preview`)
    .expect(200);
  assert.equal(preview.headers["content-type"], "application/pdf");
  assert.match(preview.headers["content-security-policy"], /sandbox/);
  await other.get(`/v1/documents/${uploaded.id}/preview`).expect(404);
  await viewer
    .post(`/v1/documents/${uploaded.id}/review`)
    .send({ status: "Accepted", note: "Reviewed in test" })
    .expect(403);
  const replaced = (
    await ops
      .post(`/v1/applications/${c.id}/documents`)
      .field("requestId", req.id)
      .field("accountId", account.id)
      .attach("file", samplePdf, "replacement.pdf")
      .expect(201)
  ).body;
  assert.equal(replaced.version, 2);
  await analyst
    .post(`/v1/documents/${uploaded.id}/review`)
    .send({ status: "Accepted", note: "Reviewed old file" })
    .expect(409);
  const factBody = {
    type: "bankMonth",
    accountId: account.id,
    period: "2026-10",
    documentId: replaced.id,
    credits: 500000,
    debits: 300000,
    balance: 150000,
    internalCredits: 0,
    internalDebits: 0,
    note: "Manually reconciled monthly totals",
  };
  await ops.post(`/v1/applications/${c.id}/facts`).send(factBody).expect(201);
  let updated = (await analyst.get(`/v1/applications/${c.id}`)).body;
  const fact = Object.values(updated.facts)[0];
  await analyst
    .post(`/v1/applications/${c.id}/facts/${fact.id}/review`)
    .send({ decision: "verified" })
    .expect(409);
  await analyst
    .post(`/v1/documents/${replaced.id}/review`)
    .send({ status: "Accepted", note: "Identity and period checked" })
    .expect(200);
  await analyst
    .post(`/v1/applications/${c.id}/facts/${fact.id}/review`)
    .send({ decision: "verified" })
    .expect(200);
  await analyst
    .post(`/v1/applications/${c.id}/analyses`)
    .send({ mode: "sample" })
    .expect(409);
  const analysis = (
    await analyst
      .post(`/v1/applications/${c.id}/analyses`)
      .send({ mode: "manual" })
      .expect(201)
  ).body;
  assert.equal(analysis.source, "manual_verified");
  assert.equal(analysis.summary.totalCredits, 500000);
  assert.equal(analysis.summary.totalDebits, 300000);
  assert.equal(analysis.trend[0].gstSales, null);
  assert.equal(
    analysis.evidenceSnapshot.facts[`bank:${account.id}:2026-10`].documentId,
    replaced.id,
  );
  await ops
    .post(`/v1/applications/${c.id}/facts`)
    .send({ ...factBody, credits: 600000 })
    .expect(201);
  updated = (await analyst.get(`/v1/applications/${c.id}`)).body;
  assert.equal(updated.factHistory.length, 1);
  assert.equal(updated.factHistory[0].credits, 500000);
  assert.equal(updated.facts[`bank:${account.id}:2026-10`].status, "proposed");
  await analyst
    .post(`/v1/applications/${c.id}/analyses`)
    .send({ mode: "manual" })
    .expect(409);
  await analyst
    .post(`/v1/applications/${c.id}/provider-jobs`)
    .send({ operation: "available_analyses" })
    .expect(409);
});

test("customer OTP, consent, scoped requests, real uploads, withdrawal and revocation", async () => {
  const c = (await ops.get("/v1/applications/app_aarav")).body;
  const allowed = c.requests
    .filter(
      (r) => r.subjectId === "business" || r.subjectId === c.parties[0].id,
    )
    .map((r) => r.id);
  const forbidden = c.requests.find((r) => r.subjectId === c.parties[1].id).id;
  await ops
    .post(`/v1/applications/${c.id}/invitations`)
    .send({ partyId: c.parties[0].id, requestIds: [forbidden] })
    .expect(400);
  const invite = (
    await ops
      .post(`/v1/applications/${c.id}/invitations`)
      .send({
        partyId: c.parties[0].id,
        requestIds: allowed,
        includeBusiness: true,
      })
      .expect(201)
  ).body;
  const portal = request.agent(service.app);
  const exchange = (
    await portal
      .post("/v1/portal/exchange")
      .send({ token: invite.url.split("#")[1] })
      .expect(200)
  ).body;
  assert.equal(exchange.businessName, undefined);
  assert.equal(exchange.maskedMobile, "••••••0001");
  await portal.get("/v1/portal/requests").expect(403);
  await portal.post("/v1/portal/consent").send({ accepted: true }).expect(403);
  const otp = (await portal.post("/v1/portal/otp").send({}).expect(200)).body
    .demoCode;
  await portal
    .post("/v1/portal/otp/verify")
    .send({ code: "000000" })
    .expect(400);
  await portal.post("/v1/portal/otp/verify").send({ code: otp }).expect(200);
  await portal.get("/v1/portal/requests").expect(403);
  await portal.post("/v1/portal/consent").send({ accepted: true }).expect(200);
  const requests = (await portal.get("/v1/portal/requests").expect(200)).body;
  assert.equal(requests.requests.length, 4);
  assert.ok(!requests.requests.some((r) => r.id === forbidden));
  assert.equal(requests.parties, undefined);
  const session = (await portal.get("/v1/portal/session").expect(200)).body;
  assert.equal(session.verified, true);
  assert.equal(session.consented, true);
  await portal
    .post("/v1/portal/documents")
    .field("requestId", forbidden)
    .attach("file", samplePdf, "test.pdf")
    .expect(403);
  const bankReq = c.requests.find((r) => r.type === "bank_statement").id;
  await portal
    .post("/v1/portal/documents")
    .field("requestId", bankReq)
    .field("accountId", c.bankAccounts[0].id)
    .attach("file", samplePdf, "portal-statement.pdf")
    .expect(201);
  await portal.get("/v1/applications").expect(401);
  await portal.post("/v1/portal/consent/withdraw").send({}).expect(200);
  await portal.get("/v1/portal/requests").expect(403);
  await portal
    .post("/v1/portal/documents")
    .field("requestId", bankReq)
    .field("accountId", c.bankAccounts[0].id)
    .attach("file", samplePdf, "test.pdf")
    .expect(403);
  await ops.post(`/v1/invitations/${invite.id}/revoke`).send({}).expect(200);
  await portal.get("/v1/portal/session").expect(401);
  await request(service.app)
    .post("/v1/portal/exchange")
    .send({ token: invite.url.split("#")[1] })
    .expect(404);
});

test("statements version per account and replacements invalidate only their own verified inputs", async () => {
  const c = (
    await ops
      .post("/v1/applications")
      .send({ ...body, name: "Two-account evidence test" })
      .expect(201)
  ).body;
  const accounts = [];
  for (const last4 of ["1111", "2222"])
    accounts.push(
      (
        await ops
          .post(`/v1/applications/${c.id}/bank-accounts`)
          .send({ bank: "Test Bank", last4 })
          .expect(200)
      ).body,
    );
  await ops
    .post(`/v1/applications/${c.id}/consents`)
    .send({
      subjectId: "business",
      evidence: "Synthetic test consent record for account verification",
      accepted: true,
    })
    .expect(201);
  const req = c.requests.find((r) => r.type === "bank_statement");
  const docs = [];
  for (const a of accounts) {
    const d = (
      await ops
        .post(`/v1/applications/${c.id}/documents`)
        .field("requestId", req.id)
        .field("accountId", a.id)
        .attach("file", samplePdf, `${a.last4}.pdf`)
        .expect(201)
    ).body;
    assert.equal(d.version, 1);
    docs.push(d);
    await analyst
      .post(`/v1/documents/${d.id}/review`)
      .send({
        status: "Accepted",
        note: "Synthetic evidence accepted for test",
      })
      .expect(200);
  }
  let saved = (await analyst.get(`/v1/applications/${c.id}`)).body;
  assert.equal(saved.requests.find((r) => r.id === req.id).status, "accepted");
  await ops
    .post(`/v1/applications/${c.id}/facts`)
    .send({
      type: "bankMonth",
      period: "2026-10",
      accountId: accounts[1].id,
      documentId: docs[0].id,
      credits: 100,
      debits: 50,
      balance: 40,
    })
    .expect(400);
  for (let i = 0; i < 2; i++) {
    await ops
      .post(`/v1/applications/${c.id}/facts`)
      .send({
        type: "bankMonth",
        period: "2026-10",
        accountId: accounts[i].id,
        documentId: docs[i].id,
        credits: 100,
        debits: 50,
        balance: 40,
      })
      .expect(201);
    saved = (await analyst.get(`/v1/applications/${c.id}`)).body;
    await analyst
      .post(
        `/v1/applications/${c.id}/facts/${saved.facts[`bank:${accounts[i].id}:2026-10`].id}/review`,
      )
      .send({ decision: "verified" })
      .expect(200);
  }
  const replaced = (
    await ops
      .post(`/v1/applications/${c.id}/documents`)
      .field("requestId", req.id)
      .field("accountId", accounts[0].id)
      .attach("file", samplePdf, "updated.pdf")
      .expect(201)
  ).body;
  assert.equal(replaced.version, 2);
  saved = (await analyst.get(`/v1/applications/${c.id}`)).body;
  assert.equal(
    saved.facts[`bank:${accounts[0].id}:2026-10`].status,
    "needs_reverification",
  );
  assert.equal(
    saved.facts[`bank:${accounts[1].id}:2026-10`].status,
    "verified",
  );
  await analyst
    .post(
      `/v1/applications/${c.id}/facts/${saved.facts[`bank:${accounts[0].id}:2026-10`].id}/review`,
    )
    .send({ decision: "verified" })
    .expect(409);
  const result = (
    await analyst
      .post(`/v1/applications/${c.id}/analyses`)
      .send({ mode: "manual" })
      .expect(201)
  ).body;
  assert.equal(result.summary.accountCount, 1);
  assert.match(result.coverage, /1 of 2/);
  assert.equal(result.summary.totalCredits, 100);
  await analyst
    .post(`/v1/documents/${replaced.id}/review`)
    .send({ status: "Accepted", note: "Updated source reviewed" })
    .expect(200);
  await ops
    .post(`/v1/applications/${c.id}/bank-accounts`)
    .send({ bank: "Third Bank", last4: "9988" })
    .expect(200);
  saved = (await analyst.get(`/v1/applications/${c.id}`)).body;
  assert.equal(
    saved.requests.find((r) => r.id === req.id).status,
    "outstanding",
  );
});

test("three products remain independent; ambiguous DPD and score rules never pass automatically", () => {
  assert.equal(policies.length, 96);
  assert.deepEqual(
    ["GST Surrogate", "Banking", "Income"].map(
      (p) => policies.filter((x) => x.product === p).length,
    ),
    [31, 34, 31],
  );
  const results = evaluate({ ...body, amount: 1800000, vintageMonths: 29 });
  assert.equal(results.length, 96);
  assert.equal(
    results.filter(
      (r) => r.lender === "NEOGROWTH" && r.status === "Outside amount scope",
    ).length,
    3,
  );
  const ashv = results.filter((r) => r.lender === "ASHV");
  assert.equal(
    ashv
      .find((r) => r.product === "Banking")
      .checks.find((c) => c.label === "Business vintage").outcome,
    "MATCH",
  );
  assert.equal(
    ashv
      .find((r) => r.product === "Income")
      .checks.find((c) => c.label === "Business vintage").outcome,
    "MISMATCH",
  );
  assert.ok(
    results.every((r) =>
      r.checks
        .filter((c) => c.label.startsWith("Repayment"))
        .every((c) => c.outcome === "MANUAL_REVIEW"),
    ),
  );
  const vintage = policies.find(
    (r) => r.lender === "INDUSIND BANK" && r.product === "GST Surrogate",
  );
  assert.equal(vintage.quantities.business_vintage_months.value, 34);
  const yes = policies.find(
    (r) => r.lender === "YES BANK" && r.product === "GST Surrogate",
  );
  assert.equal(yes.raw.bto.raw, 805);
  assert.equal(yes.quantities.percentage_values.bto, undefined);
});

test("recommendation ties to evidence, separate approver and stale changes block review", async () => {
  await analyst
    .post("/v1/applications/app_aarav/analyses")
    .send({ mode: "sample" })
    .expect(201);
  const e = (
    await analyst
      .post("/v1/applications/app_aarav/evaluations")
      .send({})
      .expect(201)
  ).body;
  assert.equal(e.approvalProbability, null);
  const candidate = e.results.find(
    (r) => r.lender === "HDFC BANK" && r.product === "Banking",
  );
  const recommendation = (
    await analyst
      .post("/v1/applications/app_aarav/recommendations")
      .send({
        evaluationId: e.id,
        policyIds: [candidate.policyId],
        rationale:
          "Synthetic demonstration: pursue further review after confirming lender definitions and missing evidence.",
        acknowledgedManualReview: true,
      })
      .expect(201)
  ).body;
  await analyst
    .post(`/v1/recommendations/${recommendation.id}/review`)
    .send({
      decision: "Approved for lender review",
      note: "Reviewed the source-backed demonstration.",
    })
    .expect(403);
  const analystRow = await service.db.get(
    "SELECT id,data FROM users WHERE email=?",
    ["analyst@kredence.demo"],
  );
  const originalUser = JSON.parse(analystRow.data);
  await service.db.run("UPDATE users SET data=? WHERE id=?", [
    JSON.stringify({ ...originalUser, roles: ["credit_analyst", "approver"] }),
    analystRow.id,
  ]);
  const selfReview = await analyst
    .post(`/v1/recommendations/${recommendation.id}/review`)
    .send({
      decision: "Approved for lender review",
      note: "A dual-role author must still not self-approve.",
    })
    .expect(403);
  assert.match(selfReview.body.error, /different approver/);
  await service.db.run("UPDATE users SET data=? WHERE id=?", [
    analystRow.data,
    analystRow.id,
  ]);
  const approved = (
    await approver
      .post(`/v1/recommendations/${recommendation.id}/review`)
      .send({
        decision: "Approved for lender review",
        note: "Synthetic case reviewed; unresolved policy definitions remain conditions.",
      })
      .expect(200)
  ).body;
  assert.equal(approved.recommendationId, recommendation.id);
  await ops
    .post("/v1/applications/app_aarav/bank-accounts")
    .send({ bank: "Another Test Bank", last4: "7890" })
    .expect(200);
  await analyst
    .post("/v1/applications/app_aarav/recommendations")
    .send({
      evaluationId: e.id,
      policyIds: [candidate.policyId],
      rationale: "This stale evaluation should not be accepted by the server.",
      acknowledgedManualReview: true,
    })
    .expect(409);
  await approver
    .post(`/v1/recommendations/${recommendation.id}/review`)
    .send({
      decision: "Approved for lender review",
      note: "Trying to approve a stale case should fail.",
    })
    .expect(409);
  const records = (await analyst.get("/v1/applications/app_aarav")).body
    .artifacts;
  assert.ok(records.find((r) => r.id === e.id).evidenceSnapshot);
  assert.ok(records.find((r) => r.id === recommendation.id));
});

test("consolidation removes own-account transfers without deleting ledger movements", () => {
  const f = fixtureFinance();
  const result = consolidate(f);
  const gross = f.accounts
    .flatMap((a) => a.months)
    .reduce((s, r) => s + r.credits, 0);
  assert.equal(result.summary.internalTransfers, 600000);
  assert.equal(result.summary.totalCredits, gross - 600000);
  assert.equal(result.accounts[0].months[0].credits, 1280000);
  assert.equal(result.trend.length, 6);
  const manual = consolidate({
    accounts: [
      {
        months: [
          { month: "2026-11", credits: 20, debits: 10, balance: 9 },
          { month: "2026-10", credits: 30, debits: 20, balance: 8 },
        ],
      },
    ],
    gstByMonth: { "2026-10": 27 },
  });
  assert.equal(manual.trend[0].month, "2026-10");
  assert.equal(manual.trend[0].gstSales, 27);
  assert.equal(manual.trend[1].gstSales, null);
});

test("Kredy signs resolved mount path, query and exact body, and does not follow redirects or retry charges", async () => {
  const bytes = JSON.stringify({
    employee_email: "uat@example.test",
    analyses: ["BSA"],
  });
  const timestamp = "1795500000000";
  const url =
    "https://uat.example.test/api/external/v1/analyses?sections=summary";
  const digest = createHash("sha256").update(bytes).digest("hex");
  const expected = createHmac("sha256", "test-secret")
    .update(
      `${timestamp}\nPOST\n/api/external/v1/analyses?sections=summary\n${digest}`,
    )
    .digest("hex");
  const headers = signRequest({
    url,
    method: "POST",
    bytes,
    key: "test-key",
    secret: "test-secret",
    timestamp,
  });
  assert.equal(headers["X-API-Signature"], expected);
  const multipart = signRequest({
    url,
    method: "POST",
    fileDigests: ["first", "second"],
    key: "test-key",
    secret: "test-secret",
    timestamp,
  });
  assert.equal(multipart["X-Content-Sha256"], "first,second");
  let calls = 0;
  const fake = async (u, options) => {
    calls++;
    assert.equal(options.redirect, "error");
    assert.equal(options.headers["Idempotency-Key"], "stable-operation");
    return {
      ok: true,
      status: 200,
      json: async () => ({ request_id: "request-test", ko_id: "order-test" }),
    };
  };
  const client = new KredyClient(
    {
      enabled: true,
      environment: "uat",
      baseUrl: "https://uat.example.test/api/external/v1",
      key: "test-key",
      secret: "test-secret",
      clientId: 19,
      allowChargeable: true,
    },
    fake,
  );
  await client.createOrder({
    gstin: "29ABCDE1234F1Z5",
    codes: ["BSA"],
    employeeEmail: "uat@example.test",
    operationId: "stable-operation",
  });
  assert.equal(calls, 1);
  const off = new KredyClient({ enabled: false }, fake);
  await assert.rejects(() => off.available("test"), /not configured/);
  assert.equal(calls, 1);
  const gated = new KredyClient(
    {
      enabled: true,
      environment: "uat",
      baseUrl: "https://uat.example.test",
      key: "test-key",
      secret: "test-secret",
    },
    fake,
  );
  await assert.rejects(() => gated.createOrder({}), /Chargeable/);
  assert.equal(calls, 1);
});

test("TruLens examples require staff permissions, reject applicant data and never alter case facts", async () => {
  await request(service.app).get("/v1/integrations/trulens").expect(401);
  const status = (await viewer.get("/v1/integrations/trulens").expect(200))
    .body;
  assert.equal(status.liveProcessing, false);
  assert.equal(status.localExamplesAvailable, true);
  const beforeCase = (
    await analyst.get("/v1/applications/app_aarav").expect(200)
  ).body;
  const path = "/v1/integrations/trulens/examples";
  for (const a of [viewer, ops])
    await a.post(path).send({ slug: "pan-basic" }).expect(403);
  await admin
    .post(path)
    .set("Origin", "https://untrusted.example")
    .send({ slug: "pan-basic" })
    .expect(403);
  for (const payload of [
    { slug: "pan-basic", id_number: "ABCDE1234F" },
    { slug: "pan-basic", mode: "live" },
    { slug: "pan-basic", applicationId: "app_aarav" },
    { slug: "itr-analysis" },
  ])
    await admin.post(path).send(payload).expect(400);
  const pan = (await admin.post(path).send({ slug: "pan-basic" }).expect(200))
    .body;
  assert.equal(pan.networkCallMade, false);
  assert.equal(pan.appliedToApplication, false);
  assert.equal(pan.normalized.panMatched, true);
  const cibil = (
    await analyst.post(path).send({ slug: "cibil-report" }).expect(200)
  ).body;
  assert.equal(cibil.normalized.dpdInstances, null);
  assert.equal(cibil.normalized.score, 731);
  assert.equal(cibil.normalized.verifiedForLending, false);
  await approver.post(path).send({ slug: "pan-basic" }).expect(200);
  const afterCase = (
    await analyst.get("/v1/applications/app_aarav").expect(200)
  ).body;
  assert.deepEqual(afterCase, beforeCase);
  const audits = await service.db.all(
    "SELECT tenant_id,application_id,detail FROM audits WHERE action=?",
    ["TruLens example reviewed"],
  );
  assert.equal(audits.length, 3);
  assert.ok(
    audits.every(
      (event) =>
        event.tenant_id === "kredence" &&
        event.application_id === null &&
        event.detail.includes("no network request"),
    ),
  );
});

test("saved records survive a new database connection", async () => {
  const check = await openDatabase({
    dataDir: dir,
    databaseUrl: process.env.TEST_DATABASE_URL || "",
  });
  const row = await check.get(
    "SELECT id FROM applications WHERE tenant_id=? AND id=?",
    ["kredence", "app_aarav"],
  );
  assert.equal(row.id, "app_aarav");
  await check.close();
});

const customerBase = "/v1/customer/kredence";
let customer, secondCustomer, summitCustomer;
const customerDraft = (overrides = {}) => ({
  ...body,
  name: "Synthetic Customer Components LLP",
  synthetic: true,
  role: "Partner",
  shareholding: 30,
  consent: true,
  clientKey: randomUUID(),
  ...overrides,
});
async function customerLogin(phone, workspace = "kredence") {
  const agent = request.agent(service.app);
  const challenge = await agent
    .post(`/v1/customer/${workspace}/auth/otp`)
    .send({ mobile: phone })
    .expect(200);
  await agent
    .post(`/v1/customer/${workspace}/auth/verify`)
    .send({ code: challenge.body.demoCode })
    .expect(200);
  return agent;
}
async function createCustomerDraft(overrides = {}) {
  return (
    await customer
      .post(`${customerBase}/applications`)
      .send(customerDraft(overrides))
      .expect(201)
  ).body;
}
async function customerCase(c) {
  return (
    await customer.get(`${customerBase}/applications/${c.id}`).expect(200)
  ).body;
}

test("self-onboarding uses scoped OTP sessions, rotates tokens and requires a consented profile", async () => {
  const config = await request(service.app)
    .get(`${customerBase}/config`)
    .expect(200);
  assert.equal(config.body.workspace.name, "Kredence");
  assert.equal(config.body.maxAmount, 2000000);
  await request(service.app).get("/v1/customer/missing/config").expect(404);
  await request(service.app)
    .post(`${customerBase}/auth/otp`)
    .set("Origin", "https://untrusted.example")
    .send({ mobile: "9000000011" })
    .expect(403);
  customer = request.agent(service.app);
  await customer.get(`${customerBase}/applications`).expect(401);
  const challenge = await customer
    .post(`${customerBase}/auth/otp`)
    .send({ mobile: "9000000011" })
    .expect(200);
  const challengeCookie = challenge.headers["set-cookie"][0].split(";")[0];
  assert.match(challenge.headers["set-cookie"][0], /HttpOnly/);
  assert.match(challenge.headers["set-cookie"][0], /SameSite=Strict/);
  await customer.get(`${customerBase}/applications`).expect(401);
  await customer
    .post(`${customerBase}/auth/verify`)
    .send({ code: "000000" })
    .expect(400);
  const verified = await customer
    .post(`${customerBase}/auth/verify`)
    .send({ code: challenge.body.demoCode })
    .expect(200);
  assert.notEqual(
    verified.headers["set-cookie"][0].split(";")[0],
    challengeCookie,
  );
  await request(service.app)
    .post(`${customerBase}/auth/verify`)
    .set("Cookie", challengeCookie)
    .send({ code: challenge.body.demoCode })
    .expect(401);
  await customer
    .post(`${customerBase}/applications`)
    .send(customerDraft())
    .expect(409);
  await customer
    .put(`${customerBase}/profile`)
    .send({ name: "Sample Applicant", pan: "", accepted: false })
    .expect(400);
  await customer
    .put(`${customerBase}/profile`)
    .send({ name: "Sample Applicant", pan: "", accepted: true })
    .expect(200);
  assert.equal(
    (await customer.get(`${customerBase}/session`)).body.customer
      .profileComplete,
    true,
  );
  await customer.get("/v1/me").expect(401);
  await customer.get("/v1/members").expect(401);
});

test("customer drafts are owned, workspace-isolated and idempotent under concurrent creation", async () => {
  secondCustomer = await customerLogin("9000000022");
  summitCustomer = await customerLogin("9000000011", "summit");
  await customer
    .post(`${customerBase}/applications`)
    .send(customerDraft({ amount: 2000001 }))
    .expect(400);
  await customer
    .post(`${customerBase}/applications`)
    .send(customerDraft({ constitution: "Trust" }))
    .expect(400);
  await customer
    .post(`${customerBase}/applications`)
    .send(customerDraft({ shareholding: 101 }))
    .expect(400);
  const b = customerDraft();
  const [a, duplicate] = await Promise.all([
    customer.post(`${customerBase}/applications`).send(b),
    customer.post(`${customerBase}/applications`).send(b),
  ]);
  assert.equal(a.status, 201);
  assert.equal(duplicate.status, 201);
  assert.equal(a.body.id, duplicate.body.id);
  const c = a.body;
  const mapping = await service.db.all(
    "SELECT * FROM customer_applications WHERE application_id=?",
    [c.id],
  );
  assert.equal(mapping.length, 1);
  await secondCustomer.get(`${customerBase}/applications/${c.id}`).expect(404);
  await summitCustomer
    .get(`/v1/customer/summit/applications/${c.id}`)
    .expect(404);
  await summitCustomer.get(`${customerBase}/applications`).expect(401);
  await customer.get(`${customerBase}/applications/app_aarav`).expect(404);
  assert.equal(
    (await secondCustomer.get(`${customerBase}/applications`)).body.length,
    0,
  );
  assert.equal(
    (await summitCustomer.get("/v1/customer/summit/applications")).body.length,
    0,
  );
  const list = await ops.get("/v1/applications").expect(200);
  assert.equal(list.body.find((x) => x.id === c.id).stage, "Customer draft");
  assert.equal(c.facts, undefined);
  assert.equal(c.audit, undefined);
  assert.equal(c.customer, undefined);
  assert.ok(c.parties.every((p) => p.verificationStatus === "Pending review"));
  const saved = await createCustomerDraft({ name: "Separate Company LLP" });
  assert.notEqual(saved.id, c.id);
  const changes = await Promise.all([
    customer
      .patch(`${customerBase}/applications/${saved.id}`)
      .send({ version: saved.version, amount: 800000 }),
    customer
      .patch(`${customerBase}/applications/${saved.id}`)
      .send({ version: saved.version, amount: 900000 }),
  ]);
  assert.deepEqual(changes.map((r) => r.status).sort(), [200, 409]);
});

test("declared ownership has no invented 51 percent threshold; failed mutations roll back", async () => {
  let c = await createCustomerDraft();
  const related = {
    name: "Sample Partner",
    mobile: "9000000033",
    pan: "",
    role: "Partner",
    shareholding: 71,
  };
  await customer
    .post(`${customerBase}/applications/${c.id}/parties`)
    .send({ ...related, version: c.version })
    .expect(400);
  let unchanged = await customerCase(c);
  assert.equal(unchanged.version, c.version);
  assert.equal(unchanged.parties.length, 1);
  c = (
    await customer
      .post(`${customerBase}/applications/${c.id}/parties`)
      .send({ ...related, shareholding: 20, version: c.version })
      .expect(201)
  ).body;
  assert.equal(
    c.parties.reduce((n, p) => n + p.shareholding, 0),
    50,
  );
  const partner = c.parties.find((p) => p.id !== c.customerPartyId);
  c = (
    await customer
      .patch(`${customerBase}/applications/${c.id}/parties/${partner.id}`)
      .send({
        ...related,
        name: "Updated Sample Partner",
        shareholding: 20,
        version: c.version,
      })
      .expect(200)
  ).body;
  assert.equal(
    c.parties.find((p) => p.id === partner.id).name,
    "Updated Sample Partner",
  );
  await customer
    .delete(`${customerBase}/applications/${c.id}/parties/${c.customerPartyId}`)
    .send({ version: c.version })
    .expect(400);
  const submitted = await customer
    .post(`${customerBase}/applications/${c.id}/submit`)
    .send({
      version: c.version,
      detailsConfirmed: true,
      peopleConfirmed: true,
      pendingReviewAcknowledged: true,
    })
    .expect(200);
  assert.equal(submitted.body.status, "Submitted for review");
  assert.ok(
    submitted.body.parties.every(
      (p) => p.verificationStatus === "Pending review",
    ),
  );
});

test("self-service uploads enforce person consent, account assignment and ownership, and survive submission", async () => {
  let c = await createCustomerDraft();
  c = (
    await customer
      .post(`${customerBase}/applications/${c.id}/parties`)
      .send({
        name: "Separate Consent Person",
        mobile: "9000000044",
        role: "Partner",
        pan: "",
        shareholding: 20,
        version: c.version,
      })
      .expect(201)
  ).body;
  c = (
    await customer
      .post(`${customerBase}/applications/${c.id}/bank-accounts`)
      .send({ bank: "Example Bank", last4: "2468", version: c.version })
      .expect(201)
  ).body;
  const staff = (await ops.get(`/v1/applications/${c.id}`)).body;
  const otherRequest = staff.requests.find(
    (r) => r.subjectId !== "business" && r.subjectId !== c.customerPartyId,
  );
  assert.ok(!c.requests.some((r) => r.id === otherRequest.id));
  const bankRequest = c.requests.find((r) => r.type === "bank_statement");
  const sendFile = (
    agent,
    requestId,
    accountId,
    payload = samplePdf,
    version = c.version,
  ) =>
    agent
      .post(`${customerBase}/applications/${c.id}/documents`)
      .field("version", String(version))
      .field("requestId", requestId)
      .field("accountId", accountId)
      .attach("file", payload, "customer-source.pdf");
  await sendFile(customer, otherRequest.id, "").expect(403);
  await sendFile(secondCustomer, bankRequest.id, c.bankAccounts[0].id).expect(
    404,
  );
  await sendFile(customer, bankRequest.id, "foreign-account").expect(400);
  await sendFile(
    customer,
    bankRequest.id,
    c.bankAccounts[0].id,
    Buffer.from("not a PDF"),
  ).expect(415);
  c = (
    await sendFile(customer, bankRequest.id, c.bankAccounts[0].id).expect(201)
  ).body;
  const document = c.documents[0];
  assert.equal(document.storageKey, undefined);
  assert.equal(document.sha256, undefined);
  const url = `${customerBase}/applications/${c.id}/documents/${document.id}/preview`;
  await customer
    .get(url)
    .expect(200)
    .expect("Content-Type", /application\/pdf/);
  await secondCustomer.get(url).expect(404);
  c = (
    await customer
      .post(`${customerBase}/applications/${c.id}/consent/withdraw`)
      .send({ version: c.version })
      .expect(200)
  ).body;
  assert.equal(c.consented, false);
  assert.equal(c.documents.length, 0);
  await customer.get(url).expect(403);
  await sendFile(customer, bankRequest.id, c.bankAccounts[0].id).expect(403);
  c = (
    await customer
      .post(`${customerBase}/applications/${c.id}/consent`)
      .send({ version: c.version, accepted: true })
      .expect(200)
  ).body;
  await customer.get(url).expect(200);
  c = (
    await customer
      .post(`${customerBase}/applications/${c.id}/submit`)
      .send({
        version: c.version,
        detailsConfirmed: true,
        peopleConfirmed: true,
        pendingReviewAcknowledged: true,
      })
      .expect(200)
  ).body;
  const before = (await ops.get(`/v1/applications/${c.id}`)).body;
  c = (
    await sendFile(customer, bankRequest.id, c.bankAccounts[0].id).expect(201)
  ).body;
  assert.equal(c.documents[0].version, 2);
  assert.ok(c.submittedAt);
  const after = (await ops.get(`/v1/applications/${c.id}`)).body;
  assert.deepEqual(after.customer.submission, before.customer.submission);
  assert.equal(after.documents.length, 2);
  assert.ok(
    after.audit.some((x) => x.action === "Customer application submitted"),
  );
});

test("submission is explicit and idempotent, creates a staff review case and a fixed receipt", async () => {
  let c = await createCustomerDraft({ amount: 1100000 });
  const endpoint = `${customerBase}/applications/${c.id}`;
  await customer
    .post(`${endpoint}/submit`)
    .send({ version: c.version })
    .expect(400);
  await customer
    .post(`${endpoint}/submit`)
    .send({
      version: c.version + 1,
      detailsConfirmed: true,
      peopleConfirmed: true,
      pendingReviewAcknowledged: true,
    })
    .expect(409);
  const body = {
    version: c.version,
    detailsConfirmed: true,
    peopleConfirmed: true,
    pendingReviewAcknowledged: true,
  };
  const [first, second] = await Promise.all([
    customer.post(`${endpoint}/submit`).send(body),
    customer.post(`${endpoint}/submit`).send(body),
  ]);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(first.body.version, second.body.version);
  c = first.body;
  const records = await service.db.all(
    "SELECT * FROM audits WHERE application_id=? AND action=?",
    [c.id, "Customer application submitted"],
  );
  assert.equal(records.length, 1);
  assert.equal(
    (await ops.get("/v1/applications")).body.find((x) => x.id === c.id).stage,
    "Submitted for review",
  );
  await customer
    .patch(endpoint)
    .send({ version: c.version, amount: 700000 })
    .expect(409);
  await customer
    .get(`${endpoint}/receipt`)
    .expect(200)
    .expect("Content-Disposition", /attachment/);
  await secondCustomer.get(`${endpoint}/receipt`).expect(404);
  await ops
    .patch(`/v1/applications/${c.id}`)
    .send({ version: c.version, amount: 1200000 })
    .expect(200);
  const receipt = await customer.get(`${endpoint}/receipt`).expect(200);
  assert.match(receipt.text, /11,00,000/);
  assert.doesNotMatch(receipt.text, /12,00,000/);
  assert.match(receipt.text, /not a loan approval/);
});

test("customer lender results appear only after independent approval and disappear when stale", async () => {
  let c = await createCustomerDraft({ amount: 1800000, vintageMonths: 48 });
  c = (
    await customer
      .post(`${customerBase}/applications/${c.id}/submit`)
      .send({
        version: c.version,
        detailsConfirmed: true,
        peopleConfirmed: true,
        pendingReviewAcknowledged: true,
      })
      .expect(200)
  ).body;
  const evaluation = (
    await analyst
      .post(`/v1/applications/${c.id}/evaluations`)
      .send({})
      .expect(201)
  ).body;
  const candidate = evaluation.results.find(
    (r) => r.status === "Manual review",
  );
  assert.ok(candidate);
  const recommendation = (
    await analyst
      .post(`/v1/applications/${c.id}/recommendations`)
      .send({
        evaluationId: evaluation.id,
        policyIds: [candidate.policyId],
        rationale:
          "Internal sample rationale must not be disclosed to the customer through the public API.",
        acknowledgedManualReview: true,
      })
      .expect(201)
  ).body;
  assert.equal((await customerCase(c)).recommendations.length, 0);
  await approver
    .post(`/v1/recommendations/${recommendation.id}/review`)
    .send({
      decision: "Approved for lender review",
      note: "Sample internal review note, with manual conditions pending.",
    })
    .expect(200);
  c = await customerCase(c);
  assert.equal(c.recommendations.length, 1);
  assert.equal(c.recommendations[0].lender, candidate.lender);
  assert.equal(c.status, "Review completed");
  assert.doesNotMatch(
    JSON.stringify(c),
    /Internal sample rationale|Sample internal review note/,
  );
  c = (
    await customer
      .post(`${customerBase}/applications/${c.id}/bank-accounts`)
      .send({ bank: "New Evidence Bank", last4: "1111", version: c.version })
      .expect(201)
  ).body;
  assert.equal(c.recommendations.length, 0);
});

test("returning customers resume their own saved applications after logout", async () => {
  const beforeList = (await customer.get(`${customerBase}/applications`)).body;
  await customer.post(`${customerBase}/auth/logout`).send({}).expect(200);
  await customer.get(`${customerBase}/applications`).expect(401);
  customer = await customerLogin("9000000011");
  const afterList = (await customer.get(`${customerBase}/applications`)).body;
  assert.deepEqual(
    afterList.map((c) => c.id).sort(),
    beforeList.map((c) => c.id).sort(),
  );
  assert.equal(
    (await customer.get(`${customerBase}/session`)).body.customer.name,
    "Sample Applicant",
  );
});

test("customer OTP attempt limits, expired codes, expired sessions and request limits are enforced", async () => {
  const agent = request.agent(service.app);
  const challenge = await agent
    .post(`${customerBase}/auth/otp`)
    .send({ mobile: "9000000055" })
    .expect(200);
  for (let i = 0; i < 5; i++)
    await agent
      .post(`${customerBase}/auth/verify`)
      .send({ code: "000000" })
      .expect(400);
  await agent
    .post(`${customerBase}/auth/verify`)
    .send({ code: challenge.body.demoCode })
    .expect(429);
  const renewed = await agent
    .post(`${customerBase}/auth/otp`)
    .send({ mobile: "9000000055" })
    .expect(200);
  const token = renewed.headers["set-cookie"][0]
    .split(";")[0]
    .slice("customer=".length);
  const sid = createHash("sha256").update(token).digest("hex");
  const row = await service.db.get(
    "SELECT data FROM customer_sessions WHERE id=?",
    [sid],
  );
  await service.db.run("UPDATE customer_sessions SET data=? WHERE id=?", [
    JSON.stringify({ ...JSON.parse(row.data), otpExpires: Date.now() - 1 }),
    sid,
  ]);
  await agent
    .post(`${customerBase}/auth/verify`)
    .send({ code: renewed.body.demoCode })
    .expect(429);
  await agent
    .post(`${customerBase}/auth/otp`)
    .send({ mobile: "9000000055" })
    .expect(429);
  const current = (await customer.get(`${customerBase}/session`)).body.customer;
  await service.db.run(
    "UPDATE customer_sessions SET expires_at=? WHERE customer_id=?",
    ["2000-01-01T00:00:00.000Z", current.id],
  );
  await customer.get(`${customerBase}/applications`).expect(401);
});
