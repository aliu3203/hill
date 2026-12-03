import { generateClient } from "aws-amplify/data";
import type { Schema } from "../../amplify/data/resource";

// Typed against the backend schema, so API calls are checked at build time.
export const client = generateClient<Schema>();

export type HillEvent = Schema["Event"]["type"];
export type Profile = Schema["UserProfile"]["type"];
export type Rsvp = Schema["Rsvp"]["type"];
export type FlyerDraft = Schema["FlyerDraft"]["type"];
export type EventKind = "EVENT" | "HANGOUT";

// Amplify stores the owner as "<sub>::<username>" (or just the sub on older records).
export function isOwner(owner: string | null | undefined, userId: string): boolean {
  if (!owner) return false;
  return owner === userId || owner.split("::")[0] === userId;
}

export function firstError(errors?: { message: string }[] | null): string | null {
  return errors?.length ? errors.map((e) => e.message).join("; ") : null;
}
