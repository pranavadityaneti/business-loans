import { createHmac } from "node:crypto";
import { hash, fail } from "./security.js";
export function signRequest({
  url,
  method = "GET",
  bytes = "",
  fileDigests,
  key,
  secret,
  timestamp = Date.now().toString(),
}) {
  const u = new URL(url);
  const payloadHash = fileDigests?.join(",") ?? hash(bytes);
  const canonical = [
    timestamp,
    method.toUpperCase(),
    u.pathname + u.search,
    payloadHash,
  ].join("\n");
  return {
    "X-API-Key": key,
    "X-API-Timestamp": timestamp,
    "X-API-Signature": createHmac("sha256", secret)
      .update(canonical)
      .digest("hex"),
    ...(fileDigests ? { "X-Content-Sha256": payloadHash } : {}),
  };
}
export class KredyClient {
  constructor(config = {}, fetchImpl = fetch) {
    this.config = config;
    this.fetch = fetchImpl;
  }
  get ready() {
    const c = this.config;
    return !!(
      c.enabled &&
      c.baseUrl &&
      c.key &&
      c.secret &&
      c.environment === "uat"
    );
  }
  async request(method, path, { json, files, idempotencyKey } = {}) {
    if (!this.ready)
      fail(
        503,
        "Kredy UAT is not configured. Upload and manual verification remain available.",
      );
    const base = new URL(this.config.baseUrl);
    if (base.protocol !== "https:")
      fail(500, "Kredy requires an HTTPS base URL.");
    const url = `${base.href.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
    const bytes = json === undefined ? "" : JSON.stringify(json);
    let body = bytes || undefined;
    const headers = signRequest({
      url,
      method,
      bytes,
      fileDigests: files?.map((f) => hash(f.bytes)),
      key: this.config.key,
      secret: this.config.secret,
    });
    if (files) {
      body = new FormData();
      for (const f of files)
        body.append(
          "files",
          new Blob([f.bytes], { type: "application/pdf" }),
          f.name,
        );
    } else if (json !== undefined) headers["Content-Type"] = "application/json";
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
    let response;
    try {
      response = await this.fetch(url, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(30000),
        redirect: "error",
      });
    } catch {
      fail(
        502,
        "Kredy did not return a confirmed result. Reconcile the existing request before retrying.",
      );
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(
        `Kredy returned HTTP ${response.status}. Review the provider request before retrying.`,
      );
      error.status = 502;
      error.providerRequestId = data?.request_id;
      throw error;
    }
    return { status: response.status, body: data };
  }
  available(gstin) {
    return this.request(
      "GET",
      `entities/${encodeURIComponent(gstin)}/available-analyses`,
    );
  }
  async createOrder({ gstin, codes, employeeEmail, operationId }) {
    if (!this.config.allowChargeable || !this.config.clientId)
      fail(
        409,
        "Chargeable UAT orders are disabled until the client ID and billing authorization are configured.",
      );
    return this.request("POST", "analyses", {
      json: {
        gstin,
        analyses: codes,
        client_id: this.config.clientId,
        employee_email: employeeEmail,
        force_new: false,
      },
      idempotencyKey: operationId,
    });
  }
  upload(koId, files) {
    return this.request(
      "POST",
      `orders/${encodeURIComponent(koId)}/documents`,
      { files },
    );
  }
  startBsa(koId, period) {
    return this.request(
      "POST",
      `orders/${encodeURIComponent(koId)}/analyses/BSA/start`,
      { json: period },
    );
  }
  status(koId) {
    return this.request("GET", `orders/${encodeURIComponent(koId)}`);
  }
  result(koId, code = "BSA") {
    return this.request(
      "GET",
      `orders/${encodeURIComponent(koId)}/analyses/${encodeURIComponent(code)}/result`,
    );
  }
}
