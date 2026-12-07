import React, { useEffect, useState } from "react";
import {
  ChevronRight,
  Building2,
  Plus,
  Upload,
  Link2,
  Play,
  Check,
  Circle,
  FileText,
  Eye,
  ShieldCheck,
  UserRound,
  CreditCard,
  X,
  Copy,
  RefreshCw,
  ClipboardCheck,
} from "lucide-react";
import { api, post, money, date, products, can, initials } from "./lib";
import {
  Button,
  Badge,
  Field,
  Select,
  ErrorBox,
  Empty,
  Modal,
  useAction,
  Stat,
  Status,
} from "./ui";
import { Financials, FactForm } from "./financials";
import { LenderFit, Review } from "./review";

export function NewApplication({ onClose, onCreated }) {
  const [step, setStep] = useState(0),
    [data, setData] = useState({
      name: "",
      constitution: "Private Limited",
      amount: 1000000,
      city: "",
      sector: "manufacturing",
      vintageMonths: 36,
      businessPan: "",
      gstin: "",
      products: [...products],
      synthetic: false,
      parties: [{ name: "", role: "Director", mobile: "", pan: "" }],
    });
  const action = useAction();
  const change = (key, value) => setData((d) => ({ ...d, [key]: value }));
  return (
    <Modal
      title="New business application"
      subtitle="One business, all related people, and the right product options."
      onClose={onClose}
      wide
    >
      <div className="form-steps">
        {["Business", "Related people", "Products & review"].map((s, i) => (
          <span className={i === step ? "active" : ""} key={s}>
            {i + 1}
            <b>{s}</b>
          </span>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 2) setStep(step + 1);
          else action.run(() => post("/applications", data).then(onCreated));
        }}
      >
        <div className="modal-body">
          <ErrorBox error={action.error} />
          {step === 0 ? (
            <>
              <div className="form-grid">
                <Field
                  label="Business name"
                  required
                  value={data.name}
                  onChange={(e) => change("name", e.target.value)}
                  placeholder="Registered or trading name"
                />
                <Field label="Business constitution">
                  <Select
                    value={data.constitution}
                    onChange={(e) => change("constitution", e.target.value)}
                  >
                    {[
                      "Sole Proprietorship",
                      "Partnership",
                      "LLP",
                      "Private Limited",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label="Requested amount (₹)"
                  type="number"
                  min="1"
                  max="2000000"
                  required
                  value={data.amount}
                  onChange={(e) => change("amount", +e.target.value)}
                  hint="Unsecured business loans · maximum ₹20 lakh"
                />
                <Field
                  label="City"
                  required
                  value={data.city}
                  onChange={(e) => change("city", e.target.value)}
                />
                <Field label="Business activity">
                  <Select
                    value={data.sector}
                    onChange={(e) => change("sector", e.target.value)}
                  >
                    {["retail", "wholesale", "manufacturing", "services"].map(
                      (x) => (
                        <option key={x} value={x}>
                          {x[0].toUpperCase() + x.slice(1)}
                        </option>
                      ),
                    )}
                  </Select>
                </Field>
                <Field
                  label="Business vintage (completed months)"
                  type="number"
                  min="0"
                  max="1200"
                  required
                  value={data.vintageMonths}
                  onChange={(e) => change("vintageMonths", +e.target.value)}
                />
                <Field
                  label="Business PAN (optional)"
                  maxLength={10}
                  value={data.businessPan}
                  onChange={(e) =>
                    change("businessPan", e.target.value.toUpperCase())
                  }
                />
                <Field
                  label="GSTIN (optional)"
                  maxLength={15}
                  value={data.gstin}
                  onChange={(e) =>
                    change("gstin", e.target.value.toUpperCase())
                  }
                />
              </div>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={data.synthetic}
                  onChange={(e) => change("synthetic", e.target.checked)}
                />
                <span>
                  This is a synthetic test case.
                  <small>
                    Enables clearly labelled sample analysis. Keep this off for
                    real applicants.
                  </small>
                </span>
              </label>
            </>
          ) : step === 1 ? (
            <>
              <p className="help">
                Include every partner or director, selected owners and
                guarantors. Additional people can be added later.
              </p>
              {data.parties.map((p, i) => (
                <div className="party-form" key={i}>
                  <div className="section-heading">
                    <h3>Person {i + 1}</h3>
                    {i > 0 && (
                      <button
                        type="button"
                        className="text-button danger"
                        onClick={() =>
                          change(
                            "parties",
                            data.parties.filter((_, j) => j !== i),
                          )
                        }
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <PartyFields
                    party={p}
                    set={(p) =>
                      change(
                        "parties",
                        data.parties.map((old, j) => (j === i ? p : old)),
                      )
                    }
                  />
                </div>
              ))}
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  change("parties", [
                    ...data.parties,
                    { name: "", role: "Director", mobile: "", pan: "" },
                  ])
                }
              >
                <Plus size={16} />
                Add related person
              </Button>
            </>
          ) : (
            <>
              <div className="summary-strip">
                <Building2 size={24} />
                <div>
                  <strong>{data.name}</strong>
                  <p>
                    {data.constitution} · {data.city} · {money(data.amount)}
                  </p>
                </div>
                <Badge tone={data.synthetic ? "amber" : "neutral"}>
                  {data.synthetic ? "Synthetic case" : "Real applicant"}
                </Badge>
              </div>
              <h3>Products to assess</h3>
              <p className="help">
                These are separate products. The business does not have to meet
                all three sets of criteria.
              </p>
              <div className="product-choices">
                {products.map((p) => (
                  <label
                    key={p}
                    className={data.products.includes(p) ? "selected" : ""}
                  >
                    <input
                      type="checkbox"
                      checked={data.products.includes(p)}
                      onChange={(e) =>
                        change(
                          "products",
                          e.target.checked
                            ? [...data.products, p]
                            : data.products.filter((x) => x !== p),
                        )
                      }
                    />
                    <span>
                      <strong>{p}</strong>
                      <small>
                        {p === "GST Surrogate"
                          ? "GST turnover and sector margins"
                          : p === "Banking"
                            ? "Account activity and cash flow"
                            : "Income and financial statements"}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
              <div className="message info">
                <ShieldCheck size={18} />
                <span>
                  Documents, consent and verified financial inputs are collected
                  after creation. All lender policies begin in draft review.
                </span>
              </div>
            </>
          )}
        </div>
        <div className="modal-footer">
          <Button
            type="button"
            variant="ghost"
            onClick={() => (step ? setStep(step - 1) : onClose())}
          >
            {step ? "Back" : "Cancel"}
          </Button>
          <Button
            type="submit"
            busy={action.busy}
            disabled={step === 2 && !data.products.length}
          >
            {step === 2 ? "Create application" : "Continue"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
function PartyFields({ party: p, set }) {
  return (
    <div className="form-grid">
      <Field
        label="Full name"
        required
        value={p.name}
        onChange={(e) => set({ ...p, name: e.target.value })}
      />
      <Field label="Relationship">
        <Select
          value={p.role}
          onChange={(e) => set({ ...p, role: e.target.value })}
        >
          {["Proprietor", "Partner", "Director", "Owner", "Guarantor"].map(
            (r) => (
              <option key={r}>{r}</option>
            ),
          )}
        </Select>
      </Field>
      <Field
        label="Mobile number"
        type="tel"
        pattern="[6-9][0-9]{9}"
        maxLength={10}
        required
        value={p.mobile}
        onChange={(e) => set({ ...p, mobile: e.target.value })}
      />
      <Field
        label="Personal PAN (optional)"
        maxLength={10}
        value={p.pan}
        onChange={(e) => set({ ...p, pan: e.target.value.toUpperCase() })}
      />
    </div>
  );
}

export function ApplicationDetail({ id, user, navigate, onChanged }) {
  const [c, setCase] = useState(null),
    [tab, setTab] = useState("Overview"),
    [dialog, setDialog] = useState(null),
    [preview, setPreview] = useState(null);
  const action = useAction();
  const reload = async () => {
    setCase(await api(`/applications/${id}`));
    await onChanged();
  };
  useEffect(() => {
    action.run(reload);
  }, [id]);
  if (!c)
    return (
      <>
        <ErrorBox error={action.error} />
        <Empty
          title="Opening application"
          description="Loading business, evidence and review history…"
        />
      </>
    );
  const analysis = c.artifacts.find((x) => x.kind === "analysis");
  const recommendation = c.artifacts.find((x) => x.kind === "recommendation");
  const stages = [
    "Application",
    "People & consent",
    "Documents",
    "Analysis",
    "Review",
    "Recommendation",
  ];
  const current = recommendation
    ? 5
    : analysis
      ? 4
      : c.documents.length
        ? 2
        : c.consents.length
          ? 2
          : 1;
  const completion = [
    true,
    c.parties.every((p) =>
      c.consents.some((x) => x.subjectId === p.id && !x.withdrawn),
    ) && c.consents.some((x) => x.subjectId === "business" && !x.withdrawn),
    c.requests.length > 0 && c.requests.every((r) => r.status === "accepted"),
    !!analysis,
    !!recommendation,
    c.artifacts.some(
      (a) =>
        a.kind === "review" &&
        a.recommendationId === recommendation?.id &&
        a.decision === "Approved for lender review",
    ),
  ];
  return (
    <>
      <button className="back-link" onClick={() => navigate("/")}>
        Applications <ChevronRight size={14} />
        <span>{c.id.replace("app_", "").slice(0, 12).toUpperCase()}</span>
      </button>
      <div className="case-heading">
        <div className="case-title">
          <span className="case-avatar">
            <Building2 size={28} />
          </span>
          <div>
            <div className="title-with-badge">
              <h1>{c.name}</h1>
              {c.synthetic && <Badge tone="amber">Sample case</Badge>}
            </div>
            <p>
              {c.constitution}
              <span>·</span>
              {c.city}
              <span>·</span>
              {Math.floor(c.vintageMonths / 12)} years {c.vintageMonths % 12}{" "}
              months in business
            </p>
          </div>
        </div>
        <div className="case-amount">
          <small>Requested funding</small>
          <strong>{money(c.amount)}</strong>
        </div>
      </div>
      <div className="journey">
        {stages.map((s, i) => (
          <div
            key={s}
            className={completion[i] ? "done" : i === current ? "current" : ""}
          >
            <span>{completion[i] ? <Check size={14} /> : i + 1}</span>
            {s}
          </div>
        ))}
      </div>
      <div className="case-actions">
        <div className="case-products">
          {c.products.map((p) => (
            <Badge key={p}>{p}</Badge>
          ))}
        </div>
        <div className="button-row">
          {can(user, "invite") && (
            <Button variant="secondary" onClick={() => setDialog("invite")}>
              <Link2 size={16} />
              Customer upload link
            </Button>
          )}
          {can(user, "analyse") && (
            <Button onClick={() => setDialog("analysis")}>
              <Play size={15} />
              Run analysis
            </Button>
          )}
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Application sections">
        {[
          "Overview",
          "Documents",
          "Financials",
          "People & bureau",
          "Lender fit",
          "Review",
          "History",
        ].map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t}
            {t === "Documents" && <span>{c.documents.length}</span>}
          </button>
        ))}
      </div>
      <ErrorBox error={action.error} />
      {tab === "Overview" ? (
        <Overview c={c} user={user} open={setDialog} setTab={setTab} />
      ) : tab === "Documents" ? (
        <Documents
          c={c}
          user={user}
          open={setDialog}
          preview={setPreview}
          reload={reload}
        />
      ) : tab === "Financials" ? (
        <Financials c={c} user={user} open={setDialog} reload={reload} />
      ) : tab === "People & bureau" ? (
        <People c={c} user={user} open={setDialog} />
      ) : tab === "Lender fit" ? (
        <LenderFit
          c={c}
          user={user}
          reload={reload}
          toReview={() => setTab("Review")}
        />
      ) : tab === "Review" ? (
        <Review
          c={c}
          user={user}
          reload={reload}
          toLenders={() => setTab("Lender fit")}
        />
      ) : (
        <History c={c} />
      )}
      {dialog === "edit" && (
        <SimpleForm
          title="Edit business details"
          subtitle="Changing case inputs makes prior evaluations and recommendations stale."
          onClose={() => setDialog(null)}
          initial={{
            name: c.name,
            amount: c.amount,
            city: c.city,
            vintageMonths: c.vintageMonths,
            businessPan: c.synthetic ? "" : c.businessPan || "",
            gstin: c.synthetic ? "" : c.gstin || "",
            products: c.products,
          }}
          submit={async (d) => {
            await api(`/applications/${id}`, {
              method: "PATCH",
              body: JSON.stringify({ ...d, version: c.version }),
            });
            await reload();
            setDialog(null);
          }}
        >
          {(d, set) => (
            <>
              <div className="form-grid">
                <Field
                  label="Business name"
                  required
                  value={d.name}
                  onChange={(e) => set({ ...d, name: e.target.value })}
                />
                <Field
                  label="Requested amount (₹)"
                  type="number"
                  min="1"
                  max="2000000"
                  required
                  value={d.amount}
                  onChange={(e) => set({ ...d, amount: +e.target.value })}
                />
                <Field
                  label="City"
                  required
                  value={d.city}
                  onChange={(e) => set({ ...d, city: e.target.value })}
                />
                <Field
                  label="Vintage (completed months)"
                  type="number"
                  min="0"
                  required
                  value={d.vintageMonths}
                  onChange={(e) =>
                    set({ ...d, vintageMonths: +e.target.value })
                  }
                />
                <Field
                  label="Business PAN"
                  value={d.businessPan}
                  onChange={(e) =>
                    set({ ...d, businessPan: e.target.value.toUpperCase() })
                  }
                />
                <Field
                  label="GSTIN"
                  value={d.gstin}
                  onChange={(e) =>
                    set({ ...d, gstin: e.target.value.toUpperCase() })
                  }
                />
              </div>
              <h3>Products to assess</h3>
              {products.map((p) => (
                <label className="check-row" key={p}>
                  <input
                    type="checkbox"
                    checked={d.products.includes(p)}
                    onChange={(e) =>
                      set({
                        ...d,
                        products: e.target.checked
                          ? [...d.products, p]
                          : d.products.filter((x) => x !== p),
                      })
                    }
                  />
                  <span>{p}</span>
                </label>
              ))}
            </>
          )}
        </SimpleForm>
      )}
      {dialog === "request" && (
        <SimpleForm
          title="Request another document"
          onClose={() => setDialog(null)}
          initial={{
            label: "",
            type: "other",
            subjectId: "business",
            period: "",
          }}
          submit={async (d) => {
            await post(`/applications/${id}/document-requests`, d);
            await reload();
            setDialog(null);
          }}
        >
          {(d, set) => (
            <>
              <Field
                label="Document name"
                required
                value={d.label}
                onChange={(e) => set({ ...d, label: e.target.value })}
              />
              <Field label="Document type">
                <Select
                  value={d.type}
                  onChange={(e) => set({ ...d, type: e.target.value })}
                >
                  {["bank_statement", "gst", "itr", "pan", "other"].map((t) => (
                    <option key={t} value={t}>
                      {t.replace("_", " ")}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Subject">
                <Select
                  value={d.subjectId}
                  onChange={(e) => set({ ...d, subjectId: e.target.value })}
                >
                  <option value="business">Business</option>
                  {c.parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Required period / purpose"
                required
                value={d.period}
                onChange={(e) => set({ ...d, period: e.target.value })}
                placeholder="For example: FY 2025–26, selected lender follow-up"
              />
            </>
          )}
        </SimpleForm>
      )}
      {dialog === "createParty" && (
        <SimpleForm
          title="Add related person"
          onClose={() => setDialog(null)}
          submit={async (data) => {
            await post(`/applications/${id}/parties`, data);
            await reload();
            setDialog(null);
          }}
          initial={{ name: "", role: "Director", mobile: "", pan: "" }}
        >
          {(data, set) => <PartyFields party={data} set={set} />}
        </SimpleForm>
      )}
      {dialog === "account" && (
        <SimpleForm
          title="Register a business bank account"
          onClose={() => setDialog(null)}
          submit={async (d) => {
            await post(`/applications/${id}/bank-accounts`, d);
            await reload();
            setDialog(null);
          }}
          initial={{ bank: "", last4: "" }}
        >
          {(d, set) => (
            <div className="form-grid">
              <Field
                label="Bank name"
                required
                value={d.bank}
                onChange={(e) => set({ ...d, bank: e.target.value })}
              />
              <Field
                label="Last four account digits"
                pattern="[0-9]{4}"
                maxLength={4}
                required
                value={d.last4}
                onChange={(e) => set({ ...d, last4: e.target.value })}
              />
            </div>
          )}
        </SimpleForm>
      )}
      {dialog === "consent" && (
        <ConsentForm c={c} onClose={() => setDialog(null)} onSaved={reload} />
      )}
      {dialog === "upload" && (
        <UploadForm c={c} onClose={() => setDialog(null)} onSaved={reload} />
      )}
      {dialog === "invite" && (
        <InviteForm c={c} onClose={() => setDialog(null)} onSaved={reload} />
      )}
      {dialog === "fact" && (
        <FactForm c={c} onClose={() => setDialog(null)} onSaved={reload} />
      )}
      {dialog === "analysis" && (
        <Modal
          title="Run financial analysis"
          subtitle="Choose a source. Sample figures are never extracted from your uploaded documents."
          onClose={() => setDialog(null)}
        >
          <div className="modal-body">
            <ErrorBox error={action.error} />
            <div className="analysis-options">
              {c.synthetic && (
                <button
                  disabled={action.busy}
                  onClick={() =>
                    action.run(async () => {
                      await post(`/applications/${id}/analyses`, {
                        mode: "sample",
                      });
                      await reload();
                      setDialog(null);
                      setTab("Financials");
                    })
                  }
                >
                  <Badge tone="amber">Synthetic cases only</Badge>
                  <h3>Sample Kredy-style analysis</h3>
                  <p>
                    Two fictional business accounts, monthly trends, GST
                    comparisons and repayment observations.
                  </p>
                </button>
              )}
              <button
                disabled={action.busy}
                onClick={() =>
                  action.run(async () => {
                    await post(`/applications/${id}/analyses`, {
                      mode: "manual",
                    });
                    await reload();
                    setDialog(null);
                    setTab("Financials");
                  })
                }
              >
                <Badge tone="green">Verified evidence</Badge>
                <h3>Analyse manual inputs</h3>
                <p>
                  Combine accepted monthly banking figures and reconcile
                  transfers across supplied accounts.
                </p>
              </button>
            </div>
            <div className="message info">
              Live Kredy processing awaits UAT credentials, response validation
              and provider-specific consent.
            </div>
          </div>
        </Modal>
      )}
      {preview && (
        <Modal
          title={preview.name}
          subtitle={`${preview.mime} · version ${preview.version} · ${preview.securityStatus}`}
          onClose={() => setPreview(null)}
          wide
        >
          <div className="preview-body">
            {preview.mime === "application/pdf" ? (
              <iframe
                title="Document preview"
                src={`/v1/documents/${preview.id}/preview`}
              />
            ) : (
              <img
                alt={`Preview of ${preview.name}`}
                src={`/v1/documents/${preview.id}/preview`}
              />
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

function Overview({ c, user, open, setTab }) {
  return (
    <>
      <div className="stats-grid case-stats">
        <Stat
          label="Declared annual turnover"
          value={money(c.facts.annualTurnover?.value, true)}
          detail={
            c.facts.annualTurnover?.source === "synthetic"
              ? "Synthetic financial input"
              : c.facts.annualTurnover?.status || "Awaiting verified input"
          }
        />
        <Stat
          label="People to assess"
          value={c.parties.length}
          detail="Individual assessments stay separate"
        />
        <Stat
          label="Business accounts"
          value={c.bankAccounts.length}
          detail="All accounts in the financial overview"
        />
        <Stat
          label="Evidence received"
          value={`${c.documents.length} files`}
          detail={`${c.requests.filter((r) => r.status === "accepted").length} requests accepted`}
        />
      </div>
      <div className="detail-grid">
        <section className="panel padded">
          <div className="section-heading">
            <h2>Business profile</h2>
            {can(user, "create") && (
              <button className="text-button" onClick={() => open("edit")}>
                Edit details
              </button>
            )}
            <Badge tone={c.synthetic ? "amber" : "neutral"}>
              {c.synthetic ? "Synthetic identity" : "Declared identity"}
            </Badge>
          </div>
          <dl className="details-list">
            {c.source === "customer_self_service" && (
              <div>
                <dt>Application source</dt>
                <dd>
                  Customer self-onboarding ·{" "}
                  {c.customer?.submittedAt
                    ? `Submitted ${date(c.customer.submittedAt)}`
                    : "Draft in progress"}
                </dd>
              </div>
            )}
            <div>
              <dt>Business constitution</dt>
              <dd>{c.constitution}</dd>
            </div>
            <div>
              <dt>Business PAN</dt>
              <dd>{c.businessPan || "Not supplied"}</dd>
            </div>
            <div>
              <dt>GSTIN</dt>
              <dd>{c.gstin || "Not supplied"}</dd>
            </div>
            <div>
              <dt>Activity</dt>
              <dd className="capitalize">{c.sector}</dd>
            </div>
            <div>
              <dt>Requested products</dt>
              <dd>{c.products.join(" · ")}</dd>
            </div>
            <div>
              <dt>Policy status</dt>
              <dd>
                <Badge tone="amber">Draft · manual review</Badge>
              </dd>
            </div>
          </dl>
          <div className="section-heading inner">
            <h3>Business bank accounts</h3>
            {can(user, "create") && (
              <button className="text-button" onClick={() => open("account")}>
                Add account
              </button>
            )}
          </div>
          {c.bankAccounts.length ? (
            c.bankAccounts.map((a) => (
              <div className="account-row" key={a.id}>
                <CreditCard size={20} />
                <span>
                  <strong>{a.bank}</strong>
                  <small>Account ending {a.last4}</small>
                </span>
                <Badge>Business</Badge>
              </div>
            ))
          ) : (
            <p className="help">
              Register an account to assign uploaded bank statements.
            </p>
          )}
        </section>
        <section className="panel padded">
          <div className="section-heading">
            <h2>Next actions</h2>
            <Badge>{c.stage}</Badge>
          </div>
          <div className="next-action">
            <span className="number-circle">1</span>
            <div>
              <strong>Collect the right permissions</strong>
              <p>
                Record consent evidence or let the applicant verify their phone
                and consent through an upload link.
              </p>
              {can(user, "invite") && (
                <button className="text-button" onClick={() => open("consent")}>
                  Record consent evidence
                </button>
              )}
            </div>
          </div>
          <div className="next-action">
            <span className="number-circle">2</span>
            <div>
              <strong>Build the evidence file</strong>
              <p>
                Upload and review documents. Verify the financial inputs against
                accepted source files.
              </p>
              <button
                className="text-button"
                onClick={() => setTab("Documents")}
              >
                Review document requests
              </button>
            </div>
          </div>
          <div className="next-action">
            <span className="number-circle">3</span>
            <div>
              <strong>Compare lender products</strong>
              <p>
                Keep missing definitions and case-by-case policies visible for
                the analyst.
              </p>
              <button
                className="text-button"
                onClick={() => setTab("Lender fit")}
              >
                Open lender assessment
              </button>
            </div>
          </div>
        </section>
      </div>
      <div className="message info">
        <ShieldCheck size={18} />
        <span>
          {c.synthetic
            ? "This case contains fictional business, bureau and financial data. Uploaded files remain real, separately tracked evidence."
            : "This case uses real uploads and manually verified inputs. No synthetic financial results will be generated for this applicant."}
        </span>
      </div>
    </>
  );
}

function Documents({ c, user, open, preview, reload }) {
  const [review, setReview] = useState(null);
  const action = useAction();
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>Document room</h2>
          <p>
            Track requests, preserve replacements, and verify the latest
            evidence.
          </p>
        </div>
        <div className="button-row">
          {can(user, "invite") && (
            <>
              <Button variant="secondary" onClick={() => open("request")}>
                Add request
              </Button>
              <Button variant="secondary" onClick={() => open("consent")}>
                Record consent
              </Button>
            </>
          )}
          {can(user, "upload") && (
            <Button onClick={() => open("upload")}>
              <Upload size={16} />
              Upload document
            </Button>
          )}
        </div>
      </div>
      <div className="message info">
        Initial requests are provisional. Complete lender-specific checklists
        and exact periods still need confirmation.
      </div>
      <div className="document-requests">
        {c.requests.map((r) => (
          <div key={r.id} className="request-card">
            <FileText size={22} />
            <strong>{r.label}</strong>
            <small>{r.period}</small>
            <Status value={r.status.replaceAll("_", " ")} />
          </div>
        ))}
      </div>
      <section className="panel">
        <div className="panel-heading">
          <h3>Uploaded files</h3>
          <span>{c.documents.length} files · PDF, PNG, JPEG</span>
        </div>
        {c.documents.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>File</th>
                  <th>Request / account</th>
                  <th>Uploaded</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {c.documents.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <div className="file-cell">
                        <FileText size={22} />
                        <span>
                          <strong>{d.name}</strong>
                          <small>
                            {(d.size / 1024).toFixed(0)} KB · version{" "}
                            {d.version}
                          </small>
                        </span>
                      </div>
                    </td>
                    <td>
                      {c.requests.find((r) => r.id === d.requestId)?.label}
                      <small className="block">
                        {c.bankAccounts.find((a) => a.id === d.accountId)?.bank}
                      </small>
                    </td>
                    <td>
                      {date(d.createdAt)}
                      <small className="block">{d.uploadedBy}</small>
                    </td>
                    <td>
                      <Status value={d.status} />
                      {d.reviewNote && (
                        <small className="block">{d.reviewNote}</small>
                      )}
                    </td>
                    <td>
                      <div className="button-row">
                        <button
                          className="icon-button"
                          aria-label={`Preview ${d.name}`}
                          onClick={() => preview(d)}
                        >
                          <Eye size={18} />
                        </button>
                        {can(user, "verify") && (
                          <button
                            className="text-button"
                            onClick={() => setReview(d)}
                          >
                            Review
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="Your evidence file starts here"
            description="Record consent, then upload a document or share a secure customer link."
          />
        )}
      </section>
      <section className="panel padded top-gap">
        <div className="section-heading">
          <h3>Consent and customer access</h3>
          <Badge>
            {c.consents.filter((x) => !x.withdrawn).length} active receipts
          </Badge>
        </div>
        {c.consents.map((x) => (
          <div className="access-row" key={x.id}>
            <ShieldCheck size={18} />
            <div>
              <strong>
                {x.subjectId === "business"
                  ? "Business documents"
                  : c.parties.find((p) => p.id === x.subjectId)?.name}
              </strong>
              <small>
                {x.source} · {date(x.createdAt)} ·{" "}
                {x.withdrawn ? "Withdrawn" : "Active"}
              </small>
            </div>
            {can(user, "invite") && !x.withdrawn && (
              <button
                className="text-button danger"
                onClick={() =>
                  action.run(async () => {
                    await post(
                      `/applications/${c.id}/consents/${x.id}/withdraw`,
                      {},
                    );
                    await reload();
                  })
                }
              >
                Withdraw
              </button>
            )}
          </div>
        ))}
        {c.invitations.map((i) => (
          <div className="access-row" key={i.id}>
            <Link2 size={18} />
            <div>
              <strong>{i.name}</strong>
              <small>
                Expires {date(i.expiresAt)} · {i.revoked ? "Revoked" : "Active"}
              </small>
            </div>
            {can(user, "invite") && !i.revoked && (
              <button
                className="text-button danger"
                onClick={() =>
                  action.run(async () => {
                    await post(`/invitations/${i.id}/revoke`, {});
                    await reload();
                  })
                }
              >
                Revoke link
              </button>
            )}
          </div>
        ))}
        {!c.consents.length && !c.invitations.length && (
          <p className="help">No consent receipts or upload invitations yet.</p>
        )}
        <ErrorBox error={action.error} />
      </section>
      {review && (
        <SimpleForm
          title={`Review ${review.name}`}
          onClose={() => setReview(null)}
          initial={{ status: "Accepted", note: "" }}
          submit={async (d) => {
            await post(`/documents/${review.id}/review`, d);
            await reload();
            setReview(null);
          }}
        >
          {(d, set) => (
            <>
              <Field label="Review outcome">
                <Select
                  value={d.status}
                  onChange={(e) => set({ ...d, status: e.target.value })}
                >
                  <option>Accepted</option>
                  <option>Replacement requested</option>
                </Select>
              </Field>
              <Field label="Review note">
                <textarea
                  required
                  minLength={3}
                  value={d.note}
                  onChange={(e) => set({ ...d, note: e.target.value })}
                  placeholder="Identity, completeness, period and any replacement requirements"
                />
              </Field>
            </>
          )}
        </SimpleForm>
      )}
    </>
  );
}

function People({ c, user, open }) {
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>People & bureau</h2>
          <p>Assess the business and each related person independently.</p>
        </div>
        {can(user, "create") && (
          <Button onClick={() => open("createParty")}>
            <Plus size={16} />
            Add person
          </Button>
        )}
      </div>
      <div className="people-grid">
        {c.parties.map((p) => (
          <section key={p.id} className="panel padded">
            <div className="person-header">
              <span className="avatar large">{initials(p.name)}</span>
              <div>
                <h3>{p.name}</h3>
                <small>{p.role}</small>
              </div>
              <Badge tone={p.bureau ? "amber" : "neutral"}>
                {p.bureau ? "Sample report" : "Report pending"}
              </Badge>
            </div>
            <div className="bureau-score">
              <strong>{p.bureau?.score ?? "—"}</strong>
              <span>
                Personal bureau score
                <small>
                  {p.bureau
                    ? "Synthetic · no bureau enquiry made"
                    : "Bureau API contract pending"}
                </small>
              </span>
            </div>
            <dl className="details-list">
              <div>
                <dt>Mobile</dt>
                <dd>{p.mobile}</dd>
              </div>
              <div>
                <dt>PAN</dt>
                <dd>{p.pan || "Not supplied"}</dd>
              </div>
              <div>
                <dt>Assessment</dt>
                <dd>{p.bureau?.status || "Evidence required"}</dd>
              </div>
            </dl>
            {p.bureau?.events?.map((e, i) => (
              <div className="repayment-event" key={i}>
                <span>{e.month}</span>
                <strong>
                  {e.instances} instance · {e.daysPastDue} DPD days
                </strong>
              </div>
            ))}
            <p className="help">
              Event counts and days overdue are separate facts. Lender-specific
              aggregation remains under review.
            </p>
          </section>
        ))}
      </div>
      <section className="panel padded top-gap">
        <div className="section-heading">
          <div>
            <h3>Commercial bureau</h3>
            <p>Business PAN assessment, separate from personal scores.</p>
          </div>
          <Badge tone="amber">
            {c.commercialBureau
              ? "Synthetic report"
              : "Awaiting provider contract"}
          </Badge>
        </div>
        {c.commercialBureau ? (
          <div className="commercial-rank">
            <strong>CMR {c.commercialBureau.rank}</strong>
            <span>Sample report · {date(c.commercialBureau.reportDate)}</span>
          </div>
        ) : (
          <p className="help">
            No business bureau report has been retrieved. An unavailable report
            is not an adverse credit finding.
          </p>
        )}
      </section>
    </>
  );
}
function History({ c }) {
  return (
    <section className="panel padded">
      <h2>Application history</h2>
      <p className="help">Recorded changes, analysis and review actions.</p>
      {c.audit.length ? (
        <div className="timeline">
          {c.audit.map((a, i) => (
            <div key={i}>
              <span className="timeline-dot" />
              <strong>{a.action}</strong>
              <p>{a.detail}</p>
              <small>
                {a.actor} · {new Date(a.created_at).toLocaleString("en-IN")}
              </small>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          title="No recorded changes yet"
          description="Actions on this sample case will appear here."
        />
      )}
    </section>
  );
}

export function SimpleForm({
  title,
  subtitle,
  onClose,
  submit,
  initial,
  children,
  submitLabel = "Save",
}) {
  const [data, setData] = useState(initial);
  const action = useAction();
  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(() => submit(data));
        }}
      >
        <div className="modal-body">
          {children(data, setData)}
          <ErrorBox error={action.error} />
        </div>
        <div className="modal-footer">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button busy={action.busy}>{submitLabel}</Button>
        </div>
      </form>
    </Modal>
  );
}
function ConsentForm({ c, onClose, onSaved }) {
  return (
    <SimpleForm
      title="Record document consent evidence"
      subtitle="Use this only when the customer's consent has already been obtained and can be evidenced."
      onClose={onClose}
      initial={{ subjectId: "business", evidence: "", accepted: false }}
      submit={async (d) => {
        await post(`/applications/${c.id}/consents`, d);
        await onSaved();
        onClose();
      }}
    >
      {(d, set) => (
        <>
          <Field label="Consent subject">
            <Select
              value={d.subjectId}
              onChange={(e) => set({ ...d, subjectId: e.target.value })}
            >
              <option value="business">Business documents</option>
              {c.parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Evidence reference and purpose">
            <textarea
              minLength={10}
              maxLength={1000}
              required
              value={d.evidence}
              onChange={(e) => set({ ...d, evidence: e.target.value })}
              placeholder="Where and when the applicant authorized document collection; reference the signed or recorded consent."
            />
          </Field>
          <label className="check-row">
            <input
              type="checkbox"
              required
              checked={d.accepted}
              onChange={(e) => set({ ...d, accepted: e.target.checked })}
            />
            <span>
              I have evidence of this subject's permission to collect and review
              documents.
              <small>
                This does not authorize bureau enquiries or transmission to
                Kredy.
              </small>
            </span>
          </label>
        </>
      )}
    </SimpleForm>
  );
}
export function UploadFields({
  requests,
  accounts,
  requestId,
  setRequestId,
  accountId,
  setAccountId,
  setFile,
}) {
  return (
    <>
      <Field label="Document request">
        <Select
          value={requestId}
          onChange={(e) => setRequestId(e.target.value)}
        >
          {requests.map((r) => (
            <option value={r.id} key={r.id}>
              {r.label}
            </option>
          ))}
        </Select>
      </Field>
      {requests.find((r) => r.id === requestId)?.type === "bank_statement" && (
        <Field label="Business bank account">
          <Select
            required
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            <option value="">Select registered account</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.bank} · {a.last4}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <label className="upload-zone">
        <Upload size={28} />
        <strong>Choose a document</strong>
        <span>PDF, PNG or JPEG · up to 10 MB</span>
        <input
          type="file"
          required
          accept="application/pdf,image/png,image/jpeg"
          onChange={(e) => setFile(e.target.files?.[0])}
        />
      </label>
    </>
  );
}
function UploadForm({ c, onClose, onSaved }) {
  const [requestId, setRequestId] = useState(c.requests[0]?.id || ""),
    [accountId, setAccountId] = useState(""),
    [file, setFile] = useState(null);
  const action = useAction();
  return (
    <Modal
      title="Upload a document"
      subtitle="Files are saved privately. Extraction is separate from upload and preview."
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            const body = new FormData();
            body.append("file", file);
            body.append("requestId", requestId);
            body.append("accountId", accountId);
            body.append("version", c.version);
            await api(`/applications/${c.id}/documents`, {
              method: "POST",
              body,
            });
            await onSaved();
            onClose();
          });
        }}
      >
        <div className="modal-body">
          <UploadFields
            {...{
              requests: c.requests,
              accounts: c.bankAccounts,
              requestId,
              setRequestId,
              accountId,
              setAccountId,
              setFile,
            }}
          />
          {file && (
            <p className="selected-file">
              <FileText size={17} />
              {file.name}
            </p>
          )}
          <p className="help">
            Document-collection consent is required for the selected subject.
            Local preview includes file-type checks; malware scanning is not
            configured.
          </p>
          <ErrorBox error={action.error} />
        </div>
        <div className="modal-footer">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button busy={action.busy} disabled={!file}>
            <Upload size={16} />
            Upload
          </Button>
        </div>
      </form>
    </Modal>
  );
}
function InviteForm({ c, onClose, onSaved }) {
  const [partyId, setPartyId] = useState(c.parties[0]?.id),
    [selected, setSelected] = useState(
      c.requests
        .filter(
          (r) => r.subjectId === "business" || r.subjectId === c.parties[0]?.id,
        )
        .map((r) => r.id),
    ),
    [link, setLink] = useState(null),
    [copied, setCopied] = useState(false);
  const action = useAction();
  const eligible = c.requests.filter(
    (r) => r.subjectId === "business" || r.subjectId === partyId,
  );
  return (
    <Modal
      title="Customer upload link"
      subtitle="Scoped to one contact and selected requests. The link expires in 48 hours."
      onClose={onClose}
    >
      <div className="modal-body">
        {link ? (
          <>
            <div className="success-mark">
              <Check size={28} />
            </div>
            <h3>Your upload link is ready</h3>
            <p className="help">
              Share this link yourself with the intended contact. Demo
              verification displays a code; no SMS is sent.
            </p>
            <div className="copy-link">
              <input
                aria-label="Customer upload URL"
                readOnly
                value={`${location.origin}${link}`}
              />
              <button
                className="icon-button"
                aria-label="Copy link"
                onClick={() =>
                  action.run(async () => {
                    await navigator.clipboard.writeText(
                      `${location.origin}${link}`,
                    );
                    setCopied(true);
                  })
                }
              >
                <Copy size={18} />
              </button>
            </div>
            <div className="button-row">
              <a
                className="button primary"
                href={link}
                target="_blank"
                rel="noreferrer"
              >
                Open upload portal
              </a>
              {copied && <Badge tone="green">Copied</Badge>}
            </div>
          </>
        ) : (
          <>
            <Field label="Intended contact">
              <Select
                value={partyId}
                onChange={(e) => {
                  setPartyId(e.target.value);
                  setSelected(
                    c.requests
                      .filter(
                        (r) =>
                          r.subjectId === "business" ||
                          r.subjectId === e.target.value,
                      )
                      .map((r) => r.id),
                  );
                }}
              >
                {c.parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.mobile}
                  </option>
                ))}
              </Select>
            </Field>
            <h3>Include document requests</h3>
            {eligible.map((r) => (
              <label className="check-row" key={r.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(r.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? [...selected, r.id]
                        : selected.filter((x) => x !== r.id),
                    )
                  }
                />
                <span>{r.label}</span>
              </label>
            ))}
            <p className="help">
              The recipient will see these requests after mobile verification
              and consent. They cannot access other people's evidence or
              internal findings.
            </p>
          </>
        )}
        <ErrorBox error={action.error} />
      </div>
      <div className="modal-footer">
        <Button variant="ghost" onClick={onClose}>
          {link ? "Done" : "Cancel"}
        </Button>
        {!link && (
          <Button
            busy={action.busy}
            disabled={!selected.length}
            onClick={() =>
              action.run(async () => {
                const r = await post(`/applications/${c.id}/invitations`, {
                  partyId,
                  requestIds: selected,
                  includeBusiness: true,
                });
                setLink(r.url);
                await onSaved();
              })
            }
          >
            Create link
          </Button>
        )}
      </div>
    </Modal>
  );
}
