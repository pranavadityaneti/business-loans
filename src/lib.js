export async function api(path, options = {}) {
  const response = await fetch(`/v1${path}`, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body && !(options.body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
      ...options.headers,
    },
  });
  const data = await response
    .json()
    .catch(() => ({ error: "The server returned an unreadable response." }));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}
export const post = (path, body) =>
  api(path, { method: "POST", body: JSON.stringify(body) });
export const money = (value, compact = false) =>
  value == null
    ? "Not available"
    : compact
      ? `₹${(value / 100000).toLocaleString("en-IN", { maximumFractionDigits: 1 })}L`
      : `₹${Math.round(value).toLocaleString("en-IN")}`;
export const date = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Not supplied";
export const roles = {
  administrator: "Administrator",
  operations: "Operations",
  credit_analyst: "Credit analyst",
  approver: "Approver",
  view_only: "View only",
};
const grants = {
  administrator: ["create", "upload", "invite", "propose", "admin"],
  operations: ["create", "upload", "invite", "propose"],
  credit_analyst: [
    "upload",
    "propose",
    "verify",
    "analyse",
    "evaluate",
    "recommend",
  ],
  approver: ["verify", "analyse", "evaluate", "approve"],
  view_only: [],
};
export const can = (user, permission) =>
  user.roles.some((r) => grants[r]?.includes(permission));
export const products = ["GST Surrogate", "Banking", "Income"];
export const initials = (name) =>
  name
    ?.split(" ")
    .slice(0, 2)
    .map((n) => n[0])
    .join("") || "?";
