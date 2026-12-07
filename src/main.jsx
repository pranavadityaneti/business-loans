import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Files,
  SlidersHorizontal,
  Users,
  PlugZap,
  Plus,
  Search,
  Bell,
  ChevronRight,
  ChevronsUpDown,
  LogOut,
  ArrowUpRight,
  Building2,
  Wallet,
  Clock3,
  ClipboardCheck,
  ShieldCheck,
} from "lucide-react";
import { api, post, money, roles, products, initials, can } from "./lib";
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
import { ApplicationDetail, NewApplication } from "./workspace";
import { PolicyLibrary, Settings, Integrations } from "./settings";
import { Portal } from "./portal";
import { CustomerApp } from "./customer";
import "./styles.css";

function App() {
  const [session, setSession] = useState(null),
    [loading, setLoading] = useState(true),
    [path, setPath] = useState(location.pathname),
    [users, setUsers] = useState([]),
    [switching, setSwitching] = useState(false);
  const [cases, setCases] = useState([]),
    [creating, setCreating] = useState(false);
  const action = useAction();
  const navigate = (p) => {
    history.pushState({}, "", p);
    setPath(p);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const fn = () => setPath(location.pathname);
    window.addEventListener("popstate", fn);
    return () => window.removeEventListener("popstate", fn);
  }, []);
  const loadSession = async () => {
    try {
      const s = await api("/me");
      setSession(s);
      setCases(await api("/applications"));
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (path !== "/portal" && !path.startsWith("/apply")) {
      loadSession();
      api("/demo-users")
        .then((d) => setUsers(d.users))
        .catch(() => {});
    } else setLoading(false);
  }, []);
  if (path === "/portal") return <Portal />;
  if (path === "/apply" || path.startsWith("/apply/"))
    return <CustomerApp workspaceId={path.split("/")[2] || "kredence"} />;
  if (loading)
    return (
      <div className="loading-screen">
        <div className="brand-mark">k</div>
        <p>Opening your workspace…</p>
      </div>
    );
  if (!session) return <Login users={users} onLogin={loadSession} />;
  const { user, workspace } = session;
  const caseId = path.startsWith("/applications/") ? path.split("/")[2] : null;
  const nav = [
    ["/", "Applications", LayoutDashboard],
    ["/policies", "Lender policies", SlidersHorizontal],
    ["/integrations", "Integrations", PlugZap],
    ["/team", "Team & workspace", Users],
  ];
  async function switchUser(email) {
    await post("/auth/logout", {});
    await post("/auth/login", { email, password: "Demo@2026" });
    await loadSession();
    setSwitching(false);
    navigate("/");
  }
  return (
    <div className="shell" style={{ "--accent": workspace.accent }}>
      <aside className="sidebar">
        <a
          className="brand"
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate("/");
          }}
        >
          <span className="brand-mark">k</span>
          <span>
            {workspace.name}
            <small>CREDIT WORKSPACE</small>
          </span>
        </a>
        <div className="workspace-label">
          <span>{workspace.initials}</span>
          <div>
            {workspace.name}
            <small>Business lending</small>
          </div>
          <ChevronsUpDown size={15} />
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {nav.map(([href, label, Icon]) => (
            <a
              key={href}
              href={href}
              onClick={(e) => {
                e.preventDefault();
                navigate(href);
              }}
              className={
                (href === "/" ? path === "/" || !!caseId : path === href)
                  ? "active"
                  : ""
              }
            >
              <Icon size={19} />
              {label}
              {href === "/" && (
                <span className="nav-count">{cases.length}</span>
              )}
            </a>
          ))}
        </nav>
        <div className="sidebar-note">
          <ShieldCheck size={22} />
          <strong>Built for considered decisions</strong>
          <p>Evidence, lender policies and human judgement in one place.</p>
        </div>
        <div className="sidebar-bottom">
          <div className="connection">
            <span />
            Kredy ·{" "}
            {session.provider.configured ? "UAT configured" : "Awaiting UAT"}
          </div>
          <button className="user-card" onClick={() => setSwitching(true)}>
            <span className="avatar">{initials(user.name)}</span>
            <span>
              {user.name}
              <small>{roles[user.roles[0]]}</small>
            </span>
            <ChevronsUpDown size={16} />
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace
            <ChevronRight size={14} />
            <span>
              {caseId
                ? "Applications"
                : nav.find((n) => n[0] === path)?.[1] || "Applications"}
            </span>
          </div>
          <div className="topbar-right">
            <Badge tone="amber">Prototype</Badge>
            <span className="topbar-date">
              {new Date().toLocaleDateString("en-IN", {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "Asia/Kolkata",
              })}
            </span>
            <button
              className="icon-button"
              title="Sign out"
              aria-label="Sign out"
              onClick={() =>
                action.run(async () => {
                  await post("/auth/logout", {});
                  setSession(null);
                })
              }
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <div className="content">
          <a
            className="customer-entry-link"
            href={`/apply/${workspace.id}`}
            target="_blank"
            rel="noreferrer"
          >
            Open customer application journey
          </a>
          <ErrorBox error={action.error} />
          {caseId ? (
            <ApplicationDetail
              key={caseId}
              id={caseId}
              user={user}
              navigate={navigate}
              onChanged={async () => setCases(await api("/applications"))}
            />
          ) : path === "/policies" ? (
            <PolicyLibrary />
          ) : path === "/integrations" ? (
            <Integrations session={session} />
          ) : path === "/team" ? (
            <Settings session={session} onUpdate={loadSession} />
          ) : (
            <Applications
              cases={cases}
              user={user}
              navigate={navigate}
              onCreate={() => setCreating(true)}
            />
          )}
        </div>
        <footer className="app-footer">
          Internal recommendations only. Draft lender policies require credit
          review.
          <span>Kredy integration · awaiting UAT validation</span>
        </footer>
      </main>
      {creating && (
        <NewApplication
          onClose={() => setCreating(false)}
          onCreated={async (c) => {
            setCreating(false);
            setCases(await api("/applications"));
            navigate(`/applications/${c.id}`);
          }}
        />
      )}
      {switching && (
        <Modal
          title="Switch demo user"
          subtitle="Each role uses a separate signed-in account. Workspace access stays isolated."
          onClose={() => setSwitching(false)}
        >
          <div className="modal-body">
            <ErrorBox error={action.error} />
            <div className="user-options">
              {users.map((u) => (
                <button
                  key={u.email}
                  disabled={action.busy}
                  onClick={() => action.run(() => switchUser(u.email))}
                >
                  <span className="avatar">{initials(u.name)}</span>
                  <span>
                    <strong>{u.name}</strong>
                    <small>
                      {roles[u.roles[0]]} · {u.workspace}
                    </small>
                  </span>
                  {u.email === user.email && (
                    <Badge tone="green">Current</Badge>
                  )}
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Login({ users, onLogin }) {
  const [email, setEmail] = useState("operations@kredence.demo"),
    [password, setPassword] = useState("Demo@2026");
  const action = useAction();
  return (
    <div className="login">
      <section className="login-story">
        <div className="brand">
          <span className="brand-mark light">k</span>
          <span>
            Kredence<small>CREDIT WORKSPACE</small>
          </span>
        </div>
        <div>
          <Badge>BUSINESS LENDING, WITH CONTEXT</Badge>
          <h1>
            Every business has a story.
            <br />
            <em>See the full picture.</em>
          </h1>
          <p>
            Bring financial evidence, people and lender policies together. Make
            recommendations you can explain.
          </p>
          <div className="login-products">
            {products.map((p) => (
              <span key={p}>{p}</span>
            ))}
          </div>
        </div>
        <small>
          Prepared for Kredy integrations · Built for your credit team
        </small>
      </section>
      <section className="login-form">
        <Badge tone="amber">First draft · sample workspace</Badge>
        <h2>Welcome to your workspace</h2>
        <p>
          Explore the complete application journey with sample cases and real
          document uploads.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            action.run(async () => {
              await post("/auth/login", { email, password });
              await onLogin();
            });
          }}
        >
          <Field label="Demo account">
            <Select value={email} onChange={(e) => setEmail(e.target.value)}>
              {users.map((u) => (
                <option key={u.email} value={u.email}>
                  {u.name} · {roles[u.roles[0]]} · {u.workspace}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <ErrorBox error={action.error} />
          <Button type="submit" busy={action.busy}>
            Open workspace
          </Button>
        </form>
        <div className="demo-note">
          <ShieldCheck size={18} />
          <p>
            Demo password: <strong>Demo@2026</strong>
            <br />
            OTP and provider analysis are simulated. Uploaded files are saved
            privately on this local server.
          </p>
        </div>
        <a className="customer-entry-link" href="/apply/kredence">
          Applying for your business? Start your application
        </a>
      </section>
    </div>
  );
}

function Applications({ cases, user, navigate, onCreate }) {
  const [query, setQuery] = useState(""),
    [product, setProduct] = useState("All products"),
    [stage, setStage] = useState("All stages");
  const filtered = cases.filter(
    (c) =>
      `${c.name} ${c.city} ${c.id}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (product === "All products" || c.products.includes(product)) &&
      (stage === "All stages" || c.stage === stage),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">YOUR CREDIT DESK</div>
          <h1>Applications</h1>
          <p>
            A clear view of every business, from first document to
            recommendation.
          </p>
        </div>
        {can(user, "create") && (
          <Button onClick={onCreate}>
            <Plus size={18} />
            New application
          </Button>
        )}
      </div>
      <div className="stats-grid">
        <Stat
          label="Active applications"
          value={cases.length.toString().padStart(2, "0")}
          detail="One business per application"
          icon={Files}
        />
        <Stat
          label="Requested funding"
          value={money(
            cases.reduce((s, c) => s + c.amount, 0),
            true,
          )}
          detail="Unsecured · up to ₹20 lakh each"
          icon={Wallet}
        />
        <Stat
          label="Awaiting documents"
          value={cases
            .filter((c) => c.requests.some((r) => r.status !== "accepted"))
            .length.toString()
            .padStart(2, "0")}
          detail="Outstanding evidence requests"
          icon={Clock3}
        />
        <Stat
          label="In credit review"
          value={cases
            .filter((c) => c.stage === "Review findings")
            .length.toString()
            .padStart(2, "0")}
          detail="Findings ready for a closer look"
          icon={ClipboardCheck}
        />
      </div>
      <div className="section-heading">
        <div>
          <h2>
            Application pipeline <span className="count">{cases.length}</span>
          </h2>
          <p>Track progress and pick up the next action.</p>
        </div>
        <Badge tone="green">
          <ShieldCheck size={13} />
          Isolated workspace
        </Badge>
      </div>
      <section className="panel">
        <div className="table-toolbar">
          <label className="search">
            <Search size={18} />
            <input
              aria-label="Search applications"
              placeholder="Search business, city or application…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="filters">
            <Select
              aria-label="Filter by product"
              value={product}
              onChange={(e) => setProduct(e.target.value)}
            >
              {["All products", ...products].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Select>
            <Select
              aria-label="Filter by stage"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
            >
              {["All stages", ...new Set(cases.map((c) => c.stage))].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </Select>
          </div>
        </div>
        <div className="table-scroll">
          <table className="application-table">
            <thead>
              <tr>
                <th>Business</th>
                <th>Products</th>
                <th>Requested amount</th>
                <th>Stage</th>
                <th>Documents</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c, i) => (
                <tr key={c.id}>
                  <td>
                    <button
                      className="business-link"
                      onClick={() => navigate(`/applications/${c.id}`)}
                    >
                      <span className={`business-avatar a${i % 4}`}>
                        <Building2 size={21} />
                      </span>
                      <span>
                        <strong>{c.name}</strong>
                        <small>
                          {c.constitution} · {c.city}
                          {c.synthetic ? " · Sample" : ""}
                        </small>
                      </span>
                    </button>
                  </td>
                  <td>
                    <div className="product-stack">
                      {c.products.map((p) => (
                        <span key={p}>{p}</span>
                      ))}
                    </div>
                  </td>
                  <td className="amount">{money(c.amount)}</td>
                  <td>
                    <Status value={c.stage} />
                  </td>
                  <td>
                    <div className="coverage">
                      <span>
                        {
                          c.requests.filter((r) => r.status === "accepted")
                            .length
                        }{" "}
                        / {c.requests.length}
                      </span>
                      <div>
                        <i
                          style={{
                            width: `${(100 * c.requests.filter((r) => r.status === "accepted").length) / c.requests.length}%`,
                          }}
                        />
                      </div>
                    </div>
                  </td>
                  <td>
                    <button
                      className="icon-button"
                      aria-label={`Open ${c.name}`}
                      onClick={() => navigate(`/applications/${c.id}`)}
                    >
                      <ChevronRight size={19} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <Empty
            title="No applications found"
            description="Try a different search or create your first application."
          />
        )}
        <div className="table-footer">
          Showing {filtered.length} of {cases.length} applications
          <span>All amounts in INR</span>
        </div>
      </section>
      <div className="bottom-grid">
        <section className="insight-card">
          <span className="insight-icon">
            <SlidersHorizontal size={23} />
          </span>
          <div>
            <h3>Three products. Individual assessments.</h3>
            <p>
              Compare GST Surrogate, Banking and Income separately. Each
              lender–product combination retains its own criteria.
            </p>
            <button
              className="text-button"
              onClick={() => navigate("/policies")}
            >
              Explore the 96 policy entries
            </button>
          </div>
        </section>
        <section className="insight-card">
          <span className="insight-icon amber">
            <ClipboardCheck size={23} />
          </span>
          <div>
            <h3>Unclear rules stay with the reviewer.</h3>
            <p>
              Source inconsistencies, missing definitions and discretionary
              criteria remain visible. A draft match is never a loan approval.
            </p>
            <Badge tone="amber">Manual review built in</Badge>
          </div>
        </section>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
