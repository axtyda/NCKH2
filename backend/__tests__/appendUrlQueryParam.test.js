const { appendUrlQueryParam } = require("../lib/appendUrlQueryParam");

describe("appendUrlQueryParam", () => {
  test("appends param to URL without query", () => {
    expect(appendUrlQueryParam("https://a.com/sepay/result", "sepay_rt", "abc")).toBe(
      "https://a.com/sepay/result?sepay_rt=abc"
    );
  });

  test("merges with existing query", () => {
    const out = appendUrlQueryParam("https://a.com/r?x=1", "sepay_rt", "deadbeef");
    expect(out).toContain("sepay_rt=deadbeef");
    expect(out).toContain("x=1");
  });
});
