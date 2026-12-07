import React, { useEffect, useState } from "react";
import { ShieldCheck, Smartphone, Check, Upload, FileText } from "lucide-react";
import { api, post } from "./lib";
import { Button, Badge, Field, ErrorBox, useAction, Status } from "./ui";
import { UploadFields } from "./workspace";
export function Portal() {
  const [info, setInfo] = useState(null),
    [step, setStep] = useState(0),
    [otp, setOtp] = useState(""),
    [demoCode, setDemoCode] = useState(""),
    [consentText, setConsentText] = useState(""),
    [accepted, setAccepted] = useState(false),
    [requests, setRequests] = useState(null),
    [requestId, setRequestId] = useState(""),
    [accountId, setAccountId] = useState(""),
    [file, setFile] = useState(null),
    [submitted, setSubmitted] = useState("");
  const action = useAction();
  useEffect(() => {
    const token = location.hash.slice(1);
    if (!token) {
      action.run(async () => {
        const d = await api("/portal/session");
        setInfo(d);
        setConsentText(d.consentText);
        if (d.consented) {
          await load();
          setStep(2);
        } else if (d.verified) setStep(1);
      });
      return;
    }
    action.run(async () => {
      const d = await post("/portal/exchange", { token });
      setInfo(d);
      history.replaceState({}, "", location.pathname);
    });
  }, []);
  async function load() {
    const d = await api("/portal/requests");
    setRequests(d);
    setRequestId((current) => current || d.requests[0]?.id || "");
  }
  return (
    <div
      className="portal"
      style={{ "--accent": info?.workspace.accent || "#17664f" }}
    >
      <header>
        <div className="brand">
          <span className="brand-mark">k</span>
          <span>
            {info?.workspace.name || "Business lending"}
            <small>DOCUMENT COLLECTION</small>
          </span>
        </div>
        <Badge tone="amber">Prototype · simulated OTP</Badge>
      </header>
      <main>
        <div className="portal-intro">
          <span className="portal-icon">
            <ShieldCheck size={29} />
          </span>
          <h1>
            {step < 2
              ? "Your documents. Shared securely."
              : "Complete your document requests"}
          </h1>
          <p>
            {step < 2
              ? "Verify your mobile and provide consent to open your requested document list."
              : `${requests?.businessName || ""} · Upload only the documents requested below.`}
          </p>
        </div>
        <div className="portal-steps">
          {["Verify mobile", "Give consent", "Upload documents"].map((s, i) => (
            <div
              key={s}
              className={step === i ? "active" : step > i ? "done" : ""}
            >
              <span>{step > i ? <Check size={14} /> : i + 1}</span>
              {s}
            </div>
          ))}
        </div>
        <section className="panel portal-panel">
          <ErrorBox error={action.error} />
          {step === 0 ? (
            <>
              <Smartphone size={26} />
              <h2>Verify your mobile number</h2>
              <p>
                Verification is linked to{" "}
                {info?.maskedMobile || "the intended recipient"}.
              </p>
              <div className="message warning">
                This draft displays the verification code below. No SMS is sent.
              </div>
              {!demoCode ? (
                <Button
                  busy={action.busy}
                  disabled={!info}
                  onClick={() =>
                    action.run(async () => {
                      const d = await post("/portal/otp", {});
                      setDemoCode(d.demoCode);
                    })
                  }
                >
                  Generate demo code
                </Button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    action.run(async () => {
                      const d = await post("/portal/otp/verify", { code: otp });
                      setConsentText(d.consentText);
                      setStep(1);
                    });
                  }}
                >
                  <div className="demo-code">
                    Demo verification code <strong>{demoCode}</strong>
                    <small>Valid for 5 minutes</small>
                  </div>
                  <Field
                    label="Six-digit verification code"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                  />
                  <div className="button-row">
                    <Button busy={action.busy}>Verify mobile</Button>
                    <Button
                      type="button"
                      variant="ghost"
                      busy={action.busy}
                      onClick={() =>
                        action.run(async () => {
                          const d = await post("/portal/otp", {});
                          setDemoCode(d.demoCode);
                        })
                      }
                    >
                      New code
                    </Button>
                  </div>
                </form>
              )}
            </>
          ) : step === 1 ? (
            <>
              <h2>Consent to document collection</h2>
              <p className="consent-text">{consentText}</p>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                />
                <span>
                  I have read the above and consent to the collection and review
                  of the requested documents. I am authorized to share any
                  business documents requested.
                </span>
              </label>
              <Button
                disabled={!accepted}
                busy={action.busy}
                onClick={() =>
                  action.run(async () => {
                    await post("/portal/consent", { accepted: true });
                    await load();
                    setStep(2);
                  })
                }
              >
                Agree and view requests
              </Button>
            </>
          ) : (
            <>
              <h2>Your outstanding requests</h2>
              <p>
                Documents are reviewed by the operations and credit team. A
                successful upload does not mean a loan is approved.
              </p>
              <div className="portal-requests">
                {requests?.requests.map((r) => (
                  <div key={r.id}>
                    <FileText size={20} />
                    <div>
                      <strong>{r.label}</strong>
                      <small>{r.period}</small>
                    </div>
                    <Status value={r.status.replaceAll("_", " ")} />
                  </div>
                ))}
              </div>
              {submitted && (
                <div className="message success">
                  <Check size={18} />
                  <span>{submitted} uploaded. The team can now review it.</span>
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  action.run(async () => {
                    const body = new FormData();
                    body.append("file", file);
                    body.append("requestId", requestId);
                    body.append("accountId", accountId);
                    await api("/portal/documents", { method: "POST", body });
                    setSubmitted(file.name);
                    setFile(null);
                    e.target.reset();
                    await load();
                  });
                }}
              >
                <UploadFields
                  {...{
                    requests: requests?.requests || [],
                    accounts: requests?.accounts || [],
                    requestId,
                    setRequestId,
                    accountId,
                    setAccountId,
                    setFile,
                  }}
                />
                {file && <p className="selected-file">Selected: {file.name}</p>}
                <Button busy={action.busy} disabled={!file}>
                  <Upload size={16} />
                  Upload document
                </Button>
              </form>
              <div className="portal-withdraw">
                <button
                  className="text-button danger"
                  onClick={() =>
                    action.run(async () => {
                      await post("/portal/consent/withdraw", {});
                      setAccepted(false);
                      setRequests(null);
                      setStep(1);
                    })
                  }
                >
                  Withdraw document consent
                </button>
                <small>Stops further uploads under this consent.</small>
              </div>
            </>
          )}
        </section>
        <p className="portal-footer">
          <ShieldCheck size={15} />
          Your link only grants access to the intended document requests.
        </p>
      </main>
    </div>
  );
}
