import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((v) => v === "true" || v === "1");

const schema = z.object({
  DATABASE_URL: z.string().default("postgres://jalon:jalon@localhost:5433/jalon"),
  /** `saas` enables open sign-up and the marketing site. `selfhosted` closes sign-up after the setup wizard. */
  JALON_EDITION: z.enum(["saas", "selfhosted"]).default("selfhosted"),
  JALON_PUBLIC_URL: z.string().default("http://localhost:3000"),
  JALON_ALLOW_SIGNUP: z.enum(["true", "false"]).optional(),
  /** Blocks server-side fetches (Vigie health panel) to private networks. Defaults to on for SaaS. */
  JALON_BLOCK_PRIVATE_TARGETS: z.enum(["true", "false"]).optional(),
  JALON_SECURE_COOKIES: bool,
  SMTP_URL: z.string().optional(),
  SMTP_FROM: z.string().default("Jalon <no-reply@jalon.local>"),
  METRICS_TOKEN: z.string().optional(),
  /** Encrypts SSO client secrets and the sign-in state. Single sign-on is unavailable without it. */
  JALON_SECRET_KEY: z.string().min(32, "JALON_SECRET_KEY must be at least 32 characters").optional(),
  /** Development and tests only: accept an identity provider over plain HTTP. */
  JALON_OIDC_ALLOW_HTTP: bool,
});

const parsed = schema.parse(process.env);

export const env = {
  ...parsed,
  isSaas: parsed.JALON_EDITION === "saas",
  allowSignup: parsed.JALON_ALLOW_SIGNUP !== undefined ? parsed.JALON_ALLOW_SIGNUP === "true" : parsed.JALON_EDITION === "saas",
  blockPrivateTargets:
    parsed.JALON_BLOCK_PRIVATE_TARGETS !== undefined
      ? parsed.JALON_BLOCK_PRIVATE_TARGETS === "true"
      : parsed.JALON_EDITION === "saas",
  secureCookies: parsed.JALON_SECURE_COOKIES || parsed.JALON_PUBLIC_URL.startsWith("https://"),
  ssoAvailable: Boolean(parsed.JALON_SECRET_KEY),
};

export const APP_VERSION = process.env.JALON_VERSION ?? "0.0.0-dev";
