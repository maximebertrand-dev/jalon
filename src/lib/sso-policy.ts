import type { Role } from "@/lib/db/schema";

// Pure single sign-on rules, kept apart from I/O so that every security decision is unit-tested.

/** "Acme.FR, @acme.fr ; sub.acme.fr" → ["acme.fr", "sub.acme.fr"] */
export function normalizeDomains(input: string): string[] {
  const domains = input
    .split(/[\s,;]+/)
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
  return [...new Set(domains)];
}

export function isValidDomain(domain: string): boolean {
  return /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain);
}

export function emailDomain(email: string): string | null {
  const at = email.lastIndexOf("@");
  return at > 0 ? email.slice(at + 1).toLowerCase() : null;
}

export type IdTokenClaims = {
  sub: string;
  email?: unknown;
  email_verified?: unknown;
  preferred_username?: unknown;
  name?: unknown;
  given_name?: unknown;
  family_name?: unknown;
};

/**
 * The e-mail asserted by the provider. Keycloak and Google send `email` (+ `email_verified`); Entra ID often only sends
 * `preferred_username` (the UPN), which the tenant controls just like the e-mail, so it is accepted when it is an
 * address. An address explicitly marked as unverified is refused.
 */
export function claimedEmail(claims: IdTokenClaims): string | null {
  if (claims.email_verified === false || claims.email_verified === "false") return null;
  const candidate = typeof claims.email === "string" && claims.email ? claims.email : claims.preferred_username;
  if (typeof candidate !== "string") return null;
  const email = candidate.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function displayName(claims: IdTokenClaims, email: string): string {
  if (typeof claims.name === "string" && claims.name.trim()) return claims.name.trim().slice(0, 80);
  const parts = [claims.given_name, claims.family_name].filter((p): p is string => typeof p === "string" && !!p.trim());
  return (parts.join(" ") || email.split("@")[0]).slice(0, 80);
}

/** Codes shown on the sign-in page (never free text from the URL). */
export const SSO_ERRORS = {
  unavailable: "Single sign-on is not available on this instance.",
  "no-connection": "No single sign-on is configured for this e-mail domain. Sign in with your password, or ask your admin.",
  ambiguous: "Several workspaces use this domain. Open the sign-in link your admin gave you.",
  expired: "The sign-in took too long or was opened in another browser. Please try again.",
  failed: "Your identity provider refused or did not complete the sign-in.",
  "no-email": "Your identity provider did not send a verified e-mail address.",
  domain: "Accounts from this e-mail domain are not allowed in this workspace.",
  "account-exists": "An account with this e-mail already exists. Ask a workspace admin to invite it, then sign in again.",
  "password-disabled": "Your organization requires single sign-on. Use “Sign in with SSO”.",
} as const;

export type SsoError = keyof typeof SSO_ERRORS;

export type SignInDecision =
  | { kind: "existing-identity"; userId: string }
  | { kind: "link"; userId: string }
  | { kind: "create" }
  | { kind: "reject"; code: SsoError };

/**
 * What to do with a successful provider sign-in.
 * - A known (issuer, subject) signs in as its account.
 * - Otherwise the e-mail must belong to an allowed domain.
 * - An existing account is linked only if it is already a member of this workspace: a workspace's provider must never
 *   take over an account that belongs to someone else (it could assert any address).
 * - Unknown e-mails create an account in this workspace.
 */
export function decideSignIn(input: {
  email: string | null;
  allowedDomains: string[];
  identityUserId: string | null;
  existingUser: { id: string; isMember: boolean } | null;
}): SignInDecision {
  if (input.identityUserId) return { kind: "existing-identity", userId: input.identityUserId };
  if (!input.email) return { kind: "reject", code: "no-email" };
  const domain = emailDomain(input.email);
  if (!domain || !input.allowedDomains.includes(domain)) return { kind: "reject", code: "domain" };
  if (input.existingUser) {
    return input.existingUser.isMember
      ? { kind: "link", userId: input.existingUser.id }
      : { kind: "reject", code: "account-exists" };
  }
  return { kind: "create" };
}

export type MembershipPolicy = {
  role: Role;
  localLoginAllowed: boolean;
  sso: { enabled: boolean; enforced: boolean; breakGlass: boolean } | null;
};

/**
 * Whether a password sign-in is allowed. Every workspace that enforces SSO must allow it: only through break-glass,
 * which is off by default, and only for owners and admins flagged one by one.
 */
export function passwordLoginAllowed(memberships: MembershipPolicy[]): boolean {
  return memberships.every((m) => {
    if (!m.sso?.enabled || !m.sso.enforced) return true;
    return m.sso.breakGlass && m.localLoginAllowed && (m.role === "owner" || m.role === "admin");
  });
}

/**
 * A person whose identity the provider proved (known issuer + subject) joins this workspace when their e-mail domain
 * is allowed here. Safe because it is the same person, unlike matching an existing account by e-mail alone.
 */
export function joinsWorkspace(email: string | null, allowedDomains: string[]): boolean {
  const domain = email ? emailDomain(email) : null;
  return domain !== null && allowedDomains.includes(domain);
}

/** Only allow redirects to local paths after sign-in. */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard";
}
