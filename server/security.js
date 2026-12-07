import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
export const id = (prefix) =>
  `${prefix}_${Date.now().toString(36)}${randomBytes(7).toString("hex")}`;
export const now = () => new Date().toISOString();
export const hash = (value) => createHash("sha256").update(value).digest("hex");
export function passwordHash(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
export function verifyPassword(password, stored) {
  const [salt, digest] = stored.split(":");
  const expected = Buffer.from(digest, "hex");
  return timingSafeEqual(scryptSync(password, salt, expected.length), expected);
}
export function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
export function cookie(req, name) {
  return req.headers.cookie
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}
export const permissions = {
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
  administrator: ["create", "upload", "invite", "propose", "admin"],
  view_only: [],
};
export const can = (user, permission) =>
  user.roles.some((role) => permissions[role]?.includes(permission));
export function requirePermission(permission) {
  return (req, res, next) => {
    if (!can(req.user, permission))
      return res
        .status(403)
        .json({ error: "Your role does not allow this action." });
    next();
  };
}

export function rateLimit({ limit, windowMs }) {
  const entries = new Map();
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const time = Date.now();
    let item = entries.get(key);
    if (!item || item.expires < time)
      item = { count: 0, expires: time + windowMs };
    item.count++;
    entries.set(key, item);
    if (entries.size > 5000)
      for (const [k, v] of entries) if (v.expires < time) entries.delete(k);
    if (item.count > limit)
      return res
        .status(429)
        .json({ error: "Too many attempts. Please try again later." });
    next();
  };
}
