import { describe, expect, it } from "vitest";
import { open, seal } from "./secret-box";
import {
  claimedEmail,
  decideSignIn,
  displayName,
  isValidDomain,
  joinsWorkspace,
  normalizeDomains,
  passwordLoginAllowed,
  safeNext,
  type MembershipPolicy,
} from "./sso-policy";

describe("secret box", () => {
  it("round-trips and refuses another key or a tampered value", () => {
    const sealed = seal("client-secret", "key-1");
    expect(open(sealed, "key-1")).toBe("client-secret");
    expect(open(sealed, "key-2")).toBeNull();
    expect(open(sealed.slice(0, -2) + "AA", "key-1")).toBeNull();
    expect(open("not-sealed", "key-1")).toBeNull();
  });
});

describe("domains", () => {
  it("normalizes and validates", () => {
    expect(normalizeDomains("Acme.FR, @acme.fr ; sub.acme.fr\n")).toEqual(["acme.fr", "sub.acme.fr"]);
    expect(isValidDomain("acme.fr")).toBe(true);
    expect(isValidDomain("localhost")).toBe(false);
    expect(isValidDomain("ac me.fr")).toBe(false);
  });
});

describe("claims", () => {
  it("takes the verified e-mail, or Entra's UPN", () => {
    expect(claimedEmail({ sub: "1", email: "Ada@Acme.fr", email_verified: true })).toBe("ada@acme.fr");
    expect(claimedEmail({ sub: "1", preferred_username: "ada@acme.fr" })).toBe("ada@acme.fr");
    expect(claimedEmail({ sub: "1", email: "ada@acme.fr", email_verified: false })).toBeNull();
    expect(claimedEmail({ sub: "1", preferred_username: "ada" })).toBeNull();
  });

  it("builds a display name", () => {
    expect(displayName({ sub: "1", name: "Ada Lovelace" }, "ada@acme.fr")).toBe("Ada Lovelace");
    expect(displayName({ sub: "1", given_name: "Ada", family_name: "L." }, "ada@acme.fr")).toBe("Ada L.");
    expect(displayName({ sub: "1" }, "ada@acme.fr")).toBe("ada");
  });
});

describe("decideSignIn", () => {
  const base = { email: "ada@acme.fr", allowedDomains: ["acme.fr"], identityUserId: null, existingUser: null };

  it("signs in a known identity, even if the e-mail changed", () => {
    expect(decideSignIn({ ...base, email: "ada@other.com", identityUserId: "u1" })).toEqual({
      kind: "existing-identity",
      userId: "u1",
    });
  });

  it("refuses unverified e-mails and other domains", () => {
    expect(decideSignIn({ ...base, email: null }).kind).toBe("reject");
    expect(decideSignIn({ ...base, email: "eve@evil.com" }).kind).toBe("reject");
  });

  it("links only accounts that already belong to the workspace", () => {
    expect(decideSignIn({ ...base, existingUser: { id: "u2", isMember: true } })).toEqual({ kind: "link", userId: "u2" });
    // Account takeover attempt: the e-mail exists in another workspace.
    expect(decideSignIn({ ...base, existingUser: { id: "u3", isMember: false } }).kind).toBe("reject");
  });

  it("creates new accounts", () => {
    expect(decideSignIn(base)).toEqual({ kind: "create" });
  });
});

describe("passwordLoginAllowed", () => {
  const sso = (over: Partial<NonNullable<MembershipPolicy["sso"]>> = {}) => ({
    enabled: true,
    enforced: true,
    breakGlass: false,
    ...over,
  });

  it("allows passwords where SSO is absent, disabled or optional", () => {
    expect(passwordLoginAllowed([{ role: "member", localLoginAllowed: false, sso: null }])).toBe(true);
    expect(passwordLoginAllowed([{ role: "member", localLoginAllowed: false, sso: sso({ enabled: false }) }])).toBe(true);
    expect(passwordLoginAllowed([{ role: "member", localLoginAllowed: false, sso: sso({ enforced: false }) }])).toBe(true);
  });

  it("blocks passwords when SSO is enforced, break-glass being off by default", () => {
    expect(passwordLoginAllowed([{ role: "owner", localLoginAllowed: true, sso: sso() }])).toBe(false);
  });

  it("break-glass only covers flagged owners and admins", () => {
    const on = sso({ breakGlass: true });
    expect(passwordLoginAllowed([{ role: "admin", localLoginAllowed: true, sso: on }])).toBe(true);
    expect(passwordLoginAllowed([{ role: "admin", localLoginAllowed: false, sso: on }])).toBe(false);
    expect(passwordLoginAllowed([{ role: "member", localLoginAllowed: true, sso: on }])).toBe(false);
  });

  it("one enforcing workspace is enough to block", () => {
    expect(
      passwordLoginAllowed([
        { role: "owner", localLoginAllowed: false, sso: null },
        { role: "member", localLoginAllowed: false, sso: sso() },
      ]),
    ).toBe(false);
  });
});

describe("safeNext", () => {
  it("keeps local paths only", () => {
    expect(safeNext("/projects/WEB")).toBe("/projects/WEB");
    expect(safeNext("//evil.com")).toBe("/dashboard");
    expect(safeNext("/\\evil.com")).toBe("/dashboard");
    expect(safeNext("https://evil.com")).toBe("/dashboard");
    expect(safeNext(null)).toBe("/dashboard");
  });
});

describe("joinsWorkspace", () => {
  it("lets a proven identity join only from an allowed domain", () => {
    expect(joinsWorkspace("alice@acme.fr", ["acme.fr"])).toBe(true);
    expect(joinsWorkspace("alice@other.fr", ["acme.fr"])).toBe(false);
    expect(joinsWorkspace(null, ["acme.fr"])).toBe(false);
  });
});
