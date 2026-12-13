import type { RedactionRule, RunDossierConfig } from "./types.js";

export function compileRule(rule: RedactionRule): RegExp {
  const flags = rule.flags?.includes("g") ? rule.flags : `${rule.flags ?? ""}g`;
  return new RegExp(rule.pattern, flags);
}

export function redactText(input: string, rules: RedactionRule[]): string {
  return rules.reduce((text, rule) => text.replace(compileRule(rule), rule.replacement ?? `[REDACTED:${rule.name}]`), input);
}

export function redactStrings<T>(input: T, rules: RedactionRule[]): T {
  if (typeof input === "string") return redactText(input, rules) as T;
  if (Array.isArray(input)) return input.map((value) => redactStrings(value, rules)) as T;
  if (input && typeof input === "object") {
    const result = Object.create(Object.getPrototypeOf(input)) as Record<PropertyKey, unknown>;
    for (const key of Reflect.ownKeys(input)) {
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      if (!descriptor) continue;
      if ("value" in descriptor) descriptor.value = redactStrings(descriptor.value, rules);
      if (typeof key === "string") {
        const redactedKey = redactText(key, rules);
        const safeKey = redactedKey.length > 0 && !Object.hasOwn(result, redactedKey)
          ? redactedKey
          : key;
        Object.defineProperty(result, safeKey, descriptor);
      } else {
        Object.defineProperty(result, key, descriptor);
      }
    }
    return result as T;
  }
  return input;
}

export function redactEnv(env: Record<string, string>, config: RunDossierConfig): Record<string, string> {
  const allowed = new Set(config.envAllowlist);
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (allowed.has(key)) result[key] = redactText(value, config.redactions);
  }
  return result;
}

export function tailLines(input: string, limit: number): string {
  const lines = input.split(/\r?\n/);
  if (lines.length <= limit) return input;
  return [`[... ${lines.length - limit} earlier lines omitted ...]`, ...lines.slice(-limit)].join("\n");
}
