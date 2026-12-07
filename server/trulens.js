import { z } from "zod";
import { isIP } from "node:net";
import { fail } from "./security.js";
import panExample from "../reference/trulens/pan-basic.example.json" with { type: "json" };
import cibilExample from "../reference/trulens/cibil-report.example.json" with { type: "json" };

export const TRULENS_ORIGIN = "https://api.trulens.in";
export const TRULENS_REVIEWED_AT = "2026-11-24";
const pan = z.string().regex(/^[A-Z]{5}\d{4}[A-Z]$/);
const dob = z
  .string()
  .regex(/^\d{2}-\d{2}-\d{4}$/)
  .refine((value) => {
    const [day, month, year] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      year >= 1900 &&
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day &&
      date <= new Date()
    );
  }, "Provide a valid date of birth as DD-MM-YYYY.");
const schemas = {
  "pan-basic": z.object({ id_number: pan }).strict(),
  "cibil-report": z
    .object({
      dob,
      first_name: z.string().trim().min(1).max(100),
      last_name: z.string().trim().min(1).max(100),
      pan_number: pan,
      mobile_number: z.string().regex(/^[6-9]\d{9}$/),
      consent: z
        .object({
          ip: z
            .string()
            .refine(
              (value) => isIP(value) > 0,
              "A consent IP address is required.",
            ),
          version: z.string().trim().min(1).max(80),
          timestamp: z.string().datetime({ offset: true }),
        })
        .strict(),
    })
    .strict(),
};

// Portal access is a dated observation, not a live entitlement check.
export const trulensCapabilities = [
  {
    name: "PAN verification",
    slugs: ["pan-basic", "pan-supreme", "mobile-to-pan"],
    access: "Enabled in portal",
    implementation: "PAN Basic adapter and example parser implemented",
  },
  {
    name: "Personal CIBIL",
    slugs: ["cibil-report", "cibil-report-v2"],
    access: "Enabled in portal",
    implementation:
      "CIBIL Report adapter; repayment details require a complete test report",
  },
  {
    name: "Other personal bureaus",
    slugs: [
      "crif-report",
      "crif-user-auth",
      "bureau-c-report-pull",
      "bureau-c-user-auth",
      "experian-report",
    ],
    access: "Enabled in portal",
    implementation: "Contracts and consent flows still to be mapped",
  },
  {
    name: "Bank-account verification",
    slugs: ["bank-penny-less", "bank-penny-drop"],
    access: "Enabled in portal",
    implementation: "Account verification only; does not analyse statements",
  },
  {
    name: "ITR analysis",
    slugs: ["itr-analysis"],
    access: "Locked in portal",
    implementation: "Continue uploads and manual review; Kredy UAT pending",
  },
  {
    name: "GST and bank-statement analysis",
    slugs: [],
    access: "Not found in reviewed catalogue",
    implementation: "Kredy adapter prepared; UAT pending",
  },
  {
    name: "Commercial bureau",
    slugs: [],
    access: "Not found in reviewed catalogue",
    implementation:
      "Corporate PAN report contract needed; personal CIBIL cannot substitute",
  },
];

export function normalizeTrulens(slug, body, expectedPan) {
  if (!schemas[slug]) fail(400, "This TruLens API has not been mapped.");
  const warnings = [];
  const envelopeSuccess = body?.status === "success";
  if (!envelopeSuccess)
    warnings.push("Provider did not return a successful result.");
  if (!body?.transaction_id)
    warnings.push("Provider transaction reference is missing.");
  if (slug === "pan-basic") {
    const data = body?.data;
    const valid =
      envelopeSuccess &&
      pan.safeParse(data?.pan_number).success &&
      typeof data?.full_name === "string" &&
      data.full_name.trim().length > 0 &&
      typeof data?.category === "string" &&
      data.category.trim().length > 0;
    if (!valid) warnings.push("Complete PAN identity fields are missing.");
    const matches = !!(valid && expectedPan && data.pan_number === expectedPan);
    if (!matches)
      warnings.push("Returned PAN has not been matched to the requested PAN.");
    warnings.push(
      "Review the returned name and category against the applicant's evidence.",
    );
    return {
      kind: "pan",
      status: valid && matches ? "returned" : "manual_review",
      transactionId: body?.transaction_id || null,
      name: valid ? data.full_name : null,
      category: valid ? data.category : null,
      panMatched: matches,
      verifiedForLending: false,
      warnings,
    };
  }
  const assets = body?.data?.cibilData?.GetCustomerAssetsResponse;
  const report = assets?.GetCustomerAssetsSuccess?.Asset?.TrueLinkCreditReport;
  const scoreValue = body?.score;
  const rawScore =
    typeof scoreValue === "number" ||
    (typeof scoreValue === "string" && /^\d{3}$/.test(scoreValue))
      ? Number(scoreValue)
      : NaN;
  const embeddedValue = report?.Borrower?.CreditScore?.riskScore;
  const embedded =
    typeof embeddedValue === "string" && /^\d{3}$/.test(embeddedValue)
      ? Number(embeddedValue)
      : typeof embeddedValue === "number"
        ? embeddedValue
        : NaN;
  const validScore =
    Number.isInteger(rawScore) && rawScore >= 300 && rawScore <= 900;
  const successful = envelopeSuccess && assets?.ResponseStatus === "Success";
  const conflict = Number.isFinite(embedded) && embedded !== rawScore;
  if (!successful)
    warnings.push("The nested bureau response has not confirmed success.");
  if (!validScore)
    warnings.push(
      "A usable credit score was not returned; no-hit and error results require review.",
    );
  if (conflict) warnings.push("Top-level and nested bureau scores disagree.");
  warnings.push(
    "Detailed repayment history is not mapped. DPD and bounce counts remain unknown, not zero.",
    "The provider example does not establish the meaning or units of every summary field.",
    "This is a personal bureau report; corporate bureau status requires separate evidence.",
  );
  return {
    kind: "personal_bureau",
    status: "manual_review",
    transactionId: body?.transaction_id || null,
    score: successful && validScore && !conflict ? rawScore : null,
    scoreName:
      typeof report?.Borrower?.CreditScore?.scoreName === "string"
        ? report.Borrower.CreditScore.scoreName
        : null,
    dpdInstances: null,
    bounceInstances: null,
    commercialBureau: null,
    verifiedForLending: false,
    warnings,
  };
}

export function trulensExample(slug) {
  if (!schemas[slug]) fail(400, "Choose PAN Basic or CIBIL Report.");
  const response = structuredClone(
    slug === "pan-basic" ? panExample : cibilExample,
  );
  return {
    provider: "TruLens",
    slug,
    mode: "local_example",
    networkCallMade: false,
    appliedToApplication: false,
    source: "Provider-published example",
    sourceUrl: "https://dashboard.trulens.in/client/docs",
    reviewedAt: TRULENS_REVIEWED_AT,
    normalized: normalizeTrulens(
      slug,
      response,
      slug === "pan-basic" ? "BBAPD5055K" : undefined,
    ),
    response,
  };
}

export class TrulensClient {
  constructor(config = {}, fetchImpl = fetch) {
    this.config = config;
    this.fetch = fetchImpl;
  }
  get configured() {
    const c = this.config;
    return !!(c.enabled && c.clientId && c.clientSecret);
  }
  get ready() {
    return (
      this.configured &&
      this.config.authConfirmed === true &&
      ["basic", "bearer_pair"].includes(this.config.authMode) &&
      this.config.allowChargeable === true
    );
  }
  async request(slug, input) {
    if (!schemas[slug]) fail(400, "This TruLens API has not been mapped.");
    const payload = schemas[slug].parse(input);
    if (!this.configured)
      fail(503, "TruLens server credentials are not configured.");
    if (
      !this.config.authConfirmed ||
      !["basic", "bearer_pair"].includes(this.config.authMode)
    )
      fail(
        409,
        "Confirm TruLens authentication: the portal's Basic and Bearer instructions conflict.",
      );
    if (!this.config.allowChargeable)
      fail(409, "Chargeable TruLens calls are disabled.");
    const pair = `${this.config.clientId}:${this.config.clientSecret}`;
    const authorization =
      this.config.authMode === "basic"
        ? `Basic ${Buffer.from(pair).toString("base64")}`
        : `Bearer ${pair}`;
    let response;
    try {
      response = await this.fetch(`${TRULENS_ORIGIN}/v1/${slug}`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(30000),
        headers: {
          Authorization: authorization,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
    } catch {
      fail(
        502,
        "TruLens did not return a confirmed result. Reconcile the provider transaction before retrying.",
      );
    }
    // Do not include upstream errors, personal data or credentials in error messages.
    if (!response.ok)
      fail(
        502,
        `TruLens returned HTTP ${response.status}. Review the provider transaction before retrying.`,
      );
    let body;
    try {
      body = await response.json();
    } catch {
      fail(
        502,
        "TruLens returned an unreadable response. Review the provider transaction before retrying.",
      );
    }
    const headerId = response.headers.get("x-transaction-id");
    const result = normalizeTrulens(
      slug,
      body,
      payload.id_number || payload.pan_number,
    );
    if (headerId && result.transactionId && headerId !== result.transactionId) {
      result.status = "manual_review";
      result.warnings.push(
        "Response header and body transaction references disagree.",
      );
    }
    return {
      status: response.status,
      transactionId: result.transactionId || headerId || null,
      body,
      normalized: result,
    };
  }
  verifyPan(panNumber) {
    return this.request("pan-basic", { id_number: panNumber });
  }
  personalCibil(payload) {
    return this.request("cibil-report", payload);
  }
}

export function trulensStatus(client) {
  return {
    provider: "TruLens",
    configured: client.configured,
    liveProcessing: false,
    localExamplesAvailable: true,
    reviewedAt: TRULENS_REVIEWED_AT,
    portalPanMock: "Passed — provider example, no upstream verification",
    authConfirmed: client.config.authConfirmed === true,
    message:
      "Live applicant checks are disabled in this demonstration. No TruLens credentials have been validated by this application.",
    blockers: [
      "Confirm authentication: Quick Start says Basic, generated cURL says Bearer client_id:client_secret.",
      "Dedicated test access, approved server IP and provider-purpose consent are required before live validation.",
      "Complete personal bureau fixtures and a separate commercial bureau contract are still needed.",
    ],
    capabilities: trulensCapabilities,
  };
}
