import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CONFIG, redactEnv, redactStrings, redactText, tailLines } from "../src/index.js";

test("redacts common token patterns", () => {
  const text = "token=super-secret ghp_abcdefghijklmnopqrstuvwxyz";
  const redacted = redactText(text, DEFAULT_CONFIG.redactions);
  assert.match(redacted, /token=\[REDACTED\]/);
  assert.doesNotMatch(redacted, /ghp_/);
});

test("captures only allowlisted environment variables", () => {
  assert.deepEqual(redactEnv({ CI: "true", SECRET: "nope" }, DEFAULT_CONFIG), { CI: "true" });
});

test("tails long logs", () => {
  assert.equal(tailLines("a\nb\nc", 2), "[... 1 earlier lines omitted ...]\nb\nc");
});


test("redacts credential-like object keys as well as values", () => {
  const input = { "token=super-secret": "safe", nested: { "ghp_abcdefghijklmnopqrstuvwxyz": "value" } };
  const redacted = redactStrings(input, DEFAULT_CONFIG.redactions);
  assert.deepEqual(redacted, { "token=[REDACTED]": "safe", nested: { "[REDACTED:github-token]": "value" } });
});

test("redaction preserves object prototypes and own property descriptors", () => {
  const symbol = Symbol("metadata");
  const prototype = { inherited: true };
  const input = Object.create(prototype) as Record<PropertyKey, unknown>;
  Object.defineProperty(input, "hidden", { value: "token=secret", enumerable: false, writable: false });
  Object.defineProperty(input, symbol, { value: "ghp_abcdefghijklmnopqrstuvwxyz", enumerable: false });

  const result = redactStrings(input, DEFAULT_CONFIG.redactions);
  assert.equal(Object.getPrototypeOf(result), prototype);
  assert.equal(Object.getOwnPropertyDescriptor(result, "hidden")?.enumerable, false);
  assert.equal(Object.getOwnPropertyDescriptor(result, "hidden")?.writable, false);
  assert.equal(result.hidden, "token=[REDACTED]");
  assert.equal(result[symbol], "[REDACTED:github-token]");
  assert.deepEqual(Reflect.ownKeys(result), ["hidden", symbol]);
});

test("redaction preserves null prototypes", () => {
  const input = Object.assign(Object.create(null) as Record<string, unknown>, { token: "token=secret" });
  const result = redactStrings(input, DEFAULT_CONFIG.redactions);
  assert.equal(Object.getPrototypeOf(result), null);
  assert.equal(result.token, "token=[REDACTED]");
});

test("redaction preserves JSON string structure", () => {
  const json = JSON.stringify({ stdout: "token=super-secret\n" });
  assert.doesNotThrow(() => JSON.parse(redactText(json, DEFAULT_CONFIG.redactions)));
});


test("redacted object keys never silently discard values", () => {
  const rules = [{ name: "key", pattern: "secret|hidden", replacement: "" }];
  assert.deepEqual(redactStrings({ secret: "first", hidden: "second", safe: "third" }, rules), {
    secret: "first", hidden: "second", safe: "third",
  });
  assert.deepEqual(redactStrings({ secret: "first", hidden: "second" }, [
    { name: "key", pattern: "secret|hidden", replacement: "same" },
  ]), { same: "first", hidden: "second" });
});
