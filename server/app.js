import express from "express";
import helmet from "helmet";
import multer from "multer";
import { z } from "zod";
import { randomBytes, randomInt } from "node:crypto";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import { resolve, basename } from "node:path";
import { existsSync } from "node:fs";
import { openDatabase } from "./db.js";
import {
  id,
  now,
  hash,
  fail,
  cookie,
  verifyPassword,
  requirePermission as permit,
  can,
  rateLimit,
} from "./security.js";
import { seed, initialRequests, fixtureFinance, products } from "./seed.js";
import { policies, evaluate, policyVersion } from "./policies.js";
import { consolidate } from "./analysis.js";
import { KredyClient } from "./kredy.js";
import { TrulensClient, trulensStatus, trulensExample } from "./trulens.js";
import { registerCustomerRoutes } from "./customer.js";

const short = z.string().trim().min(1).max(180);
const phone = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number.");
const productSchema = z
  .array(z.enum(products))
  .min(1)
  .max(3)
  .refine((v) => new Set(v).size === v.length);
const partySchema = z.object({
  name: short,
  role: z.enum(["Proprietor", "Partner", "Director", "Owner", "Guarantor"]),
  mobile: phone,
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{5}\d{4}[A-Z]$/)
    .optional()
    .or(z.literal("")),
});
const applicationSchema = z.object({
  name: short,
  constitution: z.enum([
    "Sole Proprietorship",
    "Partnership",
    "LLP",
    "Private Limited",
  ]),
  amount: z.number().int().positive().max(2000000),
  city: short,
  sector: z.enum(["retail", "wholesale", "manufacturing", "services"]),
  vintageMonths: z.number().int().min(0).max(1200),
  businessPan: z
    .string()
    .regex(/^[A-Z]{5}\d{4}[A-Z]$/)
    .optional()
    .or(z.literal("")),
  gstin: z
    .string()
    .regex(/^[0-9]{2}[A-Z0-9]{13}$/)
    .optional()
    .or(z.literal("")),
  products: productSchema,
  parties: z.array(partySchema).min(1).max(30),
  synthetic: z.boolean().default(false),
});
export const CONSENT_TEXT =
  "I authorize this workspace to collect and review the documents I submit for this business-loan assessment. This does not authorize a credit-bureau pull, sharing with lenders, or contacting me through an external data provider. Those activities require separate consent.";
const parse = (schema, data) => schema.parse(data);
const unpack = (row) =>
  row
    ? {
        ...JSON.parse(row.data),
        id: row.id,
        version: row.version,
        updatedAt: row.updated_at,
        createdAt: row.created_at,
      }
    : null;
const allowedFactTypes = [
  "annualTurnover",
  "pat",
  "gstMonths",
  "existingEmi",
  "gstMonthlySales",
  "bankMonth",
];

export async function createApp(options = {}) {
  const mode = options.mode || process.env.APP_MODE || "demo";
  const dataDir = resolve(options.dataDir || process.env.DATA_DIR || ".data");
  const db = options.db || (await openDatabase({ dataDir }));
  if (mode === "demo") await seed(db);
  if (mode !== "demo")
    fail(
      503,
      "This first draft supports demo mode only. Configure real identity/SMS, document scanning and reviewed policies before enabling production.",
    );
  const uploadsDir = resolve(dataDir, "uploads");
  await mkdir(uploadsDir, { recursive: true, mode: 0o700 });
  const kredy =
    options.kredy ||
    new KredyClient({
      enabled: process.env.KREDY_ENABLED === "true",
      environment: process.env.KREDY_ENVIRONMENT,
      baseUrl: process.env.KREDY_BASE_URL,
      key: process.env.KREDY_API_KEY,
      secret: process.env.KREDY_API_SECRET,
      clientId: Number(process.env.KREDY_CLIENT_ID) || null,
      allowChargeable: process.env.KREDY_ALLOW_CHARGEABLE === "true",
    });
  const trulens =
    options.trulens ||
    new TrulensClient({
      enabled: process.env.TRULENS_ENABLED === "true",
      clientId: process.env.TRULENS_CLIENT_ID,
      clientSecret: process.env.TRULENS_CLIENT_SECRET,
      authMode: process.env.TRULENS_AUTH_MODE,
      authConfirmed: process.env.TRULENS_AUTH_CONFIRMED === "true",
      allowChargeable: process.env.TRULENS_ALLOW_CHARGEABLE === "true",
    });
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          connectSrc: ["'self'"],
          frameSrc: ["'self'", "blob:"],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: null,
        },
      },
    }),
  );
  app.use("/v1", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "256kb" }));
  app.use("/v1", (req, res, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const origin = req.headers.origin;
      const configured = process.env.APP_ORIGIN;
      const allowed = new Set(
        [
          configured,
          "http://localhost:5173",
          "http://127.0.0.1:5173",
          "http://localhost:4100",
          "http://127.0.0.1:4100",
        ].filter(Boolean),
      );
      if (
        (origin && !allowed.has(origin)) ||
        req.headers["sec-fetch-site"] === "cross-site"
      )
        return res
          .status(403)
          .json({ error: "This request must originate from the workspace." });
    }
    next();
  });
  const setCookie = (res, name, value, maxAge) =>
    res.cookie(name, value, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.COOKIE_SECURE === "true",
      path: "/",
      maxAge,
    });
  const audit = async (tenant, application, actor, action, detail = "") =>
    db.run(
      "INSERT INTO audits(id,tenant_id,application_id,actor,action,detail,created_at) VALUES(?,?,?,?,?,?,?)",
      [id("audit"), tenant, application, actor, action, detail, now()],
    );
  async function getCase(tenant, caseId) {
    const row = await db.get(
      "SELECT * FROM applications WHERE id=? AND tenant_id=?",
      [caseId, tenant],
    );
    if (!row) fail(404, "Application not found.");
    return unpack(row);
  }
  async function saveCase(tenant, c, expected = c.version) {
    const { id: caseId, version, updatedAt, ...data } = c;
    const result = await db.run(
      "UPDATE applications SET data=?,version=version+1,updated_at=? WHERE id=? AND tenant_id=? AND version=?",
      [JSON.stringify(data), now(), caseId, tenant, expected],
    );
    if (!result.changes)
      fail(409, "This application changed. Refresh and try again.");
    return getCase(tenant, caseId);
  }
  async function artifact(tenant, caseId, kind, data) {
    const record = { id: id(kind), ...data, createdAt: now() };
    await db.run(
      "INSERT INTO artifacts(id,tenant_id,application_id,kind,data,created_at) VALUES(?,?,?,?,?,?)",
      [
        record.id,
        tenant,
        caseId,
        kind,
        JSON.stringify(record),
        record.createdAt,
      ],
    );
    return record;
  }
  async function latest(tenant, caseId, kind) {
    return unpack(
      await db.get(
        "SELECT * FROM artifacts WHERE tenant_id=? AND application_id=? AND kind=? ORDER BY created_at DESC,id DESC LIMIT 1",
        [tenant, caseId, kind],
      ),
    );
  }
  function invalidateDocumentFacts(c, documentIds, reason) {
    for (const [key, fact] of Object.entries(c.facts))
      if (documentIds.includes(fact.documentId) && fact.status === "verified") {
        c.factHistory = [
          ...(c.factHistory || []),
          { key, ...fact, supersededAt: now(), reason },
        ];
        fact.status = "needs_reverification";
        fact.reviewReason = reason;
      }
  }
  async function auth(req, res, next) {
    const token = cookie(req, "session");
    if (!token) return res.status(401).json({ error: "Please sign in." });
    const row = await db.get(
      "SELECT u.id,u.tenant_id,u.email,u.data FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires_at>?",
      [hash(token), now()],
    );
    if (!row)
      return res
        .status(401)
        .json({ error: "Your session expired. Please sign in." });
    req.user = {
      ...JSON.parse(row.data),
      id: row.id,
      tenantId: row.tenant_id,
      email: row.email,
    };
    next();
  }
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 10 * 1024 * 1024,
      files: 1,
      fields: 6,
      fieldSize: 2048,
    },
  }).single("file");
  async function storeDocument({
    tenant,
    caseId,
    actor,
    file,
    requestId,
    accountId,
    consented,
    expectedVersion,
  }) {
    if (!file) fail(400, "Choose a PDF, PNG or JPEG file.");
    if (!consented)
      fail(409, "Record document-collection consent before uploading.");
    const c = await getCase(tenant, caseId);
    if (expectedVersion && c.version !== Number(expectedVersion))
      fail(409, "Application changed. Refresh before uploading.");
    const request = c.requests.find((x) => x.id === requestId);
    if (!request) fail(400, "Select an outstanding document request.");
    if (
      request.type === "bank_statement" &&
      !c.bankAccounts.some((a) => a.id === accountId)
    )
      fail(400, "Assign this statement to a registered business bank account.");
    const b = file.buffer;
    const mime =
      b.subarray(0, 5).toString() === "%PDF-" &&
      b.subarray(Math.max(0, b.length - 2048)).includes(Buffer.from("%%EOF"))
        ? "application/pdf"
        : b
              .subarray(0, 8)
              .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          ? "image/png"
          : b.length > 4 &&
              b[0] === 255 &&
              b[1] === 216 &&
              b[b.length - 2] === 255 &&
              b[b.length - 1] === 217
            ? "image/jpeg"
            : null;
    if (!mime)
      fail(415, "The file content is not a supported PDF, PNG or JPEG.");
    const documentId = id("doc");
    const storageKey = randomBytes(24).toString("hex");
    const previous = await db.all(
      "SELECT id,data FROM documents WHERE tenant_id=? AND application_id=?",
      [tenant, caseId],
    );
    const version =
      previous
        .map((r) => JSON.parse(r.data))
        .filter(
          (d) =>
            d.requestId === requestId &&
            (d.accountId || null) === (accountId || null),
        ).length + 1;
    const data = {
      name: basename(file.originalname)
        .replace(/[\r\n\x00-\x1f]/g, "")
        .slice(0, 180),
      mime,
      size: b.length,
      sha256: hash(b),
      storageKey,
      requestId,
      subjectId: request.subjectId,
      accountId: accountId || null,
      status: "Pending review",
      version,
      uploadedBy: actor,
      securityStatus: "Type checked · malware scan unavailable in local draft",
      reviewNote: "",
    };
    await writeFile(resolve(uploadsDir, storageKey), b, {
      mode: 0o600,
      flag: "wx",
    });
    try {
      await db.run(
        "INSERT INTO documents(id,tenant_id,application_id,data,created_at) VALUES(?,?,?,?,?)",
        [documentId, tenant, caseId, JSON.stringify(data), now()],
      );
    } catch (e) {
      await unlink(resolve(uploadsDir, storageKey));
      throw e;
    }
    request.status = "pending_review";
    c.stage = "Collect documents";
    invalidateDocumentFacts(
      c,
      previous
        .filter((r) => {
          const d = JSON.parse(r.data);
          return (
            d.requestId === requestId &&
            (d.accountId || null) === (accountId || null)
          );
        })
        .map((r) => r.id),
      "Source document replaced; review the latest evidence.",
    );
    try {
      await saveCase(tenant, c);
    } catch (e) {
      await db.run("DELETE FROM documents WHERE id=? AND tenant_id=?", [
        documentId,
        tenant,
      ]);
      await unlink(resolve(uploadsDir, storageKey));
      throw e;
    }
    await audit(
      tenant,
      caseId,
      actor,
      "Document uploaded",
      `${data.name} · version ${version}`,
    );
    return { id: documentId, ...data, storageKey: undefined };
  }
  app.get("/v1/health", (req, res) =>
    res.json({ ok: true, mode, database: db.kind }),
  );
  app.get("/v1/demo-users", async (req, res) =>
    res.json({
      mode,
      users: (
        await db.all("SELECT id,email,data,tenant_id FROM users ORDER BY email")
      ).map((r) => ({
        email: r.email,
        ...JSON.parse(r.data),
        workspace: r.tenant_id,
      })),
      password: "Demo@2026",
    }),
  );
  app.post(
    "/v1/auth/login",
    rateLimit({ limit: 20, windowMs: 15 * 60000 }),
    async (req, res) => {
      const { email, password } = parse(
        z.object({
          email: z.string().email().max(180),
          password: z.string().min(1).max(200),
        }),
        req.body,
      );
      const user = await db.get("SELECT * FROM users WHERE email=?", [
        email.toLowerCase(),
      ]);
      if (!user || !verifyPassword(password, user.password_hash))
        fail(401, "Email or password is incorrect.");
      const token = randomBytes(32).toString("hex");
      await db.run(
        "INSERT INTO sessions(id,user_id,expires_at) VALUES(?,?,?)",
        [
          hash(token),
          user.id,
          new Date(Date.now() + 8 * 3600000).toISOString(),
        ],
      );
      setCookie(res, "session", token, 8 * 3600000);
      res.json({ ok: true });
    },
  );
  app.post("/v1/auth/logout", auth, async (req, res) => {
    await db.run("DELETE FROM sessions WHERE id=?", [
      hash(cookie(req, "session")),
    ]);
    res.clearCookie("session", { path: "/" });
    res.json({ ok: true });
  });
  app.get("/v1/me", auth, async (req, res) =>
    res.json({
      user: req.user,
      workspace: unpack(
        await db.get("SELECT * FROM workspaces WHERE id=?", [
          req.user.tenantId,
        ]),
      ),
      mode,
      provider: {
        name: "Kredy",
        configured: kredy.ready,
        environment: "UAT",
        bureauConfigured: false,
        decisionConfigured: false,
      },
    }),
  );
  app.patch("/v1/workspace", auth, permit("admin"), async (req, res) => {
    const data = parse(
      z.object({
        name: short,
        initials: z.string().min(1).max(3),
        accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      }),
      req.body,
    );
    await db.run("UPDATE workspaces SET data=? WHERE id=?", [
      JSON.stringify(data),
      req.user.tenantId,
    ]);
    await audit(req.user.tenantId, null, req.user.name, "Branding updated");
    res.json(data);
  });
  app.get("/v1/members", auth, async (req, res) =>
    res.json(
      (
        await db.all("SELECT id,email,data FROM users WHERE tenant_id=?", [
          req.user.tenantId,
        ])
      ).map((r) => ({ id: r.id, email: r.email, ...JSON.parse(r.data) })),
    ),
  );
  app.get("/v1/applications", auth, async (req, res) => {
    const rows = (
      await db.all(
        "SELECT * FROM applications WHERE tenant_id=? ORDER BY updated_at DESC,id",
        [req.user.tenantId],
      )
    ).map(unpack);
    const history = await db.all(
      "SELECT application_id,kind,data FROM artifacts WHERE tenant_id=? AND kind IN (?,?) ORDER BY created_at DESC,id DESC",
      [req.user.tenantId, "recommendation", "review"],
    );
    for (const c of rows) {
      if (c.source === "customer_self_service" && !c.customer?.submittedAt)
        c.stage = "Customer draft";
      const rec = history.find(
        (r) => r.application_id === c.id && r.kind === "recommendation",
      );
      if (rec) {
        const r = JSON.parse(rec.data);
        const review = history
          .filter((x) => x.kind === "review" && x.application_id === c.id)
          .map((x) => JSON.parse(x.data))
          .find((x) => x.recommendationId === r.id);
        c.stage =
          r.inputVersion !== c.version
            ? "Re-evaluation required"
            : review?.decision === "Approved for lender review"
              ? "Recommendation recorded"
              : review
                ? "More information required"
                : "Awaiting approval";
      }
    }
    res.json(rows);
  });
  app.post("/v1/applications", auth, permit("create"), async (req, res) => {
    const body = parse(applicationSchema, req.body);
    const caseId = id("app");
    const parties = body.parties.map((p) => ({
      ...p,
      id: id("person"),
      bureau: null,
    }));
    const data = {
      ...body,
      parties,
      stage: "Collect documents",
      createdAt: now(),
      requests: initialRequests(parties),
      bankAccounts: [],
      consents: [],
      facts: {},
      commercialBureau: null,
      notes: "",
    };
    await db.run(
      "INSERT INTO applications(id,tenant_id,version,data,updated_at) VALUES(?,?,?,?,?)",
      [caseId, req.user.tenantId, 1, JSON.stringify(data), now()],
    );
    await audit(
      req.user.tenantId,
      caseId,
      req.user.name,
      "Application created",
      body.name,
    );
    res.status(201).json(await getCase(req.user.tenantId, caseId));
  });
  app.get("/v1/applications/:id", auth, async (req, res) => {
    const c = await getCase(req.user.tenantId, req.params.id);
    const docs = (
      await db.all(
        "SELECT * FROM documents WHERE tenant_id=? AND application_id=? ORDER BY created_at DESC,id DESC",
        [req.user.tenantId, c.id],
      )
    ).map((r) => {
      const d = unpack(r);
      delete d.storageKey;
      return d;
    });
    const artifacts = (
      await db.all(
        "SELECT * FROM artifacts WHERE tenant_id=? AND application_id=? ORDER BY created_at DESC,id DESC",
        [req.user.tenantId, c.id],
      )
    ).map((r) => ({ ...unpack(r), kind: r.kind }));
    const invites = (
      await db.all(
        "SELECT id,expires_at,revoked,data FROM invitations WHERE tenant_id=? AND application_id=?",
        [req.user.tenantId, c.id],
      )
    ).map((r) => ({
      id: r.id,
      expiresAt: r.expires_at,
      revoked: !!r.revoked,
      ...JSON.parse(r.data),
      otp: undefined,
    }));
    res.json({
      ...c,
      documents: docs,
      artifacts,
      invitations: invites,
      audit: await db.all(
        "SELECT actor,action,detail,created_at FROM audits WHERE tenant_id=? AND application_id=? ORDER BY created_at DESC,id DESC LIMIT 100",
        [req.user.tenantId, c.id],
      ),
    });
  });
  app.patch(
    "/v1/applications/:id",
    auth,
    permit("create"),
    async (req, res) => {
      const b = parse(
        applicationSchema
          .omit({ parties: true, synthetic: true })
          .partial()
          .extend({ version: z.number().int().positive() }),
        req.body,
      );
      const c = await getCase(req.user.tenantId, req.params.id);
      const { version, ...changes } = b;
      const saved = await saveCase(
        req.user.tenantId,
        { ...c, ...changes },
        version,
      );
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        "Application details updated",
        Object.keys(changes).join(", "),
      );
      res.json(saved);
    },
  );
  app.post(
    "/v1/applications/:id/document-requests",
    auth,
    permit("invite"),
    async (req, res) => {
      const b = parse(
        z.object({
          label: short,
          type: z.enum(["bank_statement", "gst", "itr", "pan", "other"]),
          subjectId: short,
          period: short,
        }),
        req.body,
      );
      const c = await getCase(req.user.tenantId, req.params.id);
      if (
        b.subjectId !== "business" &&
        !c.parties.some((p) => p.id === b.subjectId)
      )
        fail(400, "Select an application subject.");
      const r = {
        ...b,
        id: id("req"),
        status: "outstanding",
        source: "operations_request",
      };
      c.requests.push(r);
      await saveCase(req.user.tenantId, c);
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        "Document request added",
        b.label,
      );
      res.status(201).json(r);
    },
  );
  app.post(
    "/v1/applications/:id/parties",
    auth,
    permit("create"),
    async (req, res) => {
      const body = parse(partySchema, req.body);
      const c = await getCase(req.user.tenantId, req.params.id);
      const p = { ...body, id: id("person"), bureau: null };
      c.parties.push(p);
      c.requests.push(
        ...initialRequests([p]).filter((x) => x.subjectId === p.id),
      );
      await saveCase(req.user.tenantId, c);
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        "Related person added",
        p.name,
      );
      res.status(201).json(p);
    },
  );
  app.post(
    "/v1/applications/:id/bank-accounts",
    auth,
    permit("create"),
    async (req, res) => {
      const body = parse(
        z.object({ bank: short, last4: z.string().regex(/^\d{4}$/) }),
        req.body,
      );
      const c = await getCase(req.user.tenantId, req.params.id);
      if (
        c.bankAccounts.some(
          (a) => a.bank === body.bank && a.last4 === body.last4,
        )
      )
        fail(409, "This account is already registered.");
      const a = { ...body, id: id("acc") };
      c.bankAccounts.push(a);
      for (const request of c.requests) {
        if (request.type === "bank_statement" && request.status === "accepted")
          request.status = "outstanding";
      }
      await saveCase(req.user.tenantId, c);
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        "Business account registered",
        `${a.bank} · ${a.last4}`,
      );
      res.json(a);
    },
  );
  app.post(
    "/v1/applications/:id/consents",
    auth,
    permit("invite"),
    async (req, res) => {
      const body = parse(
        z.object({
          subjectId: short,
          evidence: z.string().trim().min(10).max(1000),
          accepted: z.literal(true),
        }),
        req.body,
      );
      const c = await getCase(req.user.tenantId, req.params.id);
      if (
        body.subjectId !== "business" &&
        !c.parties.some((p) => p.id === body.subjectId)
      )
        fail(400, "Unknown consent subject.");
      const receipt = {
        id: id("consent"),
        subjectId: body.subjectId,
        purpose: "document_collection",
        text: CONSENT_TEXT,
        textVersion: "collection-v1",
        source: "staff_recorded_evidence",
        evidence: body.evidence,
        recordedBy: req.user.id,
        createdAt: now(),
        withdrawn: false,
      };
      c.consents.push(receipt);
      await saveCase(req.user.tenantId, c);
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        "Document consent evidence recorded",
        body.subjectId,
      );
      res.status(201).json(receipt);
    },
  );
  app.post(
    "/v1/applications/:id/consents/:consentId/withdraw",
    auth,
    permit("invite"),
    async (req, res) => {
      const c = await getCase(req.user.tenantId, req.params.id);
      const r = c.consents.find((x) => x.id === req.params.consentId);
      if (!r) fail(404, "Consent not found.");
      r.withdrawn = true;
      r.withdrawnAt = now();
      await saveCase(req.user.tenantId, c);
      await audit(req.user.tenantId, c.id, req.user.name, "Consent withdrawn");
      res.json({ ok: true });
    },
  );
  app.post(
    "/v1/applications/:id/documents",
    auth,
    permit("upload"),
    upload,
    async (req, res) => {
      const c = await getCase(req.user.tenantId, req.params.id);
      const request = c.requests.find((r) => r.id === req.body.requestId);
      const consented =
        request &&
        c.consents.some(
          (x) =>
            !x.withdrawn &&
            x.purpose === "document_collection" &&
            x.subjectId === request.subjectId,
        );
      res.status(201).json(
        await storeDocument({
          tenant: req.user.tenantId,
          caseId: c.id,
          actor: req.user.name,
          file: req.file,
          requestId: req.body.requestId,
          accountId: req.body.accountId,
          consented,
          expectedVersion: req.body.version,
        }),
      );
    },
  );
  app.get("/v1/documents/:id/preview", auth, async (req, res) => {
    const row = await db.get(
      "SELECT * FROM documents WHERE id=? AND tenant_id=?",
      [req.params.id, req.user.tenantId],
    );
    if (!row) fail(404, "Document not found.");
    const d = unpack(row);
    res.set({
      "Content-Type": d.mime,
      "Content-Disposition": `inline; filename="document.${d.mime === "application/pdf" ? "pdf" : d.mime === "image/png" ? "png" : "jpg"}"`,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    });
    res.send(await readFile(resolve(uploadsDir, d.storageKey)));
  });
  app.post(
    "/v1/documents/:id/review",
    auth,
    permit("verify"),
    async (req, res) => {
      const body = parse(
        z.object({
          status: z.enum(["Accepted", "Replacement requested"]),
          note: z.string().trim().min(3).max(1000),
        }),
        req.body,
      );
      const row = await db.get(
        "SELECT * FROM documents WHERE id=? AND tenant_id=?",
        [req.params.id, req.user.tenantId],
      );
      if (!row) fail(404, "Document not found.");
      const d = JSON.parse(row.data);
      const c = await getCase(req.user.tenantId, row.application_id);
      const newer = (
        await db.all(
          "SELECT data FROM documents WHERE tenant_id=? AND application_id=?",
          [req.user.tenantId, c.id],
        )
      ).some((r) => {
        const v = JSON.parse(r.data);
        return (
          v.requestId === d.requestId &&
          v.accountId === d.accountId &&
          v.version > d.version
        );
      });
      if (newer) fail(409, "Review the latest replacement document.");
      Object.assign(d, {
        status: body.status,
        reviewNote: body.note,
        reviewedBy: req.user.id,
        reviewedAt: now(),
      });
      await db.run("UPDATE documents SET data=? WHERE id=? AND tenant_id=?", [
        JSON.stringify(d),
        row.id,
        req.user.tenantId,
      ]);
      const requirement = c.requests.find((r) => r.id === d.requestId);
      if (body.status === "Accepted" && requirement.type === "bank_statement") {
        const docs = (
          await db.all(
            "SELECT data FROM documents WHERE tenant_id=? AND application_id=?",
            [req.user.tenantId, c.id],
          )
        ).map((r) => JSON.parse(r.data));
        requirement.status = c.bankAccounts.every(
          (a) =>
            docs
              .filter(
                (x) => x.requestId === d.requestId && x.accountId === a.id,
              )
              .sort((a, b) => b.version - a.version)[0]?.status === "Accepted",
        )
          ? "accepted"
          : "pending_review";
      } else
        requirement.status =
          body.status === "Accepted" ? "accepted" : "replacement_requested";
      if (body.status === "Replacement requested")
        invalidateDocumentFacts(
          c,
          [row.id],
          "Source document requires replacement.",
        );
      await saveCase(req.user.tenantId, c);
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        `Document ${body.status.toLowerCase()}`,
        body.note,
      );
      res.json({ ok: true });
    },
  );
  app.post(
    "/v1/applications/:id/facts",
    auth,
    permit("propose"),
    async (req, res) => {
      const body = parse(
        z.object({
          type: z.enum(allowedFactTypes),
          value: z.number().finite().min(0).max(1e12).optional(),
          period: z
            .string()
            .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
            .optional(),
          accountId: z.string().optional(),
          documentId: short,
          note: z.string().max(1000).default(""),
          credits: z.number().min(0).max(1e12).optional(),
          debits: z.number().min(0).max(1e12).optional(),
          balance: z.number().min(0).max(1e12).optional(),
          internalCredits: z.number().min(0).max(1e12).default(0),
          internalDebits: z.number().min(0).max(1e12).default(0),
        }),
        req.body,
      );
      const c = await getCase(req.user.tenantId, req.params.id);
      const doc = await db.get(
        "SELECT data FROM documents WHERE id=? AND tenant_id=? AND application_id=?",
        [body.documentId, req.user.tenantId, c.id],
      );
      if (!doc) fail(400, "Choose a source document from this application.");
      if (body.type === "bankMonth") {
        if (
          !body.period ||
          !c.bankAccounts.some((a) => a.id === body.accountId) ||
          ["credits", "debits", "balance"].some((k) => body[k] == null)
        )
          fail(
            400,
            "Banking inputs require an account, month, credits, debits and balance.",
          );
        if (JSON.parse(doc.data).accountId !== body.accountId)
          fail(400, "The source statement must belong to this bank account.");
        if (
          body.internalCredits > body.credits ||
          body.internalDebits > body.debits
        )
          fail(
            400,
            "Internal transfers cannot exceed total credits or debits.",
          );
      } else if (
        body.value == null ||
        (body.type === "gstMonthlySales" && !body.period)
      )
        fail(400, "Enter the value and required period.");
      if (body.type === "gstMonths" && !Number.isInteger(body.value))
        fail(400, "GST history must use a whole number of months.");
      const key =
        body.type === "bankMonth"
          ? `bank:${body.accountId}:${body.period}`
          : body.type === "gstMonthlySales"
            ? `gst:${body.period}`
            : body.type;
      if (c.facts[key])
        c.factHistory = [
          ...(c.factHistory || []),
          { key, ...c.facts[key], supersededAt: now() },
        ];
      c.facts[key] = {
        ...body,
        id: id("fact"),
        status: "proposed",
        source: "manual",
        proposedBy: req.user.id,
        createdAt: now(),
      };
      c.stage = "Run analysis";
      await saveCase(req.user.tenantId, c);
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        "Financial input proposed",
        `${body.type} · ${body.period || "application"}`,
      );
      res.status(201).json({ ok: true });
    },
  );
  app.post(
    "/v1/applications/:id/facts/:factId/review",
    auth,
    permit("verify"),
    async (req, res) => {
      const { decision } = parse(
        z.object({ decision: z.enum(["verified", "rejected"]) }),
        req.body,
      );
      const c = await getCase(req.user.tenantId, req.params.id);
      const fact = Object.values(c.facts).find(
        (f) => f.id === req.params.factId,
      );
      if (!fact) fail(404, "Financial input not found.");
      const d = await db.get(
        "SELECT data FROM documents WHERE id=? AND tenant_id=? AND application_id=?",
        [fact.documentId, req.user.tenantId, c.id],
      );
      if (decision === "verified") {
        if (!d || JSON.parse(d.data).status !== "Accepted")
          fail(
            409,
            "Accept the source document before verifying its financial input.",
          );
        const source = JSON.parse(d.data);
        const docs = await db.all(
          "SELECT data FROM documents WHERE tenant_id=? AND application_id=?",
          [req.user.tenantId, c.id],
        );
        if (
          docs.some((r) => {
            const x = JSON.parse(r.data);
            return (
              x.requestId === source.requestId &&
              x.accountId === source.accountId &&
              x.version > source.version
            );
          })
        )
          fail(
            409,
            "The source document has been replaced. Enter the input against the latest evidence.",
          );
      }
      fact.status = decision;
      fact.verifiedBy = req.user.id;
      fact.verifiedAt = now();
      await saveCase(req.user.tenantId, c);
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        `Financial input ${decision}`,
        fact.type,
      );
      res.json({ ok: true });
    },
  );
  app.post(
    "/v1/applications/:id/analyses",
    auth,
    permit("analyse"),
    async (req, res) => {
      const { mode: analysisMode } = parse(
        z.object({ mode: z.enum(["sample", "manual"]) }),
        req.body,
      );
      const c = await getCase(req.user.tenantId, req.params.id);
      let result;
      if (analysisMode === "sample") {
        if (!c.synthetic)
          fail(409, "Sample analysis is only available for synthetic cases.");
        result = fixtureFinance();
      } else {
        const verified = Object.values(c.facts).filter(
          (f) => f.status === "verified" && f.type === "bankMonth",
        );
        if (!verified.length)
          fail(
            409,
            "Add and verify monthly banking inputs before running manual analysis.",
          );
        const accounts = c.bankAccounts
          .map((a) => ({
            ...a,
            months: verified
              .filter((f) => f.accountId === a.id)
              .sort((a, b) => a.period.localeCompare(b.period))
              .map((f) => ({
                month: f.period,
                credits: f.credits,
                debits: f.debits,
                balance: f.balance,
                internalCredits: f.internalCredits,
                internalDebits: f.internalDebits,
                sourceDocument: f.documentId,
              })),
          }))
          .filter((a) => a.months.length);
        const internalCredit = verified.reduce(
            (s, f) => s + f.internalCredits,
            0,
          ),
          internalDebit = verified.reduce((s, f) => s + f.internalDebits, 0);
        if (internalCredit !== internalDebit)
          fail(
            409,
            "Internal transfer credits and debits do not reconcile across the supplied accounts. Review the monthly inputs.",
          );
        const gstByMonth = Object.fromEntries(
          Object.values(c.facts)
            .filter(
              (f) => f.type === "gstMonthlySales" && f.status === "verified",
            )
            .map((f) => [f.period, f.value]),
        );
        result = {
          source: "manual_verified",
          coverage: `${accounts.length} of ${c.bankAccounts.length} registered accounts · supplied months only`,
          accounts,
          gstByMonth,
          existingEmi:
            c.facts.existingEmi?.status === "verified"
              ? c.facts.existingEmi.value
              : null,
          observations: [
            "Manual figures are source-linked and verified; statement extraction has not been run.",
            "Missing accounts or months remain a coverage gap; monthly averages are not lender-defined daily ABB.",
          ],
        };
      }
      c.stage = "Review findings";
      const saved = await saveCase(req.user.tenantId, c);
      const record = await artifact(req.user.tenantId, c.id, "analysis", {
        ...consolidate(result),
        inputVersion: saved.version,
        evidenceSnapshot: { facts: c.facts, bankAccounts: c.bankAccounts },
        mode: analysisMode,
        createdBy: req.user.id,
      });
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        "Financial analysis completed",
        analysisMode === "sample"
          ? "Synthetic fixture"
          : "Verified manual inputs",
      );
      res.status(201).json(record);
    },
  );
  app.get("/v1/lender-products", auth, (req, res) => res.json(policies));
  app.post(
    "/v1/applications/:id/evaluations",
    auth,
    permit("evaluate"),
    async (req, res) => {
      const c = await getCase(req.user.tenantId, req.params.id);
      const analysis = await latest(req.user.tenantId, c.id, "analysis");
      const result = await artifact(req.user.tenantId, c.id, "evaluation", {
        inputVersion: c.version,
        evidenceSnapshot: {
          amount: c.amount,
          vintageMonths: c.vintageMonths,
          products: c.products,
          facts: c.facts,
          parties: c.parties,
          commercialBureau: c.commercialBureau,
          bankAccounts: c.bankAccounts,
        },
        policyVersion,
        analysisId: analysis?.id || null,
        analysisStale: !!analysis && analysis.inputVersion !== c.version,
        results: evaluate(c),
        createdBy: req.user.id,
        approvalProbability: null,
      });
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        "Lender products evaluated",
        "Draft policies · unclear rules remain manual review",
      );
      res.status(201).json(result);
    },
  );
  app.post(
    "/v1/applications/:id/recommendations",
    auth,
    permit("recommend"),
    async (req, res) => {
      const b = parse(
        z.object({
          evaluationId: short,
          policyIds: z
            .array(short)
            .min(1)
            .max(20)
            .refine((ids) => new Set(ids).size === ids.length),
          rationale: z.string().trim().min(20).max(4000),
          acknowledgedManualReview: z.literal(true),
        }),
        req.body,
      );
      const c = await getCase(req.user.tenantId, req.params.id);
      const e = unpack(
        await db.get(
          "SELECT * FROM artifacts WHERE id=? AND tenant_id=? AND application_id=? AND kind=?",
          [b.evaluationId, req.user.tenantId, c.id, "evaluation"],
        ),
      );
      if (
        !e ||
        e.inputVersion !== c.version ||
        e.policyVersion !== policyVersion
      )
        fail(
          409,
          "Run a fresh lender evaluation before recording a recommendation.",
        );
      if (
        b.policyIds.some(
          (pid) =>
            !e.results.some(
              (r) => r.policyId === pid && r.status === "Manual review",
            ),
        )
      )
        fail(
          400,
          "Select reviewed candidates without a known draft-criteria mismatch or amount-scope exclusion.",
        );
      const record = await artifact(req.user.tenantId, c.id, "recommendation", {
        ...b,
        inputVersion: c.version,
        createdBy: req.user.id,
        createdByName: req.user.name,
        status: "Awaiting approval",
        products: e.results
          .filter((r) => b.policyIds.includes(r.policyId))
          .map((r) => ({
            lender: r.lender,
            product: r.product,
            policyId: r.policyId,
          })),
        disclaimer:
          "Internal recommendation for further lender review; draft policy gaps remain open.",
      });
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        "Recommendation submitted",
        `${record.products.length} lender/product candidates`,
      );
      res.status(201).json(record);
    },
  );
  app.post(
    "/v1/recommendations/:id/review",
    auth,
    permit("approve"),
    async (req, res) => {
      const b = parse(
        z.object({
          decision: z.enum([
            "Approved for lender review",
            "Returned for more information",
          ]),
          note: z.string().trim().min(10).max(2000),
        }),
        req.body,
      );
      const r = unpack(
        await db.get(
          "SELECT * FROM artifacts WHERE id=? AND tenant_id=? AND kind=?",
          [req.params.id, req.user.tenantId, "recommendation"],
        ),
      );
      if (!r) fail(404, "Recommendation not found.");
      const row = await db.get(
        "SELECT application_id FROM artifacts WHERE id=? AND tenant_id=?",
        [r.id, req.user.tenantId],
      );
      const c = await getCase(req.user.tenantId, row.application_id);
      if (r.createdBy === req.user.id)
        fail(403, "A different approver must review this recommendation.");
      if (r.inputVersion !== c.version)
        fail(
          409,
          "This recommendation is stale. Request a new evaluation and recommendation.",
        );
      if (
        (await latest(req.user.tenantId, c.id, "recommendation"))?.id !== r.id
      )
        fail(409, "Review the latest recommendation.");
      const review = await artifact(req.user.tenantId, c.id, "review", {
        ...b,
        recommendationId: r.id,
        createdBy: req.user.id,
        createdByName: req.user.name,
      });
      await audit(req.user.tenantId, c.id, req.user.name, b.decision, b.note);
      res.json(review);
    },
  );
  app.post(
    "/v1/applications/:id/invitations",
    auth,
    permit("invite"),
    async (req, res) => {
      const b = parse(
        z.object({
          partyId: short,
          requestIds: z.array(short).min(1).max(50),
          includeBusiness: z.boolean().default(true),
        }),
        req.body,
      );
      const c = await getCase(req.user.tenantId, req.params.id);
      const party = c.parties.find((p) => p.id === b.partyId);
      if (!party) fail(400, "Select an application contact.");
      if (
        b.requestIds.some(
          (rid) =>
            !c.requests.some(
              (r) =>
                r.id === rid &&
                (r.subjectId === party.id ||
                  (b.includeBusiness && r.subjectId === "business")),
            ),
        )
      )
        fail(
          400,
          "The link can only request this person’s and authorized business documents.",
        );
      const token = randomBytes(32).toString("hex");
      const invitationId = id("invite");
      const expiry = new Date(Date.now() + 48 * 3600000).toISOString();
      await db.run(
        "INSERT INTO invitations(id,tenant_id,application_id,token_hash,expires_at,revoked,data) VALUES(?,?,?,?,?,?,?)",
        [
          invitationId,
          req.user.tenantId,
          c.id,
          hash(token),
          expiry,
          0,
          JSON.stringify({
            ...b,
            mobile: party.mobile,
            name: party.name,
            createdBy: req.user.id,
          }),
        ],
      );
      await audit(
        req.user.tenantId,
        c.id,
        req.user.name,
        "Customer upload invitation created",
        party.name,
      );
      res
        .status(201)
        .json({ id: invitationId, url: `/portal#${token}`, expiresAt: expiry });
    },
  );
  app.post(
    "/v1/invitations/:id/revoke",
    auth,
    permit("invite"),
    async (req, res) => {
      const r = await db.get(
        "SELECT application_id FROM invitations WHERE id=? AND tenant_id=?",
        [req.params.id, req.user.tenantId],
      );
      if (!r) fail(404, "Invitation not found.");
      await db.run(
        "UPDATE invitations SET revoked=1 WHERE id=? AND tenant_id=?",
        [req.params.id, req.user.tenantId],
      );
      await audit(
        req.user.tenantId,
        r.application_id,
        req.user.name,
        "Customer invitation revoked",
      );
      res.json({ ok: true });
    },
  );
  async function portalAuth(req, res, next) {
    const token = cookie(req, "portal");
    if (!token) fail(401, "Open your upload link to continue.");
    const row = await db.get(
      "SELECT * FROM portal_sessions WHERE id=? AND expires_at>?",
      [hash(token), now()],
    );
    if (!row) fail(401, "Your upload session expired. Reopen your link.");
    const invite = await db.get(
      "SELECT * FROM invitations WHERE id=? AND expires_at>? AND revoked=0",
      [row.invitation_id, now()],
    );
    if (!invite) fail(401, "This invitation has expired or been revoked.");
    req.portal = {
      ...JSON.parse(row.data),
      sessionId: row.id,
      invite: { ...invite, ...JSON.parse(invite.data) },
    };
    next();
  }
  app.get("/v1/portal/session", portalAuth, async (req, res) => {
    const p = req.portal;
    const workspace = unpack(
      await db.get("SELECT * FROM workspaces WHERE id=?", [p.invite.tenant_id]),
    );
    res.json({
      workspace: { name: workspace.name, accent: workspace.accent },
      maskedMobile: `••••••${p.invite.mobile.slice(-4)}`,
      mode,
      verified: !!p.verified,
      consented: !!p.consented,
      consentText: CONSENT_TEXT,
    });
  });
  app.post(
    "/v1/portal/exchange",
    rateLimit({ limit: 40, windowMs: 15 * 60000 }),
    async (req, res) => {
      const { token } = parse(
        z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }),
        req.body,
      );
      const inv = await db.get(
        "SELECT * FROM invitations WHERE token_hash=? AND revoked=0 AND expires_at>?",
        [hash(token), now()],
      );
      if (!inv) fail(404, "This upload link is invalid, expired or revoked.");
      const v = JSON.parse(inv.data),
        workspace = unpack(
          await db.get("SELECT * FROM workspaces WHERE id=?", [inv.tenant_id]),
        );
      const session = randomBytes(32).toString("hex");
      await db.run(
        "INSERT INTO portal_sessions(id,invitation_id,expires_at,data) VALUES(?,?,?,?)",
        [
          hash(session),
          inv.id,
          new Date(Date.now() + 30 * 60000).toISOString(),
          JSON.stringify({ verified: false, consented: false, attempts: 0 }),
        ],
      );
      setCookie(res, "portal", session, 30 * 60000);
      res.json({
        workspace: { name: workspace.name, accent: workspace.accent },
        maskedMobile: `••••••${v.mobile.slice(-4)}`,
        mode,
      });
    },
  );
  app.post(
    "/v1/portal/otp",
    rateLimit({ limit: 5, windowMs: 15 * 60000 }),
    portalAuth,
    async (req, res) => {
      const p = req.portal;
      const otp = randomInt(100000, 1000000).toString();
      await db.run("UPDATE portal_sessions SET data=? WHERE id=?", [
        JSON.stringify({
          verified: false,
          consented: false,
          otpHash: hash(otp),
          otpExpires: Date.now() + 5 * 60000,
          attempts: 0,
        }),
        p.sessionId,
      ]);
      res.json({
        demoCode: otp,
        message: "Demonstration code. No SMS was sent.",
        expiresIn: 300,
      });
    },
  );
  app.post("/v1/portal/otp/verify", portalAuth, async (req, res) => {
    const { code } = parse(
      z.object({ code: z.string().regex(/^\d{6}$/) }),
      req.body,
    );
    const p = req.portal;
    if (p.attempts >= 5 || !p.otpHash || p.otpExpires < Date.now())
      fail(429, "Code expired or attempt limit reached. Request a new code.");
    const attempts = p.attempts + 1;
    const valid = hash(code) === p.otpHash;
    if (!valid) {
      await db.run("UPDATE portal_sessions SET data=? WHERE id=?", [
        JSON.stringify({
          verified: false,
          consented: false,
          otpHash: p.otpHash,
          otpExpires: p.otpExpires,
          attempts,
        }),
        p.sessionId,
      ]);
      fail(400, "The code is incorrect.");
    }
    const rotated = randomBytes(32).toString("hex");
    await db.run("DELETE FROM portal_sessions WHERE id=?", [p.sessionId]);
    await db.run(
      "INSERT INTO portal_sessions(id,invitation_id,expires_at,data) VALUES(?,?,?,?)",
      [
        hash(rotated),
        p.invite.id,
        new Date(Date.now() + 30 * 60000).toISOString(),
        JSON.stringify({ verified: true, consented: false, attempts }),
      ],
    );
    setCookie(res, "portal", rotated, 30 * 60000);
    res.json({ ok: true, consentText: CONSENT_TEXT });
  });
  app.post("/v1/portal/consent", portalAuth, async (req, res) => {
    parse(z.object({ accepted: z.literal(true) }), req.body);
    const p = req.portal;
    if (!p.verified) fail(403, "Verify your mobile first.");
    const c = await getCase(p.invite.tenant_id, p.invite.application_id);
    const receiptIds = [];
    const subjects = new Set(
      c.requests
        .filter((r) => p.invite.requestIds.includes(r.id))
        .map((r) => r.subjectId),
    );
    for (const subjectId of subjects) {
      const receipt = {
        id: id("consent"),
        subjectId,
        partyId: p.invite.partyId,
        purpose: "document_collection",
        text: CONSENT_TEXT,
        textVersion: "collection-v1",
        source: "portal_otp_demo",
        createdAt: now(),
        withdrawn: false,
      };
      c.consents.push(receipt);
      receiptIds.push(receipt.id);
    }
    await saveCase(p.invite.tenant_id, c);
    await db.run("UPDATE portal_sessions SET data=? WHERE id=?", [
      JSON.stringify({ verified: true, consented: true, receiptIds }),
      p.sessionId,
    ]);
    await audit(
      p.invite.tenant_id,
      c.id,
      p.invite.name,
      "Portal document consent recorded",
      "Simulated mobile verification",
    );
    res.json({ ok: true });
  });
  app.post("/v1/portal/consent/withdraw", portalAuth, async (req, res) => {
    const p = req.portal;
    if (!p.verified) fail(403, "Verify your mobile first.");
    const c = await getCase(p.invite.tenant_id, p.invite.application_id);
    c.consents
      .filter((x) => p.receiptIds?.includes(x.id))
      .forEach((x) => {
        x.withdrawn = true;
        x.withdrawnAt = now();
      });
    await saveCase(p.invite.tenant_id, c);
    await db.run("UPDATE portal_sessions SET data=? WHERE id=?", [
      JSON.stringify({ verified: true, consented: false }),
      p.sessionId,
    ]);
    await audit(
      p.invite.tenant_id,
      c.id,
      p.invite.name,
      "Portal consent withdrawn",
    );
    res.json({ ok: true });
  });
  function verifyPortalConsent(p, c) {
    if (
      !p.verified ||
      !p.consented ||
      !p.receiptIds?.length ||
      !p.receiptIds.every((cid) =>
        c.consents.some((x) => x.id === cid && !x.withdrawn),
      )
    )
      fail(403, "Verify your mobile and provide document consent first.");
  }
  app.get("/v1/portal/requests", portalAuth, async (req, res) => {
    const p = req.portal;
    const c = await getCase(p.invite.tenant_id, p.invite.application_id);
    verifyPortalConsent(p, c);
    res.json({
      businessName: c.name,
      contactName: p.invite.name,
      requests: c.requests.filter((r) => p.invite.requestIds.includes(r.id)),
      accounts: c.bankAccounts,
      mode,
    });
  });
  app.post("/v1/portal/documents", portalAuth, upload, async (req, res) => {
    const p = req.portal;
    const c = await getCase(p.invite.tenant_id, p.invite.application_id);
    verifyPortalConsent(p, c);
    if (!p.invite.requestIds.includes(req.body.requestId))
      fail(403, "This request is not included in your link.");
    res.status(201).json(
      await storeDocument({
        tenant: p.invite.tenant_id,
        caseId: c.id,
        actor: p.invite.name,
        file: req.file,
        requestId: req.body.requestId,
        accountId: req.body.accountId,
        consented: true,
      }),
    );
  });
  app.get("/v1/integrations/kredy", auth, (req, res) =>
    res.json({
      configured: kredy.ready,
      environment: "uat",
      analyses: ["BSA", "GSTRA", "ITR", "ITR_CORP", "FINANCIAL"],
      bureau: "Contract pending",
      decision: "Contract pending",
      liveProcessing: false,
      message: kredy.ready
        ? "UAT client configured. Validate response mappings and test vectors before enabling processing."
        : "Awaiting dedicated UAT credentials and response fixtures.",
      policyVersion,
    }),
  );
  app.get("/v1/integrations/trulens", auth, (req, res) =>
    res.json(trulensStatus(trulens)),
  );
  app.post(
    "/v1/integrations/trulens/examples",
    auth,
    (req, res, next) => {
      if (!can(req.user, "admin") && !can(req.user, "analyse"))
        return res
          .status(403)
          .json({
            error:
              "An administrator or credit reviewer can run provider examples.",
          });
      next();
    },
    rateLimit({ limit: 30, windowMs: 60000 }),
    async (req, res) => {
      // No user payload, application ID or live-mode switch is accepted here.
      const { slug } = parse(
        z.object({ slug: z.enum(["pan-basic", "cibil-report"]) }).strict(),
        req.body,
      );
      const result = trulensExample(slug);
      await audit(
        req.user.tenantId,
        null,
        req.user.name,
        "TruLens example reviewed",
        `${slug}; local provider fixture; no network request; no application updated`,
      );
      res.json(result);
    },
  );
  app.post(
    "/v1/applications/:id/provider-jobs",
    auth,
    permit("analyse"),
    async (req, res) => {
      const c = await getCase(req.user.tenantId, req.params.id);
      const { operation } = parse(
        z.object({ operation: z.literal("available_analyses") }),
        req.body,
      );
      if (c.synthetic)
        fail(409, "Synthetic identities are never sent to Kredy.");
      if (!c.gstin) fail(409, "A verified GSTIN is required.");
      // Provider transmission is deliberately gated until separate Kredy-purpose consent exists.
      if (
        !c.consents.some(
          (x) => x.purpose === "kredy_processing" && !x.withdrawn,
        )
      )
        fail(
          409,
          "Kredy-purpose consent and UAT validation are pending. Document collection consent does not authorize provider transmission.",
        );
      const result = await kredy.available(c.gstin);
      res.json(
        await artifact(req.user.tenantId, c.id, "provider_job", {
          operation,
          result,
          createdBy: req.user.id,
        }),
      );
    },
  );
  registerCustomerRoutes(app, {
    db,
    mode,
    audit,
    getCase,
    saveCase,
    storeDocument,
    upload,
    uploadsDir,
    setCookie,
    applicationSchema,
    partySchema,
    consentText: CONSENT_TEXT,
  });
  app.use("/v1", (req, res) =>
    res.status(404).json({ error: "API endpoint not found." }),
  );
  const dist = resolve("dist");
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get("/{*path}", (req, res) =>
      res.sendFile(resolve(dist, "index.html")),
    );
  }
  app.use((err, req, res, next) => {
    if (err instanceof z.ZodError)
      return res.status(400).json({
        error: err.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      });
    if (err instanceof multer.MulterError)
      return res.status(400).json({
        error:
          err.code === "LIMIT_FILE_SIZE"
            ? "Each file must be 10 MB or smaller."
            : "Upload one file at a time.",
      });
    if (err.status && err.status < 600)
      return res.status(err.status).json({ error: err.message });
    if (err.type === "entity.too.large")
      return res.status(413).json({ error: "The request is too large." });
    console.error("Request failed", err.code || err.name);
    res.status(500).json({
      error:
        "The request could not be completed. Please retry or contact your administrator.",
    });
  });
  return { app, db, close: () => db.close() };
}
