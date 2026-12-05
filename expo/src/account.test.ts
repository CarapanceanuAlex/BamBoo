import { isValidEmail, loginMethod } from "./account";

describe("isValidEmail", () => {
  it("accepts normal addresses", () => {
    expect(isValidEmail("bao@bamboo.app")).toBe(true);
    expect(isValidEmail("a.b+c@mail.example.co")).toBe(true);
  });
  it("rejects broken ones", () => {
    for (const bad of [
      "",
      "bao",
      "bao@",
      "@bamboo.app",
      "bao@bamboo",
      "a b@c.de",
      "a@b..de",
    ]) {
      expect(isValidEmail(bad)).toBe(false);
    }
    expect(isValidEmail(`${"a".repeat(250)}@b.de`)).toBe(false);
  });
});

describe("loginMethod", () => {
  it("knows the password login", () => {
    expect(loginMethod("auth0|65f")).toEqual({ kind: "password" });
  });
  it("names social providers", () => {
    expect(loginMethod("google-oauth2|1")).toEqual({
      kind: "social",
      provider: "Google",
    });
    expect(loginMethod("weird|1")).toEqual({
      kind: "social",
      provider: "Weird",
    });
  });
});
