import { describe, expect, it } from "vitest";
import { compile, match } from "./router";

const noop = async () => null;
const routes = compile([
  ["GET", "/courses/:id", noop],
  ["POST", "/courses/:id/checkout", noop],
  ["GET", "/me", noop],
]);

describe("router", () => {
  it("extracts params", () => {
    const m = match(routes, "POST", "/courses/abc/checkout");
    expect(m.route).not.toBeNull();
    expect("params" in m && m.params).toEqual({ id: "abc" });
  });
  it("does not let a param swallow slashes", () => {
    expect(match(routes, "GET", "/courses/a/b").route).toBeNull();
  });
  it("reports method mismatches", () => {
    expect(match(routes, "DELETE", "/me")).toEqual({ route: null, pathMatched: true });
  });
});
