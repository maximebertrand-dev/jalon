import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import * as oidc from "openid-client";
import { env } from "@/lib/env";
import { callbackUrl, getConnection, providerConfig, sealState, STATE_COOKIE, STATE_TTL_SECONDS } from "@/lib/sso";
import { safeNext } from "@/lib/sso-policy";
import { isUuid } from "@/lib/utils";

/** GET /api/auth/oidc/start?c=<connection id>&next=/path — sends the browser to the workspace's identity provider. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const connectionId = url.searchParams.get("c") ?? "";
  if (!env.ssoAvailable) redirect("/login?sso_error=unavailable");
  const connection = isUuid(connectionId) ? await getConnection(connectionId) : null;
  if (!connection?.enabled) redirect("/login?sso_error=no-connection");

  let target: URL;
  try {
    const config = await providerConfig(connection);
    const verifier = oidc.randomPKCECodeVerifier();
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    (await cookies()).set(
      STATE_COOKIE,
      sealState({
        connectionId: connection.id,
        state,
        nonce,
        verifier,
        next: safeNext(url.searchParams.get("next")),
        expiresAt: Date.now() + STATE_TTL_SECONDS * 1000,
      }),
      { httpOnly: true, secure: env.secureCookies, sameSite: "lax", path: "/api/auth/oidc", maxAge: STATE_TTL_SECONDS },
    );
    target = oidc.buildAuthorizationUrl(config, {
      redirect_uri: callbackUrl(),
      scope: "openid email profile",
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: "S256",
      state,
      nonce,
    });
  } catch (err) {
    console.error("[sso] cannot reach the identity provider:", err instanceof Error ? err.name : "unknown error");
    redirect("/login?sso_error=failed");
  }
  redirect(target.href);
}
