import React, { useState } from "react";
import {
  Plus,
  BarChart3,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Info,
  FileText,
  Check,
  X,
} from "lucide-react";
import { post, money, can, date } from "./lib";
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
import { consolidate } from "../server/analysis";

export function Financials({ c, user, open, reload }) {
  const [account, setAccount] = useState("all");
  const action = useAction();
  const source = c.artifacts.find((a) => a.kind === "analysis");
  const finance = source
    ? consolidate({
        ...source,
        accounts:
          account === "all"
            ? source.accounts
            : source.accounts.filter((a) => a.id === account),
        gstMonthly: account === "all" ? source.gstMonthly : undefined,
      })
    : null;
  const pending = Object.entries(c.facts).filter(
    ([, f]) => f.source === "manual",
  );
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>Financial analysis</h2>
          <p>
            Understand receipts, obligations and coverage across the business.
          </p>
        </div>
        <div className="button-row">
          {can(user, "propose") && (
            <Button variant="secondary" onClick={() => open("fact")}>
              <Plus size={16} />
              Add financial input
            </Button>
          )}
          {source && (
            <Select
              aria-label="Filter bank account"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
            >
              <option value="all">All business accounts</option>
              {source.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.bank} · {a.last4}
                </option>
              ))}
            </Select>
          )}
        </div>
      </div>
      <ErrorBox error={action.error} />
      {finance ? (
        <>
          <div
            className={`message ${source.source === "synthetic" ? "warning" : "info"}`}
          >
            <Info size={18} />
            <span>
              <strong>
                {source.source === "synthetic"
                  ? "Synthetic analysis"
                  : "Verified manual analysis"}
              </strong>{" "}
              · {source.coverage}
              {source.inputVersion !== c.version
                ? " · Application changed since this analysis; refresh before relying on these figures."
                : ""}
            </span>
          </div>
          <div className="stats-grid">
            <Stat
              label="External business credits"
              value={money(finance.summary.totalCredits, true)}
              detail="Supplied period · internal transfers removed"
              icon={ArrowDownLeft}
            />
            <Stat
              label="External debits"
              value={money(finance.summary.totalDebits, true)}
              detail="Supplied period · internal transfers removed"
              icon={ArrowUpRight}
            />
            <Stat
              label="Average monthly balance"
              value={money(finance.summary.averageMonthlyBalance, true)}
              detail="Monthly inputs · not lender-defined daily ABB"
              icon={Wallet}
            />
            <Stat
              label="Existing monthly EMI"
              value={money(finance.existingEmi, true)}
              detail="Source-specific obligations · verify coverage"
              icon={BarChart3}
            />
          </div>
          <div className="financial-grid">
            <section className="panel padded">
              <div className="section-heading">
                <div>
                  <h3>Monthly cash movement</h3>
                  <p>External credits and debits · all values in ₹ lakh</p>
                </div>
                <div className="legend">
                  <span>
                    <i className="green" />
                    Credits
                  </span>
                  <span>
                    <i className="mint" />
                    Debits
                  </span>
                </div>
              </div>
              <CashChart rows={finance.trend} />
            </section>
            <section className="panel padded">
              <div className="section-heading">
                <h3>Analyst observations</h3>
                <Badge>
                  {source.source === "synthetic" ? "Sample" : "Manual"}
                </Badge>
              </div>
              <div className="observation-list">
                {finance.observations?.map((o, i) => (
                  <div key={i}>
                    <span>{i + 1}</span>
                    <p>{o}</p>
                  </div>
                ))}
              </div>
              <div className="transfer-note">
                <strong>
                  {money(finance.summary.internalTransfers, true)}
                </strong>
                <span>
                  internal credit transfers excluded from consolidated receipts
                </span>
              </div>
            </section>
          </div>
          <section className="panel top-gap">
            <div className="panel-heading">
              <h3>Monthly reconciliation</h3>
              <span>Original account movements remain in the evidence</span>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Gross credits</th>
                    <th>Own-account credits</th>
                    <th>External credits</th>
                    <th>External debits</th>
                    <th>GST sales</th>
                    <th>Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {finance.trend.map((m) => (
                    <tr key={m.month}>
                      <td>
                        <strong>{m.month}</strong>
                      </td>
                      <td>{money(m.credits)}</td>
                      <td>{money(m.internalCredits)}</td>
                      <td className="positive">{money(m.externalCredits)}</td>
                      <td>{money(m.externalDebits)}</td>
                      <td>{money(m.gstSales)}</td>
                      <td>{money(m.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="panel">
          <Empty
            title="Build a financial picture"
            description="Upload source documents, enter monthly inputs and have an analyst verify them. Synthetic cases can also run a labelled sample analysis."
          >
            {can(user, "analyse") && (
              <Button onClick={() => open("analysis")}>
                Choose analysis source
              </Button>
            )}
          </Empty>
        </section>
      )}
      <section className="panel top-gap">
        <div className="panel-heading">
          <div>
            <h3>Financial inputs & verification</h3>
            <p>Each real input links to a document in this case.</p>
          </div>
          <Badge>{pending.length} manual inputs</Badge>
        </div>
        {pending.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Input / period</th>
                  <th>Value</th>
                  <th>Source document</th>
                  <th>Status</th>
                  <th>Review</th>
                </tr>
              </thead>
              <tbody>
                {pending.map(([key, f]) => (
                  <tr key={key}>
                    <td>
                      {f.type}
                      <small className="block">
                        {f.period || "Application financial input"}
                      </small>
                    </td>
                    <td>
                      {f.type === "bankMonth"
                        ? `${money(f.credits)} credits`
                        : f.type === "gstMonths"
                          ? `${f.value} months`
                          : money(f.value)}
                    </td>
                    <td>
                      {c.documents.find((d) => d.id === f.documentId)?.name}
                      <small className="block">{f.note}</small>
                    </td>
                    <td>
                      <Status value={f.status} />
                    </td>
                    <td>
                      {can(user, "verify") &&
                      ["proposed", "needs_reverification"].includes(
                        f.status,
                      ) ? (
                        <div className="button-row">
                          <button
                            className="text-button"
                            onClick={() =>
                              action.run(async () => {
                                await post(
                                  `/applications/${c.id}/facts/${f.id}/review`,
                                  { decision: "verified" },
                                );
                                await reload();
                              })
                            }
                          >
                            Verify
                          </button>
                          <button
                            className="text-button danger"
                            onClick={() =>
                              action.run(async () => {
                                await post(
                                  `/applications/${c.id}/facts/${f.id}/review`,
                                  { decision: "rejected" },
                                );
                                await reload();
                              })
                            }
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="muted">
                          {f.status === "proposed"
                            ? "Analyst review needed"
                            : "Reviewed"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="padded">
            <p className="help">
              No manual inputs yet. Sample figures are identified separately and
              are never treated as extracted document data.
            </p>
          </div>
        )}
      </section>
    </>
  );
}
function CashChart({ rows }) {
  const max = Math.max(
    ...rows.flatMap((r) => [r.externalCredits, r.externalDebits]),
    1,
  );
  const top = Math.ceil(max / 500000) * 500000;
  const width = 680,
    height = 250,
    left = 50,
    bottom = 32,
    chartH = 190;
  return (
    <div className="chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Monthly external credits and debits, with exact figures in the reconciliation table"
      >
        <title>Monthly cash movement</title>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line
              x1={left}
              x2={width - 10}
              y1={15 + chartH * (1 - f)}
              y2={15 + chartH * (1 - f)}
              stroke="#e9eeec"
            />
            <text
              x={left - 10}
              y={19 + chartH * (1 - f)}
              textAnchor="end"
              fill="#7b8783"
              fontSize="11"
            >
              {((top * f) / 100000).toFixed(0)}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          const stride = (width - left - 20) / rows.length,
            x = left + i * stride + stride / 2;
          return (
            <g key={r.month}>
              <rect
                x={x - 24}
                y={15 + chartH * (1 - r.externalCredits / top)}
                width={22}
                height={(chartH * r.externalCredits) / top}
                rx={4}
                fill="#1d745a"
              />
              <rect
                x={x + 3}
                y={15 + chartH * (1 - r.externalDebits / top)}
                width={22}
                height={(chartH * r.externalDebits) / top}
                rx={4}
                fill="#b5d8c9"
              />
              <text
                x={x}
                y={height - 15}
                textAnchor="middle"
                fill="#718078"
                fontSize="12"
              >
                {r.month}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
export function FactForm({ c, onClose, onSaved }) {
  const [d, set] = useState({
    type: "bankMonth",
    documentId: c.documents[0]?.id || "",
    accountId: c.bankAccounts[0]?.id || "",
    period: "2026-11",
    value: 0,
    credits: 0,
    debits: 0,
    balance: 0,
    internalCredits: 0,
    internalDebits: 0,
    note: "",
  });
  const action = useAction();
  return (
    <Modal
      title="Add a financial input"
      subtitle="The input stays proposed until a credit analyst verifies it against an accepted document."
      onClose={onClose}
      wide
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            await post(`/applications/${c.id}/facts`, d);
            await onSaved();
            onClose();
          });
        }}
      >
        <div className="modal-body">
          <div className="form-grid">
            <Field label="Input type">
              <Select
                value={d.type}
                onChange={(e) => set({ ...d, type: e.target.value })}
              >
                {Object.entries({
                  bankMonth: "Monthly banking",
                  annualTurnover: "Annual turnover",
                  pat: "Profit after tax",
                  gstMonths: "GST return history (months)",
                  existingEmi: "Existing monthly EMI",
                  gstMonthlySales: "Monthly GST sales",
                }).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Source document">
              <Select
                value={d.documentId}
                required
                onChange={(e) => set({ ...d, documentId: e.target.value })}
              >
                <option value="">Choose uploaded evidence</option>
                {c.documents.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.status}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label={
                d.type === "annualTurnover" || d.type === "pat"
                  ? "Financial year ending (month)"
                  : "Period (month)"
              }
              type="month"
              required
              value={d.period}
              onChange={(e) => set({ ...d, period: e.target.value })}
            />
            {d.type === "bankMonth" ? (
              <>
                <Field label="Business account">
                  <Select
                    required
                    value={d.accountId}
                    onChange={(e) => set({ ...d, accountId: e.target.value })}
                  >
                    <option value="">Choose account</option>
                    {c.bankAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.bank} · {a.last4}
                      </option>
                    ))}
                  </Select>
                </Field>
                {[
                  ["credits", "Total credits (₹)"],
                  ["debits", "Total debits (₹)"],
                  ["balance", "Average monthly balance (₹)"],
                  ["internalCredits", "Confirmed own-account credits (₹)"],
                  ["internalDebits", "Confirmed own-account debits (₹)"],
                ].map(([k, l]) => (
                  <Field
                    key={k}
                    label={l}
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={d[k]}
                    onChange={(e) => set({ ...d, [k]: +e.target.value })}
                  />
                ))}
              </>
            ) : (
              <Field
                label={
                  d.type === "gstMonths" ? "Number of months" : "Value (₹)"
                }
                type="number"
                min="0"
                required
                value={d.value}
                onChange={(e) => set({ ...d, value: +e.target.value })}
              />
            )}
          </div>
          <Field label="Evidence notes">
            <textarea
              value={d.note}
              onChange={(e) => set({ ...d, note: e.target.value })}
              placeholder="Page, period, calculation method and any coverage limitations"
            />
          </Field>
          <ErrorBox error={action.error} />
        </div>
        <div className="modal-footer">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button busy={action.busy} disabled={!d.documentId}>
            Save for verification
          </Button>
        </div>
      </form>
    </Modal>
  );
}
