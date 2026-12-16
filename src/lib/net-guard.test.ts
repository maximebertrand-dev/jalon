import { describe, expect, it } from "vitest";
import { assertPublicHost, isPrivateAddress } from "./net-guard";

describe("isPrivateAddress", () => {
  it.each([
    "10.0.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.5.4",
    "192.168.1.1",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:10.0.0.1",
  ])("blocks %s", (ip) => expect(isPrivateAddress(ip)).toBe(true));

  it.each(["1.1.1.1", "8.8.8.8", "172.32.0.1", "2606:4700:4700::1111"])("allows %s", (ip) =>
    expect(isPrivateAddress(ip)).toBe(false),
  );
});

describe("assertPublicHost", () => {
  it("rejects literal private IPs without DNS", async () => {
    await expect(assertPublicHost("169.254.169.254")).rejects.toThrow(/private address/);
  });

  it("accepts literal public IPs", async () => {
    await expect(assertPublicHost("1.1.1.1")).resolves.toBeUndefined();
  });
});
