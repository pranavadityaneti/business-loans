import React, { useState } from "react";
import {
  Search,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Info,
  Check,
  Send,
} from "lucide-react";
import { api, post, products, can, date } from "./lib";
import {
  Button,
  Badge,
  Field,
  Select,
  ErrorBox,
  Empty,
  useAction,
  Stat,
  Status,
} from "./ui";
export function LenderFit({ c, user, reload, toReview }) {
  const [product, setProduct] = useState("All products"),
    [query, setQuery] = useState(""),
    [expanded, setExpanded] = useState(null),
    [status, setStatus] = useState("All outcomes");
  const action = useAction();
  const evaluation = c.artifacts.find((a) => a.kind === "evaluation");
  const results = evaluation?.results || [];
  const stale = evaluation?.inputVersion !== c.version;
  const rows = results.filter(
    (r) =>
      (product === "All products" || r.product === product) &&
      (status === "All outcomes" || r.status === status) &&
      r.lender.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>Lender product assessment</h2>
          <p>Compare each product independently, with source-backed reasons.</p>
        </div>
        <div className="button-row">
          {evaluation && can(user, "recommend") && (
            <Button variant="secondary" onClick={toReview}>
              Prepare recommendation
            </Button>
          )}
          {can(user, "evaluate") && (
            <Button
              busy={action.busy}
              onClick={() =>
                action.run(async () => {
                  await post(`/applications/${c.id}/evaluations`, {});
                  await reload();
                })
              }
            >
              <RefreshCw size={16} />
              {evaluation ? "Re-evaluate products" : "Evaluate products"}
            </Button>
          )}
        </div>
      </div>
      <ErrorBox error={action.error} />
      <div className="message warning">
        <Info size={18} />
        <span>
          These are supplied draft policies. Ambiguous rules remain{" "}
          <strong>manual review</strong>; no result represents lender approval.
          {evaluation && stale
            ? " This evaluation is stale because the application changed."
            : ""}
        </span>
      </div>
      {evaluation ? (
        <>
          <div className="stats-grid three">
            <Stat
              label="Product entries evaluated"
              value={results.length}
              detail="Across selected products"
            />
            <Stat
              label="Require manual review"
              value={results.filter((r) => r.status === "Manual review").length}
              detail="Policy gaps and discretionary checks"
            />
            <Stat
              label="Draft mismatch / scope"
              value={results.filter((r) => r.status !== "Manual review").length}
              detail="Visible reasons · not an applicant rejection"
            />
          </div>
          <section className="panel">
            <div className="table-toolbar">
              <label className="search">
                <Search size={18} />
                <input
                  placeholder="Find a lender…"
                  aria-label="Search lender assessment"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <div className="filters">
                <Select
                  aria-label="Assessment product"
                  value={product}
                  onChange={(e) => setProduct(e.target.value)}
                >
                  {["All products", ...c.products].map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </Select>
                <Select
                  aria-label="Assessment outcome"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  {[
                    "All outcomes",
                    "Manual review",
                    "Draft criteria mismatch",
                    "Outside amount scope",
                  ].map((p) => (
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
                    <th>Known draft checks</th>
                    <th>Outcome</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <React.Fragment key={r.policyId}>
                      <tr>
                        <td>
                          <strong>{r.lender}</strong>
                        </td>
                        <td>{r.product}</td>
                        <td>
                          {r.matched} matched ·{" "}
                          {
                            r.checks.filter(
                              (c) => c.outcome === "MANUAL_REVIEW",
                            ).length
                          }{" "}
                          review items
                        </td>
                        <td>
                          <Status value={r.status} />
                        </td>
                        <td>
                          <button
                            className="icon-button"
                            aria-label={`Inspect ${r.lender} ${r.product}`}
                            onClick={() =>
                              setExpanded(
                                expanded === r.policyId ? null : r.policyId,
                              )
                            }
                          >
                            {expanded === r.policyId ? (
                              <ChevronDown size={18} />
                            ) : (
                              <ChevronRight size={18} />
                            )}
                          </button>
                        </td>
                      </tr>
                      {expanded === r.policyId && (
                        <tr className="expanded-row">
                          <td colSpan="5">
                            <div className="rule-list">
                              {r.checks.map((check, i) => (
                                <div className="rule-row" key={i}>
                                  <Status value={check.outcome} />
                                  <div>
                                    <strong>{check.label}</strong>
                                    <p>{check.detail}</p>
                                    <small>Source: {check.source}</small>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <Empty
                title="No matching products"
                description="Adjust your search or product filters."
              />
            )}
            <div className="table-footer">
              {rows.length} product entries
              <span>Policy version: {evaluation.policyVersion}</span>
            </div>
          </section>
        </>
      ) : (
        <section className="panel">
          <Empty
            title="Compare the lender products"
            description="Run a draft assessment to see amount and vintage comparisons, missing definitions and manual-review requirements."
          />
        </section>
      )}
    </>
  );
}
export function Review({ c, user, reload, toLenders }) {
  const action = useAction();
  const [selected, setSelected] = useState([]),
    [rationale, setRationale] = useState(""),
    [ack, setAck] = useState(false),
    [query, setQuery] = useState(""),
    [decision, setDecision] = useState("Approved for lender review"),
    [note, setNote] = useState("");
  const evaluation = c.artifacts.find((a) => a.kind === "evaluation");
  const recommendation = c.artifacts.find((a) => a.kind === "recommendation");
  const review = c.artifacts.find(
    (a) => a.kind === "review" && a.recommendationId === recommendation?.id,
  );
  const candidates =
    evaluation?.results.filter(
      (r) =>
        r.status === "Manual review" &&
        `${r.lender} ${r.product}`.toLowerCase().includes(query.toLowerCase()),
    ) || [];
  const stale = evaluation?.inputVersion !== c.version;
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>Recommendation & approval</h2>
          <p>
            Record a reasoned shortlist, then have a separate approver review
            it.
          </p>
        </div>
        <Badge tone="amber">Internal recommendation</Badge>
      </div>
      <ErrorBox error={action.error} />
      {recommendation && (
        <section className="panel padded recommendation">
          <div className="section-heading">
            <div>
              <h3>Latest recommendation</h3>
              <p>
                {recommendation.createdByName} ·{" "}
                {date(recommendation.createdAt)}
              </p>
            </div>
            <Status
              value={
                recommendation.inputVersion !== c.version
                  ? "Stale · re-evaluation required"
                  : review?.decision || recommendation.status
              }
            />
          </div>
          <div className="shortlist">
            {recommendation.products.map((p) => (
              <div key={p.policyId}>
                <span className="lender-logo">{p.lender[0]}</span>
                <div>
                  <strong>{p.lender}</strong>
                  <small>{p.product}</small>
                </div>
                <Badge tone="amber">Further lender review</Badge>
              </div>
            ))}
          </div>
          <h4>Analyst rationale</h4>
          <p className="preserve-lines">{recommendation.rationale}</p>
          {review && (
            <div className="review-note">
              <ClipboardCheck size={20} />
              <div>
                <strong>{review.decision}</strong>
                <p>{review.note}</p>
                <small>
                  {review.createdByName} · {date(review.createdAt)}
                </small>
              </div>
            </div>
          )}
          <p className="help">{recommendation.disclaimer}</p>
        </section>
      )}
      {can(user, "approve") && recommendation && !review && (
        <form
          className="panel padded top-gap"
          onSubmit={(e) => {
            e.preventDefault();
            action.run(async () => {
              await post(`/recommendations/${recommendation.id}/review`, {
                decision,
                note,
              });
              await reload();
            });
          }}
        >
          <h3>Approver review</h3>
          <div className="form-grid">
            <Field label="Decision">
              <Select
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
              >
                <option>Approved for lender review</option>
                <option>Returned for more information</option>
              </Select>
            </Field>
            <Field label="Review note">
              <textarea
                required
                minLength={10}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Explain the decision and any unresolved conditions."
              />
            </Field>
          </div>
          <Button
            busy={action.busy}
            disabled={recommendation.inputVersion !== c.version}
          >
            Record review
          </Button>
        </form>
      )}
      {can(user, "recommend") ? (
        evaluation && !stale ? (
          <form
            className="panel padded top-gap"
            onSubmit={(e) => {
              e.preventDefault();
              action.run(async () => {
                await post(`/applications/${c.id}/recommendations`, {
                  evaluationId: evaluation.id,
                  policyIds: selected,
                  rationale,
                  acknowledgedManualReview: ack,
                });
                setSelected([]);
                setRationale("");
                setAck(false);
                await reload();
              });
            }}
          >
            <h3>Prepare {recommendation ? "a revised" : "a"} shortlist</h3>
            <p className="help">
              Choose lender–product candidates for further review. Known
              amount-scope exclusions and draft mismatches are excluded from
              this picker.
            </p>
            <label className="search bordered">
              <Search size={18} />
              <input
                placeholder="Search lender or product"
                aria-label="Search recommendation candidates"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <div className="candidate-picker">
              {candidates.map((p) => (
                <label key={p.policyId} className="check-row">
                  <input
                    type="checkbox"
                    checked={selected.includes(p.policyId)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, p.policyId]
                          : selected.filter((x) => x !== p.policyId),
                      )
                    }
                  />
                  <span>
                    <strong>{p.lender}</strong>
                    <small>{p.product}</small>
                  </span>
                  <Badge tone="amber">Manual review</Badge>
                </label>
              ))}
            </div>
            <Field label="Recommendation rationale">
              <textarea
                rows="4"
                minLength={20}
                maxLength={4000}
                required
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Explain financial evidence, party findings, product fit, unresolved rules and conditions for lender follow-up."
              />
            </Field>
            <label className="check-row">
              <input
                type="checkbox"
                required
                checked={ack}
                onChange={(e) => setAck(e.target.checked)}
              />
              <span>
                I have reviewed the open policy issues. This shortlist is for
                further lender review and is not a credit sanction.
              </span>
            </label>
            <div className="form-submit">
              <span>{selected.length} products selected</span>
              <Button busy={action.busy} disabled={!selected.length || !ack}>
                <Send size={16} />
                Submit to approver
              </Button>
            </div>
          </form>
        ) : (
          <section className="panel top-gap">
            <Empty
              title={
                evaluation
                  ? "Refresh the assessment first"
                  : "Start with a lender assessment"
              }
              description="A recommendation must reference the current application and an explicit policy version."
            >
              <Button onClick={toLenders}>Open lender fit</Button>
            </Empty>
          </section>
        )
      ) : !recommendation ? (
        <section className="panel">
          <Empty
            title="Awaiting an analyst recommendation"
            description="A credit analyst can prepare a shortlist after reviewing lender-product findings."
          />
        </section>
      ) : null}
    </>
  );
}
