import { z } from "zod";
import { randomBytes, randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { id, now, hash, fail, cookie, rateLimit } from "./security.js";
import { initialRequests, products } from "./seed.js";

const short = z.string().trim().min(1).max(180);
const mobile = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number.");
const pan = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{5}\d{4}[A-Z]$/)
  .or(z.literal(""));
const VERSION = z.object({ version: z.number().int().positive() });
const PROFILE_CONSENT =
  "I agree to this workspace storing my contact details and the information I provide to manage my business-loan applications. Document collection is authorized separately for each application. No credit-bureau enquiry or lender submission is authorized here.";
const maskPan = (value) =>
  value ? `${value.slice(0, 3)}••••${value.slice(-2)}` : "Not supplied";

export function registerCustomerRoutes(app, services) {
  const {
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
    consentText,
  } = services;
  const base = "/v1/customer/:workspace";
  const profileSchema = z.object({
    name: short,
    pan: pan.default(""),
    accepted: z.literal(true),
  });
  const customerPartySchema = partySchema.extend({
    shareholding: z.number().min(0).max(100).default(0),
  });
  const businessSchema = applicationSchema.omit({ parties: true });
  const blank = () => ({ name: "", pan: "" });
  const decode = (row) =>
    row ? { ...JSON.parse(row.data), id: row.id, mobile: row.mobile } : null;

  async function workspace(req, res, next) {
    const row = await db.get("SELECT * FROM workspaces WHERE id=?", [
      req.params.workspace,
    ]);
    if (!row) fail(404, "This application workspace is not available.");
    req.customerWorkspace = { ...JSON.parse(row.data), id: row.id };
    next();
  }
  async function auth(req, res, next) {
    const token = cookie(req, "customer");
    const row =
      token &&
      (await db.get(
        "SELECT * FROM customer_sessions WHERE id=? AND tenant_id=? AND expires_at>?",
        [hash(token), req.params.workspace, now()],
      ));
    if (!row || !row.customer_id)
      fail(401, "Verify your mobile number to continue.");
    const account = await db.get(
      "SELECT * FROM customer_accounts WHERE id=? AND tenant_id=?",
      [row.customer_id, req.params.workspace],
    );
    if (!account) fail(401, "Please sign in again.");
    req.customer = {
      ...decode(account),
      tenantId: row.tenant_id,
      sessionId: row.id,
    };
    next();
  }
  async function owned(req, lock = false) {
    const r = await db.get(
      "SELECT application_id FROM customer_applications WHERE tenant_id=? AND customer_id=? AND application_id=?",
      [req.params.workspace, req.customer.id, req.params.id],
    );
    if (!r) fail(404, "Application not found.");
    if (lock && db.kind === "postgres")
      await db.get(
        "SELECT id FROM applications WHERE tenant_id=? AND id=? FOR UPDATE",
        [req.params.workspace, r.application_id],
      );
    return getCase(req.params.workspace, r.application_id);
  }
  const allowedSubject = (c, subjectId) =>
    subjectId === "business" || subjectId === c.customer.partyId;
  function currentConsent(c) {
    return ["business", c.customer.partyId].every((subjectId) =>
      c.consents.some(
        (x) =>
          x.subjectId === subjectId &&
          x.purpose === "document_collection" &&
          x.source === "customer_self_service_demo" &&
          x.customerId === c.customer.id &&
          !x.withdrawn,
      ),
    );
  }
  function requireConsent(c) {
    if (!currentConsent(c))
      fail(403, "Provide document-collection consent before continuing.");
  }
  function addConsent(c) {
    for (const subjectId of ["business", c.customer.partyId])
      c.consents.push({
        id: id("consent"),
        subjectId,
        customerId: c.customer.id,
        purpose: "document_collection",
        text: consentText,
        textVersion: "collection-v1",
        source: "customer_self_service_demo",
        verification: "simulated_otp",
        createdAt: now(),
        withdrawn: false,
      });
  }
  function editable(c) {
    if (c.customer.submittedAt)
      fail(
        409,
        "This application has been submitted. The team can help with corrections; requested documents can still be uploaded.",
      );
  }
  function checkParties(parties, constitution) {
    if (new Set(parties.map((p) => p.mobile)).size !== parties.length)
      fail(400, "Each related person must have a distinct mobile number.");
    if (parties.reduce((sum, p) => sum + (p.shareholding || 0), 0) > 100.000001)
      fail(400, "Declared ownership cannot exceed 100%.");
    if (
      constitution !== "Sole Proprietorship" &&
      parties.some((p) => p.role === "Proprietor")
    )
      fail(
        400,
        "Use partner, director, owner or guarantor for this business type.",
      );
    if (
      constitution === "Sole Proprietorship" &&
      parties.filter((p) => p.role === "Proprietor").length !== 1
    )
      fail(400, "A sole proprietorship must have one proprietor.");
  }
  async function documentRows(tenant, caseId) {
    return (
      await db.all(
        "SELECT id,data,created_at FROM documents WHERE tenant_id=? AND application_id=? ORDER BY created_at DESC,id DESC",
        [tenant, caseId],
      )
    ).map((r) => ({
      ...JSON.parse(r.data),
      id: r.id,
      createdAt: r.created_at,
    }));
  }
  async function view(c) {
    const allDocs = await documentRows(c.customer.tenantId, c.id);
    const consented = currentConsent(c);
    const documents = consented
      ? allDocs
          .filter((d) => allowedSubject(c, d.subjectId))
          .map((d) => ({
            id: d.id,
            name: d.name,
            mime: d.mime,
            size: d.size,
            requestId: d.requestId,
            accountId: d.accountId,
            version: d.version,
            status: d.status,
            createdAt: d.createdAt,
          }))
      : [];
    let recommendations = [];
    if (c.customer.submittedAt) {
      const history = (
        await db.all(
          "SELECT kind,data FROM artifacts WHERE tenant_id=? AND application_id=? AND kind IN (?,?) ORDER BY created_at DESC,id DESC",
          [c.customer.tenantId, c.id, "recommendation", "review"],
        )
      ).map((r) => ({ ...JSON.parse(r.data), kind: r.kind }));
      const recommendation = history.find((r) => r.kind === "recommendation");
      const review =
        recommendation &&
        history.find(
          (r) =>
            r.kind === "review" && r.recommendationId === recommendation.id,
        );
      if (
        recommendation?.inputVersion === c.version &&
        review?.decision === "Approved for lender review"
      )
        recommendations = (recommendation.products || []).map((p) => ({
          lender: p.lender,
          product: p.product,
        }));
    }
    return {
      id: c.id,
      version: c.version,
      updatedAt: c.updatedAt,
      name: c.name,
      constitution: c.constitution,
      amount: c.amount,
      city: c.city,
      sector: c.sector,
      vintageMonths: c.vintageMonths,
      businessPan: c.businessPan,
      gstin: c.gstin,
      products: c.products,
      synthetic: c.synthetic,
      status: !c.customer.submittedAt
        ? "Draft"
        : recommendations.length
          ? "Review completed"
          : "Submitted for review",
      submittedAt: c.customer.submittedAt,
      consented,
      customerPartyId: c.customer.partyId,
      recommendations,
      parties: c.parties.map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        mobile:
          p.id === c.customer.partyId || p.source === "customer_declared"
            ? p.mobile
            : `••••••${p.mobile.slice(-4)}`,
        pan:
          p.id === c.customer.partyId || p.source === "customer_declared"
            ? p.pan
            : "",
        maskedPan: maskPan(p.pan),
        shareholding: p.shareholding ?? 0,
        verificationStatus: "Pending review",
        editable:
          !c.customer.submittedAt &&
          (p.id === c.customer.partyId || p.source === "customer_declared"),
      })),
      requests: c.requests
        .filter((r) => allowedSubject(c, r.subjectId))
        .map(({ id, label, type, subjectId, period, status }) => ({
          id,
          label,
          type,
          subjectId,
          period,
          status,
        })),
      otherPeoplePending: c.parties.filter((p) => p.id !== c.customer.partyId)
        .length,
      bankAccounts: c.bankAccounts.map(({ id, bank, last4 }) => ({
        id,
        bank,
        last4,
      })),
      documents,
    };
  }
  const respond = async (req, res) => res.json(await view(await owned(req)));
  async function change(req, fn) {
    return db.transaction(async () => {
      const c = await owned(req, true);
      const { version } = VERSION.parse(req.body);
      if (c.version !== version)
        fail(409, "Your application changed. Reload it before saving again.");
      await fn(c);
      return saveCase(req.params.workspace, c);
    });
  }

  app.get(`${base}/config`, workspace, (req, res) =>
    res.json({
      workspace: req.customerWorkspace,
      mode,
      products,
      maxAmount: 2000000,
      consentText,
      profileConsentText: PROFILE_CONSENT,
    }),
  );
  app.post(
    `${base}/auth/otp`,
    workspace,
    rateLimit({ limit: 5, windowMs: 15 * 60000 }),
    async (req, res) => {
      const b = z.object({ mobile }).parse(req.body);
      const token = randomBytes(32).toString("hex"),
        code = randomInt(100000, 1000000).toString();
      await db.run(
        "INSERT INTO customer_sessions(id,tenant_id,customer_id,expires_at,data) VALUES(?,?,?,?,?)",
        [
          hash(token),
          req.params.workspace,
          null,
          new Date(Date.now() + 10 * 60000).toISOString(),
          JSON.stringify({
            mobile: b.mobile,
            otpHash: hash(code),
            otpExpires: Date.now() + 5 * 60000,
            attempts: 0,
          }),
        ],
      );
      setCookie(res, "customer", token, 10 * 60000);
      res.json({
        demoCode: code,
        expiresIn: 300,
        maskedMobile: `••••••${b.mobile.slice(-4)}`,
        message: "Demo code only. No SMS has been sent.",
      });
    },
  );
  app.post(
    `${base}/auth/verify`,
    workspace,
    rateLimit({ limit: 30, windowMs: 15 * 60000 }),
    async (req, res) => {
      const { code } = z
        .object({ code: z.string().regex(/^\d{6}$/) })
        .parse(req.body);
      const token = cookie(req, "customer");
      if (!token) fail(401, "Request a mobile verification code first.");
      const result = await db.transaction(async () => {
        const row = await db.get(
          `SELECT * FROM customer_sessions WHERE id=? AND tenant_id=? AND expires_at>?${db.kind === "postgres" ? " FOR UPDATE" : ""}`,
          [hash(token), req.params.workspace, now()],
        );
        if (!row || row.customer_id)
          return { status: 401, error: "Request a new verification code." };
        const d = JSON.parse(row.data);
        if (d.attempts >= 5 || d.otpExpires < Date.now())
          return {
            status: 429,
            error: "Code expired or attempt limit reached. Request a new code.",
          };
        if (hash(code) !== d.otpHash) {
          await db.run("UPDATE customer_sessions SET data=? WHERE id=?", [
            JSON.stringify({ ...d, attempts: d.attempts + 1 }),
            row.id,
          ]);
          return { status: 400, error: "The verification code is incorrect." };
        }
        await db.run(
          "INSERT INTO customer_accounts(id,tenant_id,mobile,data) VALUES(?,?,?,?) ON CONFLICT(tenant_id,mobile) DO NOTHING",
          [
            id("customer"),
            req.params.workspace,
            d.mobile,
            JSON.stringify(blank()),
          ],
        );
        const account = await db.get(
          "SELECT * FROM customer_accounts WHERE tenant_id=? AND mobile=?",
          [req.params.workspace, d.mobile],
        );
        const rotated = randomBytes(32).toString("hex");
        await db.run("DELETE FROM customer_sessions WHERE id=?", [row.id]);
        await db.run(
          "INSERT INTO customer_sessions(id,tenant_id,customer_id,expires_at,data) VALUES(?,?,?,?,?)",
          [
            hash(rotated),
            req.params.workspace,
            account.id,
            new Date(Date.now() + 8 * 3600000).toISOString(),
            JSON.stringify({
              verifiedAt: now(),
              verification: "simulated_otp",
            }),
          ],
        );
        return { token: rotated, account: decode(account) };
      });
      if (result.error) fail(result.status, result.error);
      setCookie(res, "customer", result.token, 8 * 3600000);
      res.json({ customer: result.account, mode });
    },
  );
  app.get(`${base}/session`, auth, (req, res) =>
    res.json({
      customer: {
        id: req.customer.id,
        name: req.customer.name,
        pan: req.customer.pan,
        mobile: req.customer.mobile,
        profileComplete: !!req.customer.profileConsent,
      },
      mode,
    }),
  );
  app.post(`${base}/auth/logout`, auth, async (req, res) => {
    await db.run("DELETE FROM customer_sessions WHERE id=?", [
      req.customer.sessionId,
    ]);
    res.clearCookie("customer", { path: "/" });
    res.json({ ok: true });
  });
  app.put(`${base}/profile`, auth, async (req, res) => {
    const b = profileSchema.parse(req.body);
    const data = {
      name: b.name,
      pan: b.pan,
      profileConsent: {
        text: PROFILE_CONSENT,
        version: "customer-profile-v1",
        acceptedAt: now(),
        verification: "simulated_otp",
      },
    };
    await db.run(
      "UPDATE customer_accounts SET data=? WHERE id=? AND tenant_id=?",
      [JSON.stringify(data), req.customer.id, req.params.workspace],
    );
    res.json({
      customer: {
        id: req.customer.id,
        mobile: req.customer.mobile,
        ...data,
        profileComplete: true,
      },
    });
  });
  app.get(`${base}/applications`, auth, async (req, res) => {
    const rows = await db.all(
      "SELECT a.* FROM customer_applications ca JOIN applications a ON a.tenant_id=ca.tenant_id AND a.id=ca.application_id WHERE ca.tenant_id=? AND ca.customer_id=? ORDER BY a.updated_at DESC,a.id",
      [req.params.workspace, req.customer.id],
    );
    res.json(
      rows.map((r) => {
        const c = JSON.parse(r.data);
        return {
          id: r.id,
          name: c.name,
          constitution: c.constitution,
          amount: c.amount,
          products: c.products,
          synthetic: c.synthetic,
          status: c.customer.submittedAt ? "Submitted for review" : "Draft",
          submittedAt: c.customer.submittedAt,
          updatedAt: r.updated_at,
          maskedPan: maskPan(c.businessPan),
        };
      }),
    );
  });
  app.post(`${base}/applications`, auth, async (req, res) => {
    if (!req.customer.profileConsent)
      fail(409, "Complete your profile and consent first.");
    const b = businessSchema
      .extend({
        clientKey: z.string().uuid(),
        consent: z.literal(true),
        role: customerPartySchema.shape.role,
        shareholding: z.number().min(0).max(100),
      })
      .parse(req.body);
    const result = await db.transaction(async () => {
      // Serialise draft creation for this account; repeated client keys return the same case.
      if (db.kind === "postgres")
        await db.get(
          "SELECT id FROM customer_accounts WHERE id=? AND tenant_id=? FOR UPDATE",
          [req.customer.id, req.params.workspace],
        );
      const existing = await db.get(
        "SELECT application_id FROM customer_applications WHERE tenant_id=? AND customer_id=? AND client_key=?",
        [req.params.workspace, req.customer.id, b.clientKey],
      );
      if (existing)
        return getCase(req.params.workspace, existing.application_id);
      const party = {
        id: id("person"),
        name: req.customer.name,
        mobile: req.customer.mobile,
        pan: req.customer.pan,
        role: b.role,
        shareholding: b.shareholding,
        source: "customer_declared",
        bureau: null,
      };
      checkParties([party], b.constitution);
      const { clientKey, consent, role, shareholding, ...business } = b;
      const data = {
        ...business,
        parties: [party],
        stage: "Customer draft",
        createdAt: now(),
        requests: initialRequests([party]),
        bankAccounts: [],
        consents: [],
        facts: {},
        commercialBureau: null,
        notes: "",
        source: "customer_self_service",
        customer: {
          id: req.customer.id,
          tenantId: req.params.workspace,
          partyId: party.id,
          submittedAt: null,
          identityStatus: "Declared · pending verification",
        },
      };
      addConsent(data);
      const caseId = id("app");
      await db.run(
        "INSERT INTO applications(id,tenant_id,version,data,updated_at) VALUES(?,?,?,?,?)",
        [caseId, req.params.workspace, 1, JSON.stringify(data), now()],
      );
      await db.run(
        "INSERT INTO customer_applications(tenant_id,customer_id,application_id,client_key) VALUES(?,?,?,?)",
        [req.params.workspace, req.customer.id, caseId, clientKey],
      );
      await audit(
        req.params.workspace,
        caseId,
        req.customer.name,
        "Customer application started",
        "Declared details; simulated mobile verification; collection consent recorded.",
      );
      return getCase(req.params.workspace, caseId);
    });
    res.status(201).json(await view(result));
  });
  app.get(`${base}/applications/:id`, auth, respond);
  app.patch(`${base}/applications/:id`, auth, async (req, res) => {
    const b = businessSchema
      .omit({ synthetic: true })
      .partial()
      .extend(VERSION.shape)
      .parse(req.body);
    const c = await change(req, async (c) => {
      editable(c);
      requireConsent(c);
      const { version, ...changes } = b;
      Object.assign(c, changes);
      checkParties(c.parties, c.constitution);
      await audit(
        req.params.workspace,
        c.id,
        req.customer.name,
        "Customer business details saved",
        Object.keys(changes).join(", "),
      );
    });
    res.json(await view(c));
  });
  app.post(`${base}/applications/:id/parties`, auth, async (req, res) => {
    const b = customerPartySchema.parse(req.body);
    const c = await change(req, async (c) => {
      editable(c);
      requireConsent(c);
      if (c.parties.length >= 30)
        fail(400, "Contact the team to add more related people.");
      const p = {
        ...b,
        id: id("person"),
        bureau: null,
        source: "customer_declared",
      };
      c.parties.push(p);
      checkParties(c.parties, c.constitution);
      c.requests.push(
        ...initialRequests([p]).filter((r) => r.subjectId === p.id),
      );
      await audit(
        req.params.workspace,
        c.id,
        req.customer.name,
        "Customer related person added",
        "Separate identity verification and consent required.",
      );
    });
    res.status(201).json(await view(c));
  });
  app.patch(
    `${base}/applications/:id/parties/:person`,
    auth,
    async (req, res) => {
      const b = customerPartySchema.parse(req.body);
      const c = await change(req, async (c) => {
        editable(c);
        requireConsent(c);
        const p = c.parties.find(
          (p) => p.id === req.params.person && p.source === "customer_declared",
        );
        if (!p) fail(404, "This person cannot be edited here.");
        if (p.id === c.customer.partyId && b.mobile !== req.customer.mobile)
          fail(400, "Your contact mobile must match this verified session.");
        Object.assign(p, b);
        checkParties(c.parties, c.constitution);
        for (const r of c.requests.filter(
          (r) => r.subjectId === p.id && r.type === "pan",
        ))
          r.label = `${p.name} · PAN / identity`;
        await audit(
          req.params.workspace,
          c.id,
          req.customer.name,
          "Customer related person updated",
        );
      });
      res.json(await view(c));
    },
  );
  app.delete(
    `${base}/applications/:id/parties/:person`,
    auth,
    async (req, res) => {
      const c = await change(req, async (c) => {
        editable(c);
        requireConsent(c);
        if (req.params.person === c.customer.partyId)
          fail(400, "The applicant contact cannot be removed.");
        const p = c.parties.find(
          (p) => p.id === req.params.person && p.source === "customer_declared",
        );
        if (!p) fail(404, "Person not found.");
        if (
          (await documentRows(req.params.workspace, c.id)).some(
            (d) => d.subjectId === p.id,
          )
        )
          fail(
            409,
            "The team must review changes to a person with uploaded evidence.",
          );
        c.parties = c.parties.filter((p) => p.id !== req.params.person);
        c.requests = c.requests.filter(
          (r) => r.subjectId !== req.params.person,
        );
        await audit(
          req.params.workspace,
          c.id,
          req.customer.name,
          "Customer related person removed",
        );
      });
      res.json(await view(c));
    },
  );
  app.post(`${base}/applications/:id/bank-accounts`, auth, async (req, res) => {
    const b = z
      .object({ bank: short, last4: z.string().regex(/^\d{4}$/) })
      .parse(req.body);
    const c = await change(req, async (c) => {
      requireConsent(c);
      if (
        c.bankAccounts.some(
          (a) =>
            a.bank.toLowerCase() === b.bank.toLowerCase() &&
            a.last4 === b.last4,
        )
      )
        fail(409, "This business account is already registered.");
      c.bankAccounts.push({ ...b, id: id("acc") });
      for (const r of c.requests)
        if (r.type === "bank_statement" && r.status === "accepted")
          r.status = "outstanding";
      await audit(
        req.params.workspace,
        c.id,
        req.customer.name,
        "Customer business account added",
        `${b.bank} · ${b.last4}`,
      );
    });
    res.status(201).json(await view(c));
  });
  app.post(`${base}/applications/:id/consent`, auth, async (req, res) => {
    z.object({ accepted: z.literal(true) }).parse(req.body);
    const c = await change(req, async (c) => {
      if (!currentConsent(c)) addConsent(c);
      await audit(
        req.params.workspace,
        c.id,
        req.customer.name,
        "Customer collection consent renewed",
      );
    });
    res.json(await view(c));
  });
  app.post(
    `${base}/applications/:id/consent/withdraw`,
    auth,
    async (req, res) => {
      const c = await change(req, async (c) => {
        for (const r of c.consents.filter(
          (r) => r.customerId === req.customer.id && !r.withdrawn,
        )) {
          r.withdrawn = true;
          r.withdrawnAt = now();
        }
        await audit(
          req.params.workspace,
          c.id,
          req.customer.name,
          "Customer collection consent withdrawn",
        );
      });
      res.json(await view(c));
    },
  );
  app.post(
    `${base}/applications/:id/documents`,
    auth,
    upload,
    async (req, res) => {
      const version = z.coerce
        .number()
        .int()
        .positive()
        .parse(req.body.version);
      await db.transaction(async () => {
        const c = await owned(req, true);
        requireConsent(c);
        const request = c.requests.find((r) => r.id === req.body.requestId);
        if (!request || !allowedSubject(c, request.subjectId))
          fail(
            403,
            "This document request requires that person's separate upload link and consent.",
          );
        await storeDocument({
          tenant: req.params.workspace,
          caseId: c.id,
          actor: req.customer.name,
          file: req.file,
          requestId: request.id,
          accountId:
            request.type === "bank_statement" ? req.body.accountId : undefined,
          consented: true,
          expectedVersion: version,
        });
      });
      res.status(201).json(await view(await owned(req)));
    },
  );
  app.get(
    `${base}/applications/:id/documents/:document/preview`,
    auth,
    async (req, res) => {
      const c = await owned(req);
      requireConsent(c);
      const d = (await documentRows(req.params.workspace, c.id)).find(
        (d) => d.id === req.params.document && allowedSubject(c, d.subjectId),
      );
      if (!d) fail(404, "Document not found.");
      res.set({
        "Content-Type": d.mime,
        "Content-Disposition": `inline; filename="document.${d.mime === "application/pdf" ? "pdf" : d.mime === "image/png" ? "png" : "jpg"}"`,
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
      });
      res.send(await readFile(resolve(uploadsDir, d.storageKey)));
    },
  );
  app.post(`${base}/applications/:id/submit`, auth, async (req, res) => {
    const b = VERSION.extend({
      detailsConfirmed: z.literal(true),
      peopleConfirmed: z.literal(true),
      pendingReviewAcknowledged: z.literal(true),
    }).parse(req.body);
    const c = await db.transaction(async () => {
      const c = await owned(req, true);
      if (c.customer.submittedAt) return c;
      requireConsent(c);
      if (b.version !== c.version)
        fail(
          409,
          "Your application changed. Review the latest details before submitting.",
        );
      businessSchema.parse(c);
      checkParties(c.parties, c.constitution);
      const docs = await documentRows(req.params.workspace, c.id);
      c.customer.submittedAt = now();
      c.customer.submission = {
        submittedAt: c.customer.submittedAt,
        detailsConfirmed: true,
        peopleConfirmed: true,
        pendingReviewAcknowledged: true,
        inputVersion: c.version,
        business: {
          name: c.name,
          constitution: c.constitution,
          amount: c.amount,
          city: c.city,
          vintageMonths: c.vintageMonths,
          businessPan: c.businessPan,
          gstin: c.gstin,
          products: c.products,
        },
        parties: c.parties,
        bankAccounts: c.bankAccounts,
        documents: docs.map((d) => ({
          id: d.id,
          sha256: d.sha256,
          version: d.version,
        })),
        outstandingRequestIds: c.requests
          .filter((r) => r.status !== "accepted")
          .map((r) => r.id),
      };
      c.stage = "Submitted for review";
      await audit(
        req.params.workspace,
        c.id,
        req.customer.name,
        "Customer application submitted",
        "Submitted to the workspace for review. No lender submission or bureau enquiry performed.",
      );
      return saveCase(req.params.workspace, c);
    });
    res.json(await view(c));
  });
  app.get(
    `${base}/applications/:id/receipt`,
    auth,
    workspace,
    async (req, res) => {
      const c = await owned(req);
      if (!c.customer.submittedAt)
        fail(409, "Submit the application before downloading a receipt.");
      const b = c.customer.submission.business;
      const text = `${req.customerWorkspace.name} — Application receipt\n\nReference: ${c.id}\nBusiness: ${b.name}\nConstitution: ${b.constitution}\nRequested amount: INR ${b.amount.toLocaleString("en-IN")}\nProducts: ${b.products.join(", ")}\nSubmitted: ${new Date(c.customer.submittedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST\n\nReceived by the workspace for review. This is not a loan approval, lender offer or lender submission. Additional documents and verification may be requested.\n${c.synthetic ? "Synthetic sample application.\n" : ""}Mobile verification in this local draft uses a simulated OTP. No SMS or confirmation email has been sent.\n`;
      res
        .set({
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="${c.id}-receipt.txt"`,
        })
        .send(text);
    },
  );
}
