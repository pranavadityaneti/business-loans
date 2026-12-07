import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TrulensClient,
  normalizeTrulens,
  trulensExample,
  trulensStatus,
} from "../server/trulens.js";

const enabled = {
  enabled: true,
  clientId: "test-client",
  clientSecret: "test-secret",
  authMode: "basic",
  authConfirmed: true,
  allowChargeable: true,
};
const cibilInput = {
  dob: "15-04-1990",
  first_name: "JOHN",
  last_name: "DOE",
  pan_number: "ABCDE1234F",
  mobile_number: "9876543210",
  consent: {
    ip: "203.0.113.7",
    version: "v1.0",
    timestamp: "2026-10-23T17:00:00Z",
  },
};
const fakeResponse = (slug = "pan-basic", status = 200) =>
  new Response(JSON.stringify(trulensExample(slug).response), {
    status,
    headers: { "Content-Type": "application/json" },
  });

test("TruLens requires credentials, explicit authentication choice and charge authorization before network access", async () => {
  let calls = 0;
  const fake = async () => {
    calls++;
    return fakeResponse();
  };
  for (const config of [
    {},
    { ...enabled, enabled: false },
    { ...enabled, clientSecret: "" },
    { ...enabled, authMode: "" },
    { ...enabled, authMode: "auto" },
    { ...enabled, authConfirmed: false },
    { ...enabled, allowChargeable: false },
  ]) {
    const client = new TrulensClient(config, fake);
    assert.equal(client.ready, false);
    await assert.rejects(() => client.verifyPan("BBAPD5055K"));
  }
  assert.equal(calls, 0);
  const status = trulensStatus(new TrulensClient(enabled, fake));
  assert.equal(status.liveProcessing, false);
  assert.equal(JSON.stringify(status).includes("test-secret"), false);
  assert.equal(JSON.stringify(status).includes("test-client"), false);
});

test("TruLens pins its destination and sends only the selected authentication format without retries", async () => {
  for (const mode of ["basic", "bearer_pair"]) {
    const calls = [];
    const client = new TrulensClient(
      { ...enabled, authMode: mode, baseUrl: "https://untrusted.example" },
      async (...args) => {
        calls.push(args);
        return fakeResponse();
      },
    );
    const result = await client.verifyPan("BBAPD5055K");
    assert.equal(calls.length, 1);
    const [url, options] = calls[0];
    assert.equal(url, "https://api.trulens.in/v1/pan-basic");
    assert.equal(options.redirect, "error");
    assert.equal(options.method, "POST");
    assert.equal(options.body, '{"id_number":"BBAPD5055K"}');
    assert.equal(
      options.headers.Authorization,
      mode === "basic"
        ? `Basic ${Buffer.from("test-client:test-secret").toString("base64")}`
        : "Bearer test-client:test-secret",
    );
    assert.equal(result.normalized.panMatched, true);
    assert.equal(result.normalized.verifiedForLending, false);
  }
});

test("TruLens rejects unknown services, extra fields and incomplete bureau consent before calling", async () => {
  let calls = 0;
  const client = new TrulensClient(enabled, async () => {
    calls++;
    return fakeResponse("cibil-report");
  });
  await assert.rejects(() => client.request("../credentials", {}));
  await assert.rejects(() => client.request("cibil-report-v2", cibilInput));
  await assert.rejects(() =>
    client.request("pan-basic", {
      id_number: "BBAPD5055K",
      url: "https://example.test",
    }),
  );
  await assert.rejects(() => client.verifyPan("not a pan"));
  await assert.rejects(() =>
    client.personalCibil({ ...cibilInput, consent: undefined }),
  );
  await assert.rejects(() =>
    client.personalCibil({ ...cibilInput, dob: "31-02-1990" }),
  );
  await assert.rejects(() =>
    client.personalCibil({
      ...cibilInput,
      consent: { ...cibilInput.consent, ip: "unknown" },
    }),
  );
  assert.equal(calls, 0);
  await client.personalCibil(cibilInput);
  assert.equal(calls, 1);
});

test("TruLens failure messages exclude provider bodies and do not retry or fall back between auth modes", async () => {
  for (const kind of ["network", "http", "json"]) {
    let calls = 0;
    const client = new TrulensClient(enabled, async () => {
      calls++;
      if (kind === "network") throw new Error("test-secret ABCDE1234F");
      if (kind === "http")
        return new Response("test-secret ABCDE1234F", { status: 401 });
      return new Response("test-secret ABCDE1234F", { status: 200 });
    });
    await assert.rejects(
      () => client.verifyPan("BBAPD5055K"),
      (err) => {
        assert.equal(err.status, 502);
        assert.equal(/test-secret|ABCDE1234F/.test(err.message), false);
        return true;
      },
    );
    assert.equal(calls, 1);
  }
});

test("PAN mismatch, partial or unsuccessful responses cannot verify an applicant", () => {
  const original = trulensExample("pan-basic").response;
  for (const body of [
    null,
    {},
    { ...original, status: "failed" },
    { ...original, data: { ...original.data, full_name: "" } },
    { ...original, data: { ...original.data, pan_number: "ABCDE1234F" } },
  ]) {
    const result = normalizeTrulens("pan-basic", body, "BBAPD5055K");
    assert.equal(result.status, "manual_review");
    assert.equal(result.verifiedForLending, false);
  }
});

test("CIBIL parser preserves unknown DPD, rejects no-score/conflicting results and never infers commercial bureau", () => {
  const example = trulensExample("cibil-report");
  assert.equal(example.networkCallMade, false);
  assert.equal(example.appliedToApplication, false);
  assert.equal(example.normalized.score, 731);
  assert.equal(example.normalized.dpdInstances, null);
  assert.equal(example.normalized.bounceInstances, null);
  assert.equal(example.normalized.commercialBureau, null);
  assert.equal(example.normalized.status, "manual_review");
  for (const score of [null, "", 0, -1, 999, 750, "no-hit", true]) {
    const result = normalizeTrulens("cibil-report", {
      ...example.response,
      score,
    });
    assert.equal(result.score, null);
    assert.equal(result.dpdInstances, null);
  }
  const nestedFailure = structuredClone(example.response);
  nestedFailure.data.cibilData.GetCustomerAssetsResponse.ResponseStatus =
    "Failure";
  assert.equal(normalizeTrulens("cibil-report", nestedFailure).score, null);
  const envelopeFailure = { ...example.response, status: "error" };
  assert.equal(normalizeTrulens("cibil-report", envelopeFailure).score, null);
  example.response.score = 100;
  assert.equal(trulensExample("cibil-report").response.score, 731);
});

test("TruLens flags mismatched transaction references for review", async () => {
  const client = new TrulensClient(
    enabled,
    async () =>
      new Response(JSON.stringify(trulensExample("pan-basic").response), {
        headers: { "X-Transaction-ID": "different-reference" },
      }),
  );
  const result = await client.verifyPan("BBAPD5055K");
  assert.equal(result.normalized.status, "manual_review");
  assert.ok(
    result.normalized.warnings.some((message) =>
      message.includes("references disagree"),
    ),
  );
});
