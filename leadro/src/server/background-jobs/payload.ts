import type { Prisma } from "@prisma/client";

/**
 * Job payloads and outbox event payloads carry ids and small scalars only (Phase 7 global constraints: "jobs carry ids,
 * not payload copies of sensitive data"). The database caps the size (4 KB / 8 KB CHECKs); this check also refuses nested
 * objects and secret-looking keys, so a programming mistake fails loudly at the call site instead of storing a document.
 */

/** A payload value: a string, a number, a boolean, null, or a flat array of strings / numbers. */
export type PayloadValue = string | number | boolean | null | ReadonlyArray<string | number>;
export type JobPayload = Readonly<Record<string, PayloadValue>>;

/** Same words the database refuses in stored JSON (`leadro_json_has_secret_key`). */
const SECRET_KEY = /(secret|passw|token|api_?key|private_?key|credential|bearer|signature)/i;
const KEY = /^[A-Za-z][A-Za-z0-9_]{0,62}$/;

/** Returns why `payload` is not an ids-only payload of at most `maxBytes`, or null when it is fine. */
export function findPayloadProblem(payload: unknown, maxBytes: number): string | null {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) return "the payload must be an object";
  for (const [key, value] of Object.entries(payload)) {
    if (!KEY.test(key)) return `payload key "${key}" is not a plain identifier`;
    if (SECRET_KEY.test(key)) return `payload key "${key}" looks like a secret`;
    const scalar = (item: unknown) => typeof item === "string" || (typeof item === "number" && Number.isFinite(item));
    if (Array.isArray(value)) {
      if (!value.every(scalar)) return `payload "${key}" must be a flat list of ids or numbers`;
    } else if (!(value === null || typeof value === "boolean" || scalar(value))) {
      return `payload "${key}" must be an id, a number, a boolean or null`;
    }
  }
  if (Buffer.byteLength(JSON.stringify(payload), "utf8") > maxBytes) return `the payload is larger than ${maxBytes} bytes`;
  return null;
}

/** @throws Error (a programming error of the caller: it rolls back the caller's transaction on purpose) */
export function assertPayload(payload: unknown, maxBytes: number): Prisma.InputJsonObject {
  const problem = findPayloadProblem(payload, maxBytes);
  if (problem) throw new Error(`Invalid background payload: ${problem}.`);
  return payload as Prisma.InputJsonObject;
}

/** A dotted catalog key, the database's `leadro_is_dotted_key`: 2-4 snake_case parts. */
export const DOTTED_KEY = /^[a-z][a-z0-9_]{0,62}(\.[a-z][a-z0-9_]{0,62}){1,3}$/;
/** A stable machine code, the database's `leadro_is_code`. */
export const STABLE_CODE = /^[a-z][a-z0-9_]{0,62}$/;
