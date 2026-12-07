import React, { useEffect, useState } from "react";
import {
  Building2,
  UserRound,
  Users,
  Layers3,
  ShieldCheck,
  Smartphone,
  Check,
  Plus,
  FileText,
  Upload,
  Landmark,
  Sparkles,
  Clock3,
  Download,
  LogOut,
  CircleCheck,
  Pencil,
  X,
  Eye,
  LockKeyhole,
  Info,
} from "lucide-react";
import { api, money, products, date } from "./lib";
import { Button, Badge, Field, Select, ErrorBox, Modal, useAction } from "./ui";
import "./customer.css";

const entities = [
  {
    name: "Sole Proprietorship",
    label: "Sole proprietorship",
    description: "A business owned and run by you.",
    icon: UserRound,
    tone: "rose",
    role: "Proprietor",
  },
  {
    name: "Partnership",
    label: "Partnership",
    description: "A business you own with your partners.",
    icon: Users,
    tone: "mint",
    role: "Partner",
  },
  {
    name: "LLP",
    label: "Limited liability partnership",
    description: "A registered LLP and its partners.",
    icon: Layers3,
    tone: "blue",
    role: "Partner",
  },
  {
    name: "Private Limited",
    label: "Private limited company",
    description: "Your company, directors and owners.",
    icon: Building2,
    tone: "purple",
    role: "Director",
  },
];
const productInfo = {
  Banking: {
    icon: Landmark,
    tone: "blue",
    lead: "Your business cash flow",
    detail:
      "Bank statements help the team understand receipts, payments and existing commitments.",
  },
  "GST Surrogate": {
    icon: FileText,
    tone: "mint",
    lead: "Your business sales",
    detail:
      "GST returns support a separate assessment of turnover and business activity.",
  },
  Income: {
    icon: Layers3,
    tone: "purple",
    lead: "Your business income",
    detail:
      "ITRs and financial statements help the team assess income and profitability.",
  },
};
const steps = ["Business", "People", "Documents", "Products", "Review"];
const currentStep = () =>
  Math.max(
    0,
    Math.min(4, Number(new URLSearchParams(location.search).get("step")) || 0),
  );
const mask = (s) => (s ? `${s.slice(0, 3)}••••${s.slice(-2)}` : "Not supplied");

export function CustomerApp({ workspaceId }) {
  const [config, setConfig] = useState(null),
    [customer, setCustomer] = useState(null),
    [loading, setLoading] = useState(true),
    [applications, setApplications] = useState([]),
    [selected, setSelected] = useState(null),
    [entity, setEntity] = useState(null),
    [step, setStep] = useState(currentStep),
    [receipt, setReceipt] = useState(false),
    [guide, setGuide] = useState(false);
  const action = useAction();
  const base = `/customer/${encodeURIComponent(workspaceId)}`;
  const call = (path, method = "GET", body) =>
    api(`${base}${path}`, {
      method,
      ...(body !== undefined
        ? { body: body instanceof FormData ? body : JSON.stringify(body) }
        : {}),
    });
  const locationState = (c, nextStep) => {
    const url = new URL(location.href);
    url.search = c
      ? new URLSearchParams({
          application: c.id,
          step: String(nextStep),
        }).toString()
      : "";
    history.replaceState({}, "", url.pathname + url.search);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  async function open(c) {
    const full = await call(`/applications/${c.id}`);
    setSelected(full);
    setEntity(null);
    setReceipt(!!full.submittedAt);
    setStep(0);
    locationState(full, 0);
  }
  async function home() {
    setApplications(await call("/applications"));
    setSelected(null);
    setEntity(null);
    setReceipt(false);
    locationState(null, 0);
    action.clear();
  }
  async function loadCustomer() {
    const d = await call("/session");
    setCustomer(d.customer);
    setApplications(await call("/applications"));
    return d.customer;
  }
  useEffect(() => {
    (async () => {
      try {
        const d = await call("/config");
        setConfig(d);
        try {
          await loadCustomer();
          const caseId = new URLSearchParams(location.search).get(
            "application",
          );
          if (caseId) {
            const c = await call(`/applications/${encodeURIComponent(caseId)}`);
            setSelected(c);
            setReceipt(!!c.submittedAt);
          }
        } catch (e) {
          if (!/Verify your mobile|sign in/i.test(e.message))
            await action.run(async () => {
              throw e;
            });
        }
      } catch (e) {
        await action.run(async () => {
          throw e;
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [workspaceId]);
  const go = (next) => {
    setStep(next);
    setReceipt(false);
    action.clear();
    locationState(selected, next);
  };
  const update = async (path, method, body) => {
    const c = await call(`/applications/${selected.id}${path}`, method, {
      version: selected.version,
      ...body,
    });
    setSelected(c);
    return c;
  };
  const header = (
    <header className="customer-header">
      <a className="brand" href={`/apply/${workspaceId}`}>
        <span className="brand-mark">{config?.workspace.initials || "k"}</span>
        <span>
          {config?.workspace.name || "Business lending"}
          <small>BUSINESS LOANS</small>
        </span>
      </a>
      <nav aria-label="Customer navigation">
        <button onClick={() => setGuide(true)}>How it works</button>
        {customer?.name && (
          <button onClick={() => action.run(home)}>My applications</button>
        )}
        {customer && (
          <button
            aria-label="Sign out of customer account"
            onClick={() =>
              action.run(async () => {
                await call("/auth/logout", "POST", {});
                setCustomer(null);
                setSelected(null);
                setEntity(null);
                locationState(null, 0);
              })
            }
          >
            <LogOut size={17} />
            <span>Sign out</span>
          </button>
        )}
      </nav>
    </header>
  );
  return (
    <div
      className="customer-app"
      style={{ "--accent": config?.workspace.accent || "#17664f" }}
    >
      {header}
      <div className="customer-demo">
        <span>LOCAL PREVIEW</span> Mobile OTP is simulated. No SMS or
        credit-bureau enquiry is sent.
      </div>
      <main
        className={`customer-main ${!customer ? "customer-main-login" : ""}`}
      >
        <ErrorBox error={action.error} />
        {loading ? (
          <div className="customer-loading">
            <span className="brand-mark">k</span>
            <p>Opening your application space…</p>
          </div>
        ) : !config ? (
          <div className="customer-empty">
            <h1>Workspace unavailable</h1>
            <p>Check the application link provided by your fintech team.</p>
          </div>
        ) : !customer ? (
          <CustomerLogin
            call={call}
            action={action}
            onVerified={loadCustomer}
            workspace={config.workspace}
          />
        ) : !customer.profileComplete ? (
          <CustomerProfile
            customer={customer}
            config={config}
            call={call}
            action={action}
            onSaved={setCustomer}
          />
        ) : selected && receipt ? (
          <CustomerReceipt
            c={selected}
            base={base}
            workspace={config.workspace}
            onHome={() => action.run(home)}
            onDocuments={() => go(2)}
          />
        ) : selected || entity ? (
          <>
            <div className="customer-flow-top">
              <button className="text-button" onClick={() => action.run(home)}>
                Back to my applications
              </button>
              <span>
                {selected
                  ? `Saved ${date(selected.updatedAt)}`
                  : "New application"}
                {selected?.synthetic && " · Sample case"}
              </span>
            </div>
            <ol className="customer-stepper" aria-label="Application progress">
              {steps.map((name, i) => (
                <li
                  key={name}
                  className={i === step ? "active" : i < step ? "done" : ""}
                >
                  <button
                    disabled={
                      (i > 0 && !selected) ||
                      (!!selected?.submittedAt && i !== 2)
                    }
                    aria-current={i === step ? "step" : undefined}
                    onClick={() => go(i)}
                  >
                    <span>{i < step ? <Check size={14} /> : i + 1}</span>
                    {name}
                  </button>
                </li>
              ))}
            </ol>
            {selected && !selected.consented ? (
              <section className="customer-card customer-consent">
                <ShieldCheck size={30} />
                <h1>Your consent has been withdrawn</h1>
                <p>
                  Uploads and document previews are paused. Your saved
                  application remains available to the team.
                </p>
                <p>{config.consentText}</p>
                <Button
                  busy={action.busy}
                  onClick={() =>
                    action.run(() =>
                      update("/consent", "POST", { accepted: true }),
                    )
                  }
                >
                  Give consent and continue
                </Button>
              </section>
            ) : (
              <>
                {step === 0 && (
                  <CustomerBusiness
                    key={selected?.id || entity}
                    c={selected}
                    entity={entity}
                    customer={customer}
                    config={config}
                    action={action}
                    onSave={(body) =>
                      action.run(async () => {
                        const c = selected
                          ? await update("", "PATCH", body)
                          : await call("/applications", "POST", body);
                        setSelected(c);
                        setEntity(null);
                        setStep(1);
                        locationState(c, 1);
                      })
                    }
                  />
                )}
                {step === 1 && selected && (
                  <CustomerPeople
                    c={selected}
                    action={action}
                    update={update}
                    onBack={() => go(0)}
                    onNext={() => go(2)}
                  />
                )}
                {step === 2 && selected && (
                  <CustomerDocuments
                    c={selected}
                    action={action}
                    update={update}
                    call={call}
                    base={base}
                    onUpdate={setSelected}
                    onBack={() =>
                      selected.submittedAt ? setReceipt(true) : go(1)
                    }
                    onNext={() =>
                      selected.submittedAt ? setReceipt(true) : go(3)
                    }
                  />
                )}
                {step === 3 && selected && (
                  <CustomerProducts
                    c={selected}
                    action={action}
                    update={update}
                    onBack={() => go(2)}
                    onNext={() => go(4)}
                  />
                )}
                {step === 4 && selected && (
                  <CustomerReview
                    c={selected}
                    action={action}
                    workspace={config.workspace}
                    onEdit={go}
                    onSubmit={(ack) =>
                      action.run(async () => {
                        const c = await update("/submit", "POST", ack);
                        setReceipt(true);
                        locationState(c, 4);
                      })
                    }
                  />
                )}
              </>
            )}
          </>
        ) : (
          <CustomerHome
            customer={customer}
            applications={applications}
            action={action}
            onOpen={(c) => action.run(() => open(c))}
            onNew={(value) => {
              setEntity(value);
              setStep(0);
              setReceipt(false);
              action.clear();
              window.scrollTo(0, 0);
            }}
          />
        )}
      </main>
      <footer className="customer-footer">
        <span>
          <ShieldCheck size={16} /> Your application stays within this fintech
          workspace.
        </span>
        <span>
          Unsecured business loans up to ₹20 lakh · Subject to lender review
        </span>
      </footer>
      {guide && (
        <Modal
          title="A clearer path to business funding"
          onClose={() => setGuide(false)}
        >
          <div className="modal-body customer-guide">
            <p>
              Start with your mobile number and business details. Save your
              application and return using the same mobile number.
            </p>
            <ol>
              <li>Add one business and its related people.</li>
              <li>Give consent and upload the documents you have.</li>
              <li>
                Choose Banking, GST Surrogate or Income for assessment. You can
                select more than one.
              </li>
              <li>
                Review and submit to {config?.workspace.name || "the team"}. The
                team may request more evidence before recommending lenders.
              </li>
            </ol>
            <p>
              Rates, loan amounts and approval depend on the lender. This draft
              does not make offers, send enquiries or submit applications to
              lenders.
            </p>
            <a className="text-button" href="/">
              Open staff workspace
            </a>
          </div>
        </Modal>
      )}
    </div>
  );
}

function CustomerLogin({ call, action, onVerified, workspace }) {
  const [phone, setPhone] = useState(""),
    [code, setCode] = useState(""),
    [challenge, setChallenge] = useState(null);
  const requestCode = () =>
    action.run(async () => {
      setChallenge(await call("/auth/otp", "POST", { mobile: phone }));
      setCode("");
    });
  return (
    <div className="customer-entry">
      <div className="customer-entry-copy">
        <div className="eyebrow">
          <Sparkles size={15} /> ROOM FOR YOUR NEXT CHAPTER
        </div>
        <h1>
          Your business.
          <br />
          Your next <em>possibility.</em>
        </h1>
        <p>
          Start your loan application, share your business story and let{" "}
          {workspace.name} help you explore the right lending options.
        </p>
        <div className="customer-entry-facts">
          <div>
            <strong>₹20 lakh</strong>
            <span>Maximum requested loan</span>
          </div>
          <div>
            <strong>3 products</strong>
            <span>Separate assessment options</span>
          </div>
        </div>
        <div className="customer-mini-steps">
          <span>
            <Check size={15} /> Save and return anytime
          </span>
          <span>
            <Check size={15} /> One application per business
          </span>
          <span>
            <Check size={15} /> Review before submitting
          </span>
        </div>
      </div>
      <section className="customer-card customer-signin">
        <div className="customer-icon mint">
          <Smartphone size={25} />
        </div>
        <h2>
          {challenge ? "Check your verification code" : "Let’s get started"}
        </h2>
        <p>
          {challenge
            ? `Enter the six-digit code for ${challenge.maskedMobile}.`
            : "New here or returning? Use your mobile number to access your applications."}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!challenge) requestCode();
            else
              action.run(async () => {
                await call("/auth/verify", "POST", { code });
                await onVerified();
              });
          }}
        >
          {!challenge ? (
            <Field
              label="Mobile number"
              hint="Indian mobile number · +91"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              pattern="[6-9][0-9]{9}"
              maxLength={10}
              placeholder="Enter 10-digit mobile number"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
            />
          ) : (
            <>
              <div className="customer-demo-code">
                <span>Demo verification code</span>
                <strong>{challenge.demoCode}</strong>
                <small>Valid for 5 minutes. No SMS was sent.</small>
              </div>
              <Field
                label="Six-digit verification code"
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </>
          )}
          <Button busy={action.busy} type="submit">
            {challenge ? "Verify and continue" : "Get verification code"}
          </Button>
          {challenge && (
            <div className="customer-inline-actions">
              <button
                type="button"
                className="text-button"
                disabled={action.busy}
                onClick={requestCode}
              >
                Request a new code
              </button>
              <button
                type="button"
                className="text-button"
                disabled={action.busy}
                onClick={() => {
                  setChallenge(null);
                  action.clear();
                }}
              >
                Change number
              </button>
            </div>
          )}
        </form>
        <div className="customer-small-note">
          <LockKeyhole size={16} />
          <span>Your PAN alone cannot be used to access an application.</span>
        </div>
      </section>
    </div>
  );
}

function CustomerProfile({ customer, config, call, action, onSaved }) {
  const [name, setName] = useState(customer.name || ""),
    [pan, setPan] = useState(customer.pan || ""),
    [consent, setConsent] = useState(false);
  return (
    <section className="customer-card customer-profile">
      <div className="customer-icon mint">
        <UserRound size={27} />
      </div>
      <div className="eyebrow">YOUR PROFILE</div>
      <h1>First, a little about you.</h1>
      <p>
        This is your contact profile. You’ll add your business in the next step.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            const d = await call("/profile", "PUT", {
              name,
              pan,
              accepted: consent,
            });
            onSaved(d.customer);
          });
        }}
      >
        <Field
          label="Your full name"
          autoComplete="name"
          required
          maxLength={180}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Field
          label="Personal PAN (optional for this draft)"
          hint="Declared details; verification is pending."
          maxLength={10}
          pattern="[A-Z]{5}[0-9]{4}[A-Z]"
          value={pan}
          onChange={(e) => setPan(e.target.value.toUpperCase())}
        />
        <div className="customer-mobile-confirm">
          <Smartphone size={17} /> Mobile ending {customer.mobile.slice(-4)}{" "}
          <Badge tone="amber">Demo OTP checked</Badge>
        </div>
        <label className="check-row customer-check">
          <input
            type="checkbox"
            required
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span>{config.profileConsentText}</span>
        </label>
        <Button type="submit" busy={action.busy}>
          Save profile and continue
        </Button>
      </form>
    </section>
  );
}

function CustomerHome({ customer, applications, action, onOpen, onNew }) {
  return (
    <>
      <div className="customer-welcome">
        <div className="customer-icon mint">
          <Sparkles size={25} />
        </div>
        <div className="eyebrow">YOUR BUSINESS FUNDING SPACE</div>
        <h1>Welcome, {customer.name.split(" ")[0]}.</h1>
        <p>
          Continue an application or start with another business.
          <br />
          Each business has its own application and assessment.
        </p>
      </div>
      {applications.length > 0 && (
        <section className="customer-section">
          <div className="customer-section-heading">
            <h2>Your applications</h2>
            <span>
              {applications.length} saved{" "}
              {applications.length === 1 ? "application" : "applications"}
            </span>
          </div>
          <div className="customer-application-grid">
            {applications.map((c, i) => (
              <article
                className={`customer-card customer-business-card tone-${["purple", "blue", "rose"][i % 3]}`}
                key={c.id}
              >
                <div className="customer-card-top">
                  <div className="customer-icon">
                    <Building2 size={23} />
                  </div>
                  <Badge tone={c.status === "Draft" ? "amber" : "green"}>
                    {c.status}
                  </Badge>
                </div>
                <h3>{c.name}</h3>
                <p>{c.constitution}</p>
                <dl>
                  <div>
                    <dt>Requested amount</dt>
                    <dd>{money(c.amount)}</dd>
                  </div>
                  <div>
                    <dt>Business PAN</dt>
                    <dd>{c.maskedPan}</dd>
                  </div>
                </dl>
                <div className="customer-tags">
                  {c.products.map((p) => (
                    <span key={p}>{p}</span>
                  ))}
                  {c.synthetic && <Badge tone="amber">Sample</Badge>}
                </div>
                <Button
                  variant="secondary"
                  busy={action.busy}
                  onClick={() => onOpen(c)}
                >
                  {c.status === "Draft"
                    ? "Continue application"
                    : "Track application"}
                </Button>
              </article>
            ))}
          </div>
        </section>
      )}
      <section className="customer-section">
        <div className="customer-section-heading">
          <div>
            <h2>
              {applications.length
                ? "Apply for another business"
                : "Choose your business type"}
            </h2>
            <p>Start a separate application for the business you represent.</p>
          </div>
        </div>
        <div className="customer-entity-grid">
          {entities.map(({ name, label, description, icon: Icon, tone }) => (
            <button
              className={`customer-entity tone-${tone}`}
              key={name}
              onClick={() => onNew(name)}
            >
              <div className="customer-icon">
                <Icon size={25} />
              </div>
              <strong>{label}</strong>
              <span>{description}</span>
              <small>
                <Plus size={15} /> Start application
              </small>
            </button>
          ))}
        </div>
      </section>
      <div className="customer-explainer">
        <Info size={20} />
        <p>
          Only applications created through your account appear here. Company
          discovery from PAN will be available after the provider connection is
          validated.
        </p>
      </div>
    </>
  );
}

function CustomerBusiness({ c, entity, customer, config, action, onSave }) {
  const constitution = c?.constitution || entity;
  const [form, setForm] = useState({
    name: c?.name || "",
    constitution,
    amount: c?.amount || 1000000,
    city: c?.city || "",
    sector: c?.sector || "manufacturing",
    vintageMonths: c?.vintageMonths ?? 36,
    businessPan: c?.businessPan || "",
    gstin: c?.gstin || "",
    synthetic: c?.synthetic || false,
    role: entities.find((e) => e.name === constitution)?.role || "Owner",
    shareholding: constitution === "Sole Proprietorship" ? 100 : 0,
  });
  const [accepted, setAccepted] = useState(false),
    [clientKey] = useState(() => crypto.randomUUID());
  const field = (key) => ({
    value: form[key],
    onChange: (e) =>
      setForm({
        ...form,
        [key]: ["amount", "vintageMonths", "shareholding"].includes(key)
          ? Number(e.target.value)
          : e.target.value,
      }),
  });
  return (
    <>
      <FlowHeading
        eyebrow="NEW BUSINESS LOAN APPLICATION"
        title="Tell us about your business"
        detail="Add the details for one business. Your team will verify them against your documents."
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            ...form,
            products: c?.products || products,
            clientKey,
            consent: accepted,
          });
        }}
      >
        <div className="customer-business-layout">
          <section className="customer-card tone-mint">
            <div className="customer-section-heading">
              <h2>Business identity</h2>
              <Badge>Declared details</Badge>
            </div>
            <Field
              label="Registered business name"
              required
              maxLength={180}
              {...field("name")}
            />
            <Field label="Business type">
              <input value={constitution} readOnly />
            </Field>
            <div className="form-grid">
              <Field
                label="Business PAN (optional)"
                maxLength={10}
                pattern="[A-Z]{5}[0-9]{4}[A-Z]"
                value={form.businessPan}
                onChange={(e) =>
                  setForm({
                    ...form,
                    businessPan: e.target.value.toUpperCase(),
                  })
                }
              />
              <Field
                label="GSTIN (optional)"
                maxLength={15}
                pattern="[0-9]{2}[A-Z0-9]{13}"
                value={form.gstin}
                onChange={(e) =>
                  setForm({ ...form, gstin: e.target.value.toUpperCase() })
                }
              />
            </div>
            <div className="form-grid">
              <Field label="City" required maxLength={180} {...field("city")} />
              <Field label="Business activity">
                <Select {...field("sector")}>
                  {["retail", "wholesale", "manufacturing", "services"].map(
                    (p) => (
                      <option key={p} value={p}>
                        {p[0].toUpperCase() + p.slice(1)}
                      </option>
                    ),
                  )}
                </Select>
              </Field>
            </div>
            <Field
              label="Business vintage (completed months)"
              hint="For example, 2 years 5 months = 29 months."
              type="number"
              required
              min={0}
              max={1200}
              {...field("vintageMonths")}
            />
          </section>
          <div>
            <section className="customer-card tone-blue">
              <Landmark size={26} />
              <h2>Your funding requirement</h2>
              <p>Unsecured business loans up to ₹20 lakh.</p>
              <Field
                label="Requested loan amount (₹)"
                type="number"
                required
                min={1}
                max={2000000}
                step={1}
                {...field("amount")}
              />
              <input
                className="customer-range"
                aria-label="Adjust requested loan amount"
                type="range"
                min={100000}
                max={2000000}
                step={50000}
                value={form.amount}
                onChange={(e) =>
                  setForm({ ...form, amount: Number(e.target.value) })
                }
              />
              <div className="customer-range-labels">
                <span>₹1 lakh</span>
                <span>₹20 lakh</span>
              </div>
              <p className="customer-help">
                This is a requested amount. Your assessed eligibility and any
                offer remain subject to lender review.
              </p>
            </section>
            {!c && (
              <section className="customer-card">
                <h3>Your relationship to this business</h3>
                <p className="customer-help">
                  {customer.name} · Mobile ending {customer.mobile.slice(-4)}
                </p>
                <Field label="Your relationship">
                  <Select {...field("role")}>
                    {(constitution === "Sole Proprietorship"
                      ? ["Proprietor"]
                      : ["Partner", "Director", "Owner", "Guarantor"]
                    ).map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label="Your declared ownership (%)"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  required
                  {...field("shareholding")}
                />
              </section>
            )}
          </div>
        </div>
        {!c && (
          <section className="customer-card customer-consent-box">
            <label className="check-row customer-check">
              <input
                type="checkbox"
                required
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              <span>
                <strong>Permission to collect and review your documents</strong>
                {config.consentText} I am authorized to act for this business
                and share its documents. Other people will provide their own
                document consent separately.
              </span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={form.synthetic}
                onChange={(e) =>
                  setForm({ ...form, synthetic: e.target.checked })
                }
              />
              <span>This is a fictional sample application for testing.</span>
            </label>
          </section>
        )}
        <div className="customer-form-actions">
          <span>
            <LockKeyhole size={16} /> Saved to your workspace when you continue
          </span>
          <Button type="submit" busy={action.busy}>
            Save business and continue
          </Button>
        </div>
      </form>
    </>
  );
}

function FlowHeading({
  eyebrow = "YOUR BUSINESS LOAN APPLICATION",
  title,
  detail,
}) {
  return (
    <div className="customer-flow-heading">
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      <p>{detail}</p>
    </div>
  );
}

function CustomerPeople({ c, action, update, onBack, onNext }) {
  const empty = {
    name: "",
    mobile: "",
    pan: "",
    role: c.constitution === "Private Limited" ? "Director" : "Partner",
    shareholding: 0,
  };
  const [form, setForm] = useState(empty),
    [editing, setEditing] = useState(null);
  const total = c.parties.reduce((n, p) => n + p.shareholding, 0);
  const onField = (k) => ({
    value: form[k],
    onChange: (e) =>
      setForm({
        ...form,
        [k]:
          k === "shareholding"
            ? Number(e.target.value)
            : k === "pan"
              ? e.target.value.toUpperCase()
              : e.target.value,
      }),
  });
  return (
    <>
      <FlowHeading
        title="The people behind your business"
        detail="Include every partner or director, relevant owners and guarantors. Each person is assessed separately."
      />
      <section className="customer-card tone-blue customer-ownership">
        <div>
          <strong>Declared ownership recorded</strong>
          <b>{Number(total.toFixed(2))}%</b>
        </div>
        <div
          className="customer-progress"
          role="progressbar"
          aria-label="Declared ownership recorded"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={total}
        >
          <span style={{ width: `${total}%` }} />
        </div>
        <p>
          Ownership is declared, not verified. Any lender-specific coverage
          threshold requires manual review.
        </p>
      </section>
      <div className="customer-people-grid">
        <section className="customer-card tone-mint">
          <h2>{editing ? "Edit related person" : "Add a related person"}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              action.run(async () => {
                await update(
                  editing ? `/parties/${editing}` : "/parties",
                  editing ? "PATCH" : "POST",
                  form,
                );
                setForm(empty);
                setEditing(null);
              });
            }}
          >
            <Field
              label="Full name"
              required
              maxLength={180}
              {...onField("name")}
            />
            <div className="form-grid">
              <Field label="Relationship">
                <Select {...onField("role")}>
                  {[
                    ...(c.constitution === "Sole Proprietorship"
                      ? ["Proprietor"]
                      : []),
                    "Partner",
                    "Director",
                    "Owner",
                    "Guarantor",
                  ].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Shareholding (%)"
                type="number"
                min={0}
                max={100}
                step="0.01"
                required
                {...onField("shareholding")}
              />
            </div>
            <Field
              label="Mobile number"
              type="tel"
              inputMode="numeric"
              required
              pattern="[6-9][0-9]{9}"
              maxLength={10}
              readOnly={editing === c.customerPartyId}
              {...onField("mobile")}
            />
            <Field
              label="Personal PAN (optional)"
              pattern="[A-Z]{5}[0-9]{4}[A-Z]"
              maxLength={10}
              {...onField("pan")}
            />
            <p className="customer-help">
              The team will arrange this person’s separate consent and identity
              review. Adding a person does not verify them.
            </p>
            <div className="button-row">
              <Button busy={action.busy} type="submit">
                {editing ? "Save person" : "Add person"}
              </Button>
              {editing && (
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setForm(empty);
                  }}
                >
                  Cancel edit
                </Button>
              )}
            </div>
          </form>
        </section>
        <section className="customer-card tone-purple">
          <div className="customer-section-heading">
            <h2>Related people</h2>
            <Badge>{c.parties.length} added</Badge>
          </div>
          <div className="customer-people-list">
            {c.parties.map((p) => (
              <article key={p.id}>
                <div className="customer-person-title">
                  <div>
                    <strong>{p.name}</strong>
                    <small>
                      {p.role}
                      {p.id === c.customerPartyId ? " · You" : ""}
                    </small>
                  </div>
                  <b>{p.shareholding}%</b>
                </div>
                <div className="customer-person-details">
                  <span>PAN: {p.maskedPan}</span>
                  <Badge tone="amber">Pending verification</Badge>
                </div>
                {p.editable && (
                  <div className="customer-inline-actions">
                    <button
                      className="text-button"
                      onClick={() => {
                        setEditing(p.id);
                        setForm({
                          name: p.name,
                          mobile: p.mobile,
                          pan: p.pan || "",
                          role: p.role,
                          shareholding: p.shareholding,
                        });
                      }}
                    >
                      <Pencil size={14} /> Edit
                    </button>
                    {p.id !== c.customerPartyId && (
                      <button
                        className="text-button"
                        disabled={action.busy}
                        onClick={() =>
                          action.run(async () => {
                            await update(`/parties/${p.id}`, "DELETE", {});
                            if (editing === p.id) {
                              setEditing(null);
                              setForm(empty);
                            }
                          })
                        }
                      >
                        Remove
                      </button>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
      <div className="customer-form-actions">
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button disabled={!!editing || !!form.name.trim()} onClick={onNext}>
          Continue to documents
        </Button>
      </div>
      {(editing || form.name.trim()) && (
        <p className="customer-help right">
          Save the person above before continuing.
        </p>
      )}
    </>
  );
}

function CustomerDocuments({
  c,
  action,
  update,
  call,
  base,
  onUpdate,
  onBack,
  onNext,
}) {
  const [requestId, setRequestId] = useState(c.requests[0]?.id || ""),
    [accountId, setAccountId] = useState(c.bankAccounts[0]?.id || ""),
    [file, setFile] = useState(null),
    [bank, setBank] = useState(""),
    [last4, setLast4] = useState(""),
    [preview, setPreview] = useState(null),
    [success, setSuccess] = useState("");
  const request = c.requests.find((r) => r.id === requestId);
  const previewUrl = (d) =>
    `/v1${base}/applications/${c.id}/documents/${d.id}/preview`;
  const chooseFile = (f) => {
    setSuccess("");
    setFile(f || null);
  };
  return (
    <>
      <FlowHeading
        title="Bring your business story together"
        detail="Upload what you have now. Your team will confirm the exact documents and periods required for each lender."
      />
      <div className="customer-document-grid">
        <section className="customer-card tone-blue customer-connect">
          <div className="customer-icon blue">
            <Landmark size={27} />
          </div>
          <Badge>Coming after provider UAT</Badge>
          <h2>Connect a bank account</h2>
          <p>
            Account linking will be available once the provider journey and
            consent flow have been validated.
          </p>
          <div className="customer-bank-icons">
            <Landmark />
            <Landmark />
            <Landmark />
          </div>
          <Button disabled>Bank connection unavailable</Button>
          <p className="customer-help">
            You can continue by uploading statements. We never ask for a banking
            password.
          </p>
        </section>
        <section className="customer-card customer-upload-card">
          <div className="customer-icon mint">
            <Upload size={26} />
          </div>
          <h2>Upload your documents</h2>
          <p>PDF, PNG or JPEG · Up to 10 MB per file.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              action.run(async () => {
                if (!file) throw new Error("Choose a document to upload.");
                if (file.size > 10 * 1024 * 1024)
                  throw new Error("Each file must be 10 MB or smaller.");
                const data = new FormData();
                data.set("requestId", requestId);
                data.set("version", String(c.version));
                if (request?.type === "bank_statement")
                  data.set("accountId", accountId);
                data.set("file", file);
                const saved = await call(
                  `/applications/${c.id}/documents`,
                  "POST",
                  data,
                );
                onUpdate(saved);
                setSuccess(`${file.name} was uploaded for review.`);
                setFile(null);
              });
            }}
          >
            <Field label="Document request">
              <Select
                value={requestId}
                onChange={(e) => {
                  setRequestId(e.target.value);
                  setSuccess("");
                }}
              >
                {c.requests.map((r) => (
                  <option value={r.id} key={r.id}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </Field>
            {request?.type === "bank_statement" && (
              <Field label="Business bank account">
                <Select
                  required
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  <option value="">Choose a registered account</option>
                  {c.bankAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.bank} · {a.last4}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <label
              className={`customer-dropzone ${file ? "has-file" : ""}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                chooseFile(e.dataTransfer.files[0]);
              }}
            >
              <input
                key={file ? "chosen" : "empty"}
                aria-label="Choose document file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => chooseFile(e.target.files[0])}
              />
              {file ? <CircleCheck size={34} /> : <Upload size={34} />}
              <strong>{file?.name || "Drop a file here or browse"}</strong>
              <span>
                {file
                  ? `${(file.size / 1024).toFixed(0)} KB · Ready to upload`
                  : "Your file will be saved after you select Upload document."}
              </span>
            </label>
            {file && (
              <button
                type="button"
                className="text-button"
                onClick={() => chooseFile(null)}
              >
                Remove selected file
              </button>
            )}
            <Button
              type="submit"
              busy={action.busy}
              disabled={
                !file || (request?.type === "bank_statement" && !accountId)
              }
            >
              Upload document
            </Button>
            {success && (
              <p className="customer-success-message" role="status">
                <Check size={16} /> {success}
              </p>
            )}
          </form>
        </section>
      </div>
      <section className="customer-card customer-bank-register">
        <div>
          <h3>Your business bank accounts</h3>
          <p className="customer-help">
            Register every business account. Each statement stays linked to its
            own account.
          </p>
          <div className="customer-tags">
            {c.bankAccounts.map((a) => (
              <span key={a.id}>
                {a.bank} · {a.last4}
              </span>
            ))}
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            action.run(async () => {
              const updated = await update("/bank-accounts", "POST", {
                bank,
                last4,
              });
              setAccountId(updated.bankAccounts.at(-1).id);
              setBank("");
              setLast4("");
            });
          }}
        >
          <Field
            label="Bank name"
            required
            maxLength={180}
            value={bank}
            onChange={(e) => setBank(e.target.value)}
          />
          <Field
            label="Account’s last 4 digits"
            required
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            value={last4}
            onChange={(e) => setLast4(e.target.value)}
          />
          <Button variant="secondary" type="submit" busy={action.busy}>
            Add account
          </Button>
        </form>
      </section>
      <section className="customer-card">
        <div className="customer-section-heading">
          <h2>Your document checklist</h2>
          <Badge>{c.documents.length} files received</Badge>
        </div>
        <div className="customer-request-list">
          {c.requests.map((r) => {
            const docs = c.documents.filter((d) => d.requestId === r.id);
            return (
              <article key={r.id}>
                <div className="customer-request-label">
                  <FileText size={20} />
                  <div>
                    <strong>{r.label}</strong>
                    <p>{r.period}</p>
                  </div>
                  <Badge tone={r.status === "accepted" ? "green" : "amber"}>
                    {r.status.replaceAll("_", " ")}
                  </Badge>
                </div>
                {docs.map((d) => (
                  <div className="customer-file-row" key={d.id}>
                    <span>
                      {d.name}
                      <small>
                        Version {d.version}
                        {d.accountId
                          ? ` · ${c.bankAccounts.find((a) => a.id === d.accountId)?.bank || "Business account"}`
                          : ""}{" "}
                        · {d.status}
                      </small>
                    </span>
                    <button
                      className="text-button"
                      onClick={() => setPreview(d)}
                      aria-label={`Preview ${d.name} version ${d.version}`}
                    >
                      <Eye size={16} /> Preview
                    </button>
                  </div>
                ))}
              </article>
            );
          })}
        </div>
        {c.otherPeoplePending > 0 && (
          <div className="customer-explainer">
            <Users size={19} />
            <p>
              Documents for {c.otherPeoplePending} other related{" "}
              {c.otherPeoplePending === 1 ? "person require" : "people require"}{" "}
              separate consent. Your team can send them individual upload links.
            </p>
          </div>
        )}
      </section>
      <div className="customer-document-permission">
        <ShieldCheck size={17} />
        <span>
          You have given permission to collect these documents. Uploaded files
          require review.
        </span>
        <button
          className="text-button"
          disabled={action.busy}
          onClick={() =>
            action.run(() => update("/consent/withdraw", "POST", {}))
          }
        >
          Withdraw consent
        </button>
      </div>
      <div className="customer-form-actions">
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button onClick={onNext}>
          {c.submittedAt
            ? "Back to application status"
            : "Continue to products"}
        </Button>
      </div>
      {preview && (
        <Modal
          wide
          title={preview.name}
          subtitle="Uploaded document · subject to manual verification"
          onClose={() => setPreview(null)}
        >
          <div className="modal-body customer-preview">
            {preview.mime === "application/pdf" ? (
              <iframe title={preview.name} src={previewUrl(preview)} />
            ) : (
              <img src={previewUrl(preview)} alt={preview.name} />
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

function CustomerProducts({ c, action, update, onBack, onNext }) {
  const [selected, setSelected] = useState(c.products);
  return (
    <>
      <FlowHeading
        title="Choose how your business is assessed"
        detail="Three separate products, with different evidence. Select the options you want the team to consider."
      />
      <div className="customer-product-grid">
        {["Banking", "GST Surrogate", "Income"].map((p) => {
          const { icon: Icon, tone, lead, detail } = productInfo[p];
          const checked = selected.includes(p);
          return (
            <label
              className={`customer-card customer-product tone-${tone} ${checked ? "selected" : ""}`}
              key={p}
            >
              <div className="customer-card-top">
                <div className="customer-icon">
                  <Icon size={27} />
                </div>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setSelected(
                      checked
                        ? selected.filter((s) => s !== p)
                        : [...selected, p],
                    )
                  }
                  aria-label={`Assess ${p}`}
                />
              </div>
              <Badge>Separate assessment</Badge>
              <h2>{p}</h2>
              <h3>{lead}</h3>
              <p>{detail}</p>
              <div className="customer-product-bottom">
                <Clock3 size={17} />
                <span>Eligibility and terms require review</span>
              </div>
            </label>
          );
        })}
      </div>
      <div className="customer-explainer">
        <Info size={21} />
        <p>
          These are assessment choices, not pre-approved loan offers. Lender
          recommendations become available after the internal credit review.
          Rates, fees and timelines have not been confirmed.
        </p>
      </div>
      <div className="customer-form-actions">
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button
          busy={action.busy}
          disabled={!selected.length}
          onClick={() =>
            action.run(async () => {
              await update("", "PATCH", { products: selected });
              onNext();
            })
          }
        >
          Save products and review
        </Button>
      </div>
    </>
  );
}

function CustomerReview({ c, action, workspace, onEdit, onSubmit }) {
  const [details, setDetails] = useState(false),
    [people, setPeople] = useState(false),
    [pending, setPending] = useState(false);
  return (
    <>
      <FlowHeading
        title="One last look before you apply"
        detail={`Review your details, then submit your application to ${workspace.name}.`}
      />
      <section className="customer-review-amount">
        <div>
          <span>REQUESTED BUSINESS LOAN</span>
          <strong>{money(c.amount)}</strong>
          <p>{c.name}</p>
        </div>
        <Badge tone="amber">Subject to assessment</Badge>
      </section>
      <section className="customer-card customer-review-summary">
        <ReviewSection
          icon={Building2}
          title="Business details"
          onEdit={() => onEdit(0)}
        >
          <dl>
            <div>
              <dt>Business</dt>
              <dd>{c.name}</dd>
            </div>
            <div>
              <dt>Type / city</dt>
              <dd>
                {c.constitution} · {c.city}
              </dd>
            </div>
            <div>
              <dt>Business PAN / GSTIN</dt>
              <dd>
                {mask(c.businessPan)} / {mask(c.gstin)}
              </dd>
            </div>
            <div>
              <dt>Identity status</dt>
              <dd>Declared · pending verification</dd>
            </div>
          </dl>
        </ReviewSection>
        <ReviewSection
          icon={Users}
          title="Related people"
          onEdit={() => onEdit(1)}
        >
          <div className="customer-review-persons">
            {c.parties.map((p) => (
              <span key={p.id}>
                {p.name} · {p.role} · {p.shareholding}%
              </span>
            ))}
          </div>
          <p className="customer-help">
            Personal and commercial bureau checks remain pending. Adding a
            person does not authorize an enquiry.
          </p>
        </ReviewSection>
        <ReviewSection
          icon={FileText}
          title="Financial evidence"
          onEdit={() => onEdit(2)}
        >
          <dl>
            <div>
              <dt>Registered business accounts</dt>
              <dd>{c.bankAccounts.length}</dd>
            </div>
            <div>
              <dt>Uploaded files</dt>
              <dd>{c.documents.length}</dd>
            </div>
            <div>
              <dt>Requests accepted by the team</dt>
              <dd>
                {c.requests.filter((r) => r.status === "accepted").length} of{" "}
                {c.requests.length}
              </dd>
            </div>
          </dl>
        </ReviewSection>
        <ReviewSection
          icon={Layers3}
          title="Products to assess"
          onEdit={() => onEdit(3)}
        >
          <div className="customer-tags">
            {c.products.map((p) => (
              <span key={p}>{p}</span>
            ))}
          </div>
        </ReviewSection>
      </section>
      <div className="customer-explainer">
        <Info size={20} />
        <p>
          {c.documents.length
            ? "Your uploaded evidence will be reviewed."
            : "You haven’t uploaded documents yet. You can submit now and add them from your application status page."}{" "}
          The team will confirm missing documents and lender-specific
          requirements. This application will not be sent to lenders
          automatically.
        </p>
      </div>
      <section className="customer-card customer-confirmations">
        <label className="check-row customer-check">
          <input
            type="checkbox"
            checked={details}
            onChange={(e) => setDetails(e.target.checked)}
          />
          <span>
            I confirm the information I provided is accurate and I am authorized
            to apply for this business.
          </span>
        </label>
        <label className="check-row customer-check">
          <input
            type="checkbox"
            checked={people}
            onChange={(e) => setPeople(e.target.checked)}
          />
          <span>
            I have included all partners or directors and the relevant owners
            and guarantors for review.
          </span>
        </label>
        <label className="check-row customer-check">
          <input
            type="checkbox"
            checked={pending}
            onChange={(e) => setPending(e.target.checked)}
          />
          <span>
            I understand that documents, identity and lender policies require
            review, and submitting this application does not mean a loan is
            approved.
          </span>
        </label>
      </section>
      <div className="customer-form-actions">
        <Button variant="secondary" onClick={() => onEdit(3)}>
          Back
        </Button>
        <Button
          disabled={!details || !people || !pending}
          busy={action.busy}
          onClick={() =>
            onSubmit({
              detailsConfirmed: details,
              peopleConfirmed: people,
              pendingReviewAcknowledged: pending,
            })
          }
        >
          Submit application
        </Button>
      </div>
    </>
  );
}

function ReviewSection({ icon: Icon, title, onEdit, children }) {
  return (
    <section>
      <div className="customer-section-heading">
        <h3>
          <Icon size={20} /> {title}
        </h3>
        <button className="text-button" onClick={onEdit}>
          Edit
        </button>
      </div>
      {children}
    </section>
  );
}

function CustomerReceipt({ c, base, workspace, onHome, onDocuments }) {
  return (
    <div className="customer-receipt">
      <div className="customer-success-icon">
        <CircleCheck size={42} />
      </div>
      <div className="eyebrow">RECEIVED BY {workspace.name.toUpperCase()}</div>
      <h1>
        {c.recommendations.length
          ? "Your review is ready."
          : "Your application is submitted."}
      </h1>
      <p>
        {c.name} · {money(c.amount)} requested
        <br />
        You can return here to track progress and add documents.
      </p>
      <div className="customer-reference">
        <span>Application reference</span>
        <strong>{c.id.toUpperCase()}</strong>
        <small>
          Submitted {date(c.submittedAt)}
          {c.synthetic ? " · Fictional sample" : ""}
        </small>
      </div>
      {c.recommendations.length > 0 && (
        <section className="customer-card customer-recommendations">
          <h2>Recommended for further lender review</h2>
          <p>These are reviewed candidates, not confirmed loan offers.</p>
          {c.recommendations.map((r) => (
            <div key={`${r.lender}:${r.product}`}>
              <Landmark size={20} />
              <strong>{r.lender}</strong>
              <Badge>{r.product}</Badge>
            </div>
          ))}
        </section>
      )}
      <section className="customer-card customer-next">
        <h2>What happens next?</h2>
        <div>
          <span className="customer-icon blue">
            <FileText size={20} />
          </span>
          <section>
            <h3>Application and document review</h3>
            <p>
              The team checks your business details and evidence. You can add
              documents while the review is in progress.
            </p>
          </section>
        </div>
        <div>
          <span className="customer-icon purple">
            <Users size={20} />
          </span>
          <section>
            <h3>People and business verification</h3>
            <p>
              Separate consent and information may be requested from partners,
              directors, owners or guarantors.
            </p>
          </section>
        </div>
        <div>
          <span className="customer-icon mint">
            <Landmark size={20} />
          </span>
          <section>
            <h3>Lender recommendations</h3>
            <p>
              After review, the team records suitable lender/product candidates.
              Any loan offer and disbursement are the lender’s decision.
            </p>
          </section>
        </div>
      </section>
      <div className="customer-receipt-notes">
        <div className="customer-card">
          <Clock3 size={22} />
          <h3>Stay in the loop</h3>
          <p>
            Use the same mobile number to return to this workspace. The team
            will confirm the next steps and timing.
          </p>
        </div>
        <div className="customer-card">
          <ShieldCheck size={22} />
          <h3>You stay in control</h3>
          <p>
            No lender submission, bureau enquiry, email or SMS has been sent by
            this local draft.
          </p>
        </div>
      </div>
      <div className="customer-receipt-actions">
        <a
          className="button secondary"
          href={`/v1${base}/applications/${c.id}/receipt`}
        >
          <Download size={17} /> Download confirmation
        </a>
        <Button onClick={onDocuments}>Manage documents</Button>
        <Button variant="ghost" onClick={onHome}>
          My applications
        </Button>
      </div>
    </div>
  );
}
