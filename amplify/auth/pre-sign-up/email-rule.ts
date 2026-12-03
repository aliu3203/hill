// The UCLA sign-up rule from docs/product-spec.md#v1-must-ship.
// Ported from prototype/infra/functions/presignup/index.mjs.

export const ALLOWED_EMAIL_DOMAINS = ["ucla.edu", "g.ucla.edu"];

// True only for addresses like name@ucla.edu or name@g.ucla.edu.
// The domain must match exactly, so name@ucla.edu.fake.com is rejected.
export function isAllowedEmail(email: unknown, domains: string[] = ALLOWED_EMAIL_DOMAINS): boolean {
  const value = String(email ?? "").trim().toLowerCase();
  const parts = value.split("@");
  if (parts.length !== 2 || !parts[0]) return false;
  return domains.includes(parts[1]);
}

export function rejectionMessage(domains: string[] = ALLOWED_EMAIL_DOMAINS): string {
  const list = domains.map((d) => `@${d}`).join(" or ");
  return `Hill is for UCLA students. Please sign up with your ${list} email.`;
}
