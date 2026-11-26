import { createHash } from "node:crypto";

/**
 * Serializes any JSON-compatible value deterministically with recursively sorted object keys.
 */
export function canonicalJson(value) {
  if (value === null || value === undefined) {
    return "null";
  }
  if (typeof value === "boolean" || typeof value === "string") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? JSON.stringify(value) : "null";
  }
  if (typeof value === "object") {
    if (typeof value.toJSON === "function") {
      return canonicalJson(value.toJSON());
    }
    if (Array.isArray(value)) {
      const items = value.map((item) =>
        item === undefined ? "null" : canonicalJson(item),
      );
      return `[${items.join(",")}]`;
    }
    const keys = Object.keys(value).sort();
    const parts = [];
    for (const key of keys) {
      const propVal = value[key];
      if (propVal === undefined) {
        continue;
      }
      parts.push(`${JSON.stringify(key)}:${canonicalJson(propVal)}`);
    }
    return `{${parts.join(",")}}`;
  }

  throw new TypeError(
    `Cannot serialize value of type "${typeof value}" to canonical JSON.`,
  );
}

/**
 * Returns the first 12 lowercase hex characters of SHA-256 over canonicalJson(spec).
 */
export function hashShotBakeSpec(spec) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    throw new TypeError("hashShotBakeSpec requires a non-null object spec.");
  }
  return createHash("sha256")
    .update(canonicalJson(spec), "utf8")
    .digest("hex")
    .slice(0, 12);
}
