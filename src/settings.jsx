import React, { useEffect, useState } from "react";
import {
  Search,
  ChevronRight,
  ChevronDown,
  PlugZap,
  Check,
  ShieldCheck,
  Settings2,
  AlertTriangle,
  Users,
} from "lucide-react";
import { api, products, money, roles, can, initials } from "./lib";
import { Button, Badge, Field, Select, ErrorBox, useAction, Stat } from "./ui";
export function PolicyLibrary() {
  const [list, setList] = useState([]),
    [query, setQuery] = useState(""),
    [product, setProduct] = useState("All products"),
    [expanded, setExpanded] = useState(null),
    [issuesOnly, setIssuesOnly] = useState(false);
  const action = useAction();
  useEffect(() => {
    action.run(async () => setList(await api("/lender-products")));
  }, []);
  const rows = list.filter(
    (p) =>
      (product === "All products" || p.product === product) &&
      p.lender.toLowerCase().includes(query.toLowerCase()) &&
      (!issuesOnly || p.issues.length),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">SOURCE-BACKED CRITERIA</div>
          <h1>Lender policies</h1>
          <p>
            Three distinct products. Every supplied value stays connected to its
            source.
          </p>
        </div>
        <Badge tone="amber">Received 24 Nov 2026 · Draft</Badge>
      </div>
      <div className="stats-grid three">
        {products.map((p) => (
          <Stat
            key={p}
            label={p}
            value={list.filter((x) => x.product === p).length}
            detail="Lender–product entries"
          />
        ))}
      </div>
      <div className="message warning">
        <AlertTriangle size={18} />
        <span>
          Effective dates, applicability, credit-score subject scope and
          financial formulas remain unconfirmed. Source issues are flagged; no
          policies have been published.
        </span>
      </div>
      <ErrorBox error={action.error} />
      <section className="panel">
        <div className="table-toolbar">
          <label className="search">
            <Search size={18} />
            <input
              aria-label="Search policy library"
              placeholder="Find a lender…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="filters">
            <label className="compact-check">
              <input
                type="checkbox"
                checked={issuesOnly}
                onChange={(e) => setIssuesOnly(e.target.checked)}
              />
              Flagged entries
            </label>
            <Select
              aria-label="Policy product"
              value={product}
              onChange={(e) => setProduct(e.target.value)}
            >
              {["All products", ...products].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Lender</th>
                <th>Product</th>
                <th>Listed loan range</th>
                <th>Vintage</th>
                <th>Source issues</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <React.Fragment key={p.id}>
                  <tr>
                    <td>
                      <strong>{p.lender}</strong>
                    </td>
                    <td>{p.product}</td>
                    <td>
                      {money(p.quantities.loan_min_inr.value, true)} –{" "}
                      {money(p.quantities.loan_max_inr.value, true)}
                    </td>
                    <td>{p.quantities.business_vintage_months.value} months</td>
                    <td>
                      {p.issues.length ? (
                        <Badge tone="amber">{p.issues.length} flagged</Badge>
                      ) : (
                        <Badge>Definitions pending</Badge>
                      )}
                    </td>
                    <td>
                      <button
                        className="icon-button"
                        aria-label={`View ${p.lender} ${p.product} policy`}
                        onClick={() =>
                          setExpanded(expanded === p.id ? null : p.id)
                        }
                      >
                        {expanded === p.id ? (
                          <ChevronDown size={18} />
                        ) : (
                          <ChevronRight size={18} />
                        )}
                      </button>
                    </td>
                  </tr>
                  {expanded === p.id && (
                    <tr className="expanded-row">
                      <td colSpan="6">
                        <div className="padded">
                          <h3>
                            {p.lender} · {p.product}
                          </h3>
                          <p className="help">
                            Source sheet: {p.sheet}, row {p.row}. Values below
                            preserve the workbook. Percent-formatted numeric
                            cells are displayed with their underlying fraction
                            alongside them.
                          </p>
                          {p.issues.map((x) => (
                            <div className="policy-issue" key={x}>
                              <AlertTriangle size={16} />
                              {x}
                            </div>
                          ))}
                          <div className="source-grid">
                            {Object.entries(p.raw)
                              .filter(
                                ([k]) =>
                                  !["source_serial", "lender_label"].includes(
                                    k,
                                  ),
                              )
                              .map(([k, v]) => (
                                <div key={k}>
                                  <small>{k.replaceAll("_", " ")}</small>
                                  <strong>
                                    {typeof v.raw === "number" &&
                                    v.number_format.includes("%")
                                      ? `${Number((v.raw * 100).toFixed(4))}% (raw ${v.raw})`
                                      : (v.raw ?? "Not supplied")}
                                  </strong>
                                  <span>
                                    {p.sheet}!{v.cell}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          Showing {rows.length} of {list.length} entries
          <span>Platform cap remains ₹20 lakh</span>
        </div>
      </section>
    </>
  );
}
export function Integrations({ session }) {
  const [data, setData] = useState(null);
  const [trulens, setTrulens] = useState(null);
  const [example, setExample] = useState(null);
  const action = useAction();
  const exampleAction = useAction();
  const mayRunExample =
    can(session.user, "admin") || can(session.user, "analyse");
  useEffect(() => {
    action.run(async () => {
      const [kredyData, trulensData] = await Promise.all([
        api("/integrations/kredy"),
        api("/integrations/trulens"),
      ]);
      setData(kredyData);
      setTrulens(trulensData);
    });
  }, []);
  function runExample(slug) {
    setExample(null);
    exampleAction.run(async () => {
      setExample(
        await api("/integrations/trulens/examples", {
          method: "POST",
          body: JSON.stringify({ slug }),
        }),
      );
    });
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">DATA & ANALYSIS</div>
          <h1>Integrations</h1>
          <p>
            Review provider coverage and test sample responses before connecting
            applicant checks.
          </p>
        </div>
      </div>
      <ErrorBox error={action.error} />
      <section className="panel padded integration-hero">
        <div className="provider-mark">K</div>
        <div>
          <h2>Kredy</h2>
          <p>GST · Bank statements · ITR · Financials</p>
        </div>
        <Badge tone="amber">
          {data?.configured
            ? "UAT configured · validation pending"
            : "Awaiting UAT configuration"}
        </Badge>
      </section>
      <section className="panel padded top-gap">
        <div className="section-heading">
          <div>
            <h2>TruLens</h2>
            <p>PAN verification and personal credit reports</p>
          </div>
          <Badge tone="amber">Live checks disabled</Badge>
        </div>
        <p>
          PAN and personal bureau APIs are enabled in the provider portal. The
          provider's PAN mock passed on 24 Nov 2026. This confirms the example
          format; our application has not yet verified an applicant through
          TruLens.
        </p>
        <div className="message info">
          <ShieldCheck size={18} />
          <span>
            Server credentials:{" "}
            {trulens?.configured ? "present; not validated" : "not configured"}.{" "}
            Authentication needs confirmation because the provider's two
            instructions differ. Examples below run locally, with no charge or
            applicant data sent.
          </span>
        </div>
        {trulens && (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Check</th>
                  <th>Provider access</th>
                  <th>Current coverage</th>
                </tr>
              </thead>
              <tbody>
                {trulens.capabilities.map((item) => (
                  <tr key={item.name}>
                    <td>
                      <strong>{item.name}</strong>
                    </td>
                    <td>{item.access}</td>
                    <td>{item.implementation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted">
          Access was reviewed on 24 Nov 2026; this is not a live account-status
          check.
        </p>
        <div className="button-row">
          <Button
            disabled={!mayRunExample || exampleAction.busy}
            onClick={() => runExample("pan-basic")}
          >
            Test PAN example
          </Button>
          <Button
            variant="secondary"
            disabled={!mayRunExample || exampleAction.busy}
            onClick={() => runExample("cibil-report")}
          >
            Test CIBIL example
          </Button>
        </div>
        {!mayRunExample && (
          <p>
            An administrator, credit analyst or approver can run these examples.
          </p>
        )}
        <ErrorBox error={exampleAction.error} />
        {example && (
          <div className="trulens-result top-gap" aria-live="polite">
            <div className="section-heading">
              <h3>
                {example.slug === "pan-basic"
                  ? "PAN example result"
                  : "Personal CIBIL example result"}
              </h3>
              <Badge tone="amber">Local example · no applicant updated</Badge>
            </div>
            {example.normalized.kind === "pan" ? (
              <p>
                <strong>{example.normalized.name || "Name unavailable"}</strong>{" "}
                · {example.normalized.category || "Category unavailable"}. PAN
                matches the provider's sample request:{" "}
                {example.normalized.panMatched ? "Yes" : "Review required"}.
              </p>
            ) : (
              <p>
                Example score:{" "}
                <strong>{example.normalized.score ?? "Unavailable"}</strong>.{" "}
                DPD and bounce instances:{" "}
                <strong>Unknown — manual review</strong>.
              </p>
            )}
            <ul>
              {example.normalized.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
            <p>
              Source: provider-published example. No applicant assessment or
              lender recommendation is changed.
            </p>
            <details>
              <summary>View provider example response</summary>
              <pre>{JSON.stringify(example.response, null, 2)}</pre>
            </details>
          </div>
        )}
      </section>
      <div className="detail-grid top-gap">
        <section className="panel padded">
          <h3>Available in this draft</h3>
          {[
            "Application and related-person records",
            "Real document upload, preview and version tracking",
            "Manually verified financial inputs",
            "Synthetic sample analysis with account consolidation",
            "96 source-backed lender–product references",
            "Customer consent, simulated OTP and scoped upload links",
            "Analyst shortlist and separate approver review",
          ].map((x) => (
            <div className="capability" key={x}>
              <Check size={17} />
              {x}
            </div>
          ))}
        </section>
        <section className="panel padded">
          <h3>Live processing dependencies</h3>
          {[
            [
              "Financial analyses",
              "Dedicated UAT credentials, test vectors and response fixtures",
            ],
            [
              "Personal bureau",
              "TruLens test credentials, confirmed authentication, subject-specific consent and complete repayment fixtures",
            ],
            [
              "Commercial bureau",
              "Separate corporate PAN contract; personal CIBIL does not establish company bureau status",
            ],
            [
              "Lender decisions",
              "Kredy decision API and policy-version support",
            ],
            [
              "Customer SMS",
              "Live SMS provider; current OTP is explicitly simulated",
            ],
            [
              "Document security",
              "Malware scanning and deployment storage controls",
            ],
          ].map(([name, detail]) => (
            <div className="integration-gap" key={name}>
              <strong>{name}</strong>
              <p>{detail}</p>
              <Badge tone="amber">Pending</Badge>
            </div>
          ))}
        </section>
      </div>
      <div className="message info">
        <ShieldCheck size={18} />
        <span>
          Provider keys stay on the backend. No real bureau enquiry or
          chargeable analysis has been made. The PAN test in the TruLens portal
          returned a mock response; the examples here use saved provider
          examples.
        </span>
      </div>
    </>
  );
}
export function Settings({ session, onUpdate }) {
  const [members, setMembers] = useState([]),
    [form, setForm] = useState({
      name: session.workspace.name,
      initials: session.workspace.initials,
      accent: session.workspace.accent,
    }),
    [saved, setSaved] = useState(false);
  const action = useAction();
  useEffect(() => {
    action.run(async () => setMembers(await api("/members")));
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">YOUR FINTECH WORKSPACE</div>
          <h1>Team & workspace</h1>
          <p>
            Workspace branding and role-based access stay separate for each
            fintech.
          </p>
        </div>
        <Badge tone="green">{session.workspace.id}</Badge>
      </div>
      <ErrorBox error={action.error} />
      <div className="detail-grid">
        <section className="panel padded">
          <div className="section-heading">
            <h2>Workspace identity</h2>
            <Settings2 size={20} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              action.run(async () => {
                await api("/workspace", {
                  method: "PATCH",
                  body: JSON.stringify(form),
                });
                await onUpdate();
                setSaved(true);
              });
            }}
          >
            <Field
              label="Brand name"
              required
              disabled={!can(session.user, "admin")}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <div className="form-grid">
              <Field
                label="Initials"
                maxLength={3}
                required
                disabled={!can(session.user, "admin")}
                value={form.initials}
                onChange={(e) => setForm({ ...form, initials: e.target.value })}
              />
              <Field
                label="Accent colour"
                type="color"
                disabled={!can(session.user, "admin")}
                value={form.accent}
                onChange={(e) => setForm({ ...form, accent: e.target.value })}
              />
            </div>
            {can(session.user, "admin") ? (
              <div className="button-row">
                <Button busy={action.busy}>Save branding</Button>
                {saved && <Badge tone="green">Saved</Badge>}
              </div>
            ) : (
              <p className="help">
                An administrator can change workspace branding.
              </p>
            )}
          </form>
        </section>
        <section className="panel padded">
          <div className="section-heading">
            <h2>Workspace team</h2>
            <Badge>{members.length} members</Badge>
          </div>
          {members.map((m) => (
            <div className="team-member" key={m.id}>
              <span className="avatar">{initials(m.name)}</span>
              <div>
                <strong>{m.name}</strong>
                <small>{m.email}</small>
              </div>
              <Badge>{roles[m.roles[0]]}</Badge>
            </div>
          ))}
        </section>
      </div>
      <div className="message info">
        Use “Switch demo user” in the sidebar to exercise Operations, Credit
        analyst, Approver, Administrator and View only. Summit Finance
        demonstrates a separate workspace.
      </div>
    </>
  );
}
