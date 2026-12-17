import "server-only";
import { and, eq, sql } from "drizzle-orm";
import * as oidc from "openid-client";
import { db } from "@/lib/db";
import { ssoConnections, type SsoConnection } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { assertPublicHost } from "@/lib/net-guard";
import { open, seal } from "@/lib/secret-box";
import { emailDomain } from "@/lib/sso-policy";

// OpenID Connect plumbing: provider discovery, the sealed sign-in state, connection lookups.

export const CALLBACK_PATH = "/api/auth/oidc/callback";
export const STATE_COOKIE = "jalon_oidc";
export const STATE_TTL_SECONDS = 10 * 60;

export function callbackUrl() {
  return `${env.JALON_PUBLIC_URL.replace(/\/+$/, "")}${CALLBACK_PATH}`;
}

function secretKey(): string {
  if (!env.JALON_SECRET_KEY) throw new Error("JALON_SECRET_KEY is not set");
  return env.JALON_SECRET_KEY;
}

export function sealSecret(value: string) {
  return seal(value, secretKey());
}

export function openSecret(value: string) {
  return open(value, secretKey());
}

/** Provider issuers are stored without trailing slash, as Keycloak, Google and Entra ID publish them. */
export function normalizeIssuer(issuer: string) {
  return issuer.trim().replace(/\/+$/, "");
}

// Every request to a provider (discovery, token, keys) goes through the SSRF guard in the SaaS edition.
const guardedFetch: oidc.CustomFetch = async (url, options) => {
  if (env.blockPrivateTargets) await assertPublicHost(new URL(url).hostname);
  return fetch(url, options as RequestInit);
};

const configs = new Map<string, { at: number; config: oidc.Configuration }>();
const CONFIG_TTL_MS = 10 * 60_000;

/** Discovers the provider (cached for ten minutes per connection version). */
export async function providerConfig(
  connection: Pick<SsoConnection, "id" | "issuer" | "clientId" | "clientSecretEnc" | "updatedAt">,
) {
  const cacheKey = `${connection.id}:${connection.updatedAt.getTime()}`;
  const cached = configs.get(cacheKey);
  if (cached && Date.now() - cached.at < CONFIG_TTL_MS) return cached.config;
  const secret = openSecret(connection.clientSecretEnc);
  if (secret === null) throw new Error("The client secret cannot be decrypted: was JALON_SECRET_KEY changed?");
  const config = await discover(connection.issuer, connection.clientId, secret);
  configs.set(cacheKey, { at: Date.now(), config });
  return config;
}

export function discover(issuer: string, clientId: string, clientSecret: string) {
  return oidc.discovery(new URL(normalizeIssuer(issuer)), clientId, clientSecret, undefined, {
    [oidc.customFetch]: guardedFetch,
    execute: env.JALON_OIDC_ALLOW_HTTP ? [oidc.allowInsecureRequests] : [],
    timeout: 10,
  });
}

export type SignInState = {
  connectionId: string;
  state: string;
  nonce: string;
  verifier: string;
  next: string;
  expiresAt: number;
};

export function sealState(value: SignInState) {
  return seal(JSON.stringify(value), secretKey());
}

export function openState(value: string | undefined): SignInState | null {
  if (!value || !env.JALON_SECRET_KEY) return null;
  const json = open(value, env.JALON_SECRET_KEY);
  if (!json) return null;
  try {
    const state = JSON.parse(json) as SignInState;
    return state.expiresAt > Date.now() ? state : null;
  } catch {
    return null;
  }
}

export async function getConnection(connectionId: string) {
  const [row] = await db.select().from(ssoConnections).where(eq(ssoConnections.id, connectionId)).limit(1);
  return row ?? null;
}

export async function getConnectionForOrganization(organizationId: string) {
  const [row] = await db.select().from(ssoConnections).where(eq(ssoConnections.organizationId, organizationId)).limit(1);
  return row ?? null;
}

/** Enabled connections whose allowed domains include the e-mail's domain. */
export async function findConnectionsForEmail(email: string) {
  const domain = emailDomain(email);
  if (!domain) return [];
  return db
    .select({ id: ssoConnections.id })
    .from(ssoConnections)
    .where(and(eq(ssoConnections.enabled, true), sql`${ssoConnections.allowedDomains} @> ${JSON.stringify([domain])}::jsonb`));
}
