# Single sign-on (OpenID Connect)

Each workspace can let its members sign in with its own identity provider: Keycloak, Google Workspace, Microsoft
Entra ID, or any OpenID Connect provider. Configuration: **Settings → Single sign-on** (owners and admins).

## Prerequisite on the server

Set `JALON_SECRET_KEY` to a random string of at least 32 characters (`openssl rand -base64 48`) and restart. It
encrypts the providers' client secrets and the short-lived sign-in state. **Keep it**: if it changes, the stored
client secrets can no longer be read and each workspace must enter its secret again. Without it, single sign-on is
not offered.

Every provider gets the same **redirect URI**, shown on the settings page: `https://<your Jalon>/api/auth/oidc/callback`.

## Keycloak

1. In your realm: **Clients → Create client**, type OpenID Connect, client ID `jalon`.
2. **Client authentication: On** (confidential client), **Standard flow** only.
3. **Valid redirect URIs**: the redirect URI above. **Web origins**: your Jalon URL.
4. **Credentials** tab: copy the client secret.
5. In Jalon, issuer URL: `https://<keycloak>/realms/<realm>`.

Users need an e-mail address marked as verified in Keycloak.

## Google Workspace

1. Google Cloud console → **APIs & Services → OAuth consent screen**: user type **Internal** (only your Workspace).
2. **Credentials → Create credentials → OAuth client ID**, type **Web application**.
3. **Authorized redirect URIs**: the redirect URI above. Copy the client ID and secret.
4. In Jalon, issuer URL: `https://accounts.google.com`; allowed domains: your Workspace domain(s).

## Microsoft Entra ID

1. Entra admin center → **App registrations → New registration**, single tenant.
2. **Redirect URI**: platform **Web**, the redirect URI above.
3. **Certificates & secrets → New client secret**: copy its **value**.
4. Optional but recommended: **Token configuration → Add optional claim → ID → email**. Without it, Jalon uses the
   user principal name (`preferred_username`), which works when it is the user's e-mail address.
5. In Jalon, issuer URL: `https://login.microsoftonline.com/<tenant id>/v2.0` (the tenant ID, not `common`).

## How accounts are matched

| Situation                                                        | Result                                                                 |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------- |
| The provider identity (issuer + subject) is known                | Signs in to that account; joins the workspace if its domain is allowed |
| E-mail of an account that is already a member of the workspace   | The identity is linked to it                                           |
| E-mail of an account that is **not** a member of the workspace   | **Refused**: an admin invites it first (prevents account takeover)     |
| New e-mail from an allowed domain                                | Account created in the workspace, with the configured role             |
| E-mail from another domain, or marked unverified by the provider | Refused                                                                |

Accounts are linked by the provider's subject, never by e-mail alone: a workspace's provider cannot take over an
account that belongs to another workspace. If several workspaces allow the same domain, members use the workspace's
**direct sign-in link** (shown in the settings) instead of the e-mail form.

## Requiring SSO and emergency access

- **Require single sign-on**: members can no longer sign in with a password. Only an admin who has just signed in
  through this provider can turn it on, so nobody locks the workspace out by mistake.
- **Emergency password access** (break-glass): **off by default**. When on, the owners and admins selected one by one
  keep their password while SSO is required, to get back in if the provider is down. Members never do.
- Every configuration change, SSO sign-in, refused sign-in and emergency access change is written to the audit log.

## Limits

- One provider per workspace.
- Accounts created through SSO have no password: if SSO is removed, they cannot sign in until it is configured again.
- Domains are declared, not verified by DNS: in the SaaS edition, a workspace can only create accounts for e-mails it
  allows, and cannot touch existing accounts of other workspaces.
