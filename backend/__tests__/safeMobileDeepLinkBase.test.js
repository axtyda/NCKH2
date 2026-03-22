const {
  isAllowedMobileDeepLinkBase,
  normalizeMobileDeepLinkBase,
} = require("../lib/safeMobileDeepLinkBase");

describe("isAllowedMobileDeepLinkBase", () => {
  test("accepts exp and exps and mobileapp schemes", () => {
    expect(isAllowedMobileDeepLinkBase("exp://192.168.1.1:8081/--")).toBe(true);
    expect(isAllowedMobileDeepLinkBase("exps://192.168.1.1:8081/--")).toBe(true);
    expect(isAllowedMobileDeepLinkBase("mobileapp://")).toBe(true);
    expect(isAllowedMobileDeepLinkBase("mobileapp://pay")).toBe(true);
  });

  test("accepts Expo createURL single-slash form (exp:/host/...)", () => {
    expect(isAllowedMobileDeepLinkBase("exp:/192.168.1.1:8081/--")).toBe(true);
    expect(isAllowedMobileDeepLinkBase("exps:/192.168.1.1:8081/--")).toBe(true);
    expect(normalizeMobileDeepLinkBase("exp:/10.10.13.243:8081/--")).toBe(
      "exp://10.10.13.243:8081/--"
    );
  });

  test("rejects other schemes and junk", () => {
    expect(isAllowedMobileDeepLinkBase("https://evil.example")).toBe(false);
    expect(isAllowedMobileDeepLinkBase("javascript:alert(1)")).toBe(false);
    expect(isAllowedMobileDeepLinkBase("")).toBe(false);
    expect(isAllowedMobileDeepLinkBase("exp://")).toBe(false);
    expect(isAllowedMobileDeepLinkBase('exp://x "y')).toBe(false);
  });
});
