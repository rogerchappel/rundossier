import type { CommandEvidence, DossierState } from "./types.js";

export interface JUnitSummary {
  suites: number;
  tests: number;
  failures: number;
  errors: number;
  skipped: number;
  durationSeconds: number;
}

/** Reject malformed tag structure before extracting JUnit attributes. */
function validateXmlStructure(xml: string): void {
  const tokens = xml.match(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<[^>]*>|[^<]+|</g) ?? [];
  const stack: string[] = [];
  let consumed = "";
  for (const token of tokens) {
    consumed += token;
    if (token.startsWith("<!--") || token.startsWith("<?") || !token.startsWith("<")) continue;
    if (token === "<" || token.startsWith("<!")) throw new Error("Invalid JUnit XML: malformed markup");
    const closing = /^<\/([\w.-]+)\s*>$/.exec(token);
    if (closing) {
      if (stack.pop() !== closing[1]) throw new Error("Invalid JUnit XML: mismatched closing tag");
      continue;
    }
    const opening = /^<([\w.-]+)(?:\s+[^<>]*?)?\s*(\/?)>$/.exec(token);
    if (!opening) throw new Error("Invalid JUnit XML: malformed tag");
    if (!opening[2]) stack.push(opening[1]!);
  }
  if (consumed !== xml || stack.length) throw new Error("Invalid JUnit XML: unclosed or malformed tag");
}

/** Parse the aggregate counts from a JUnit XML report without resolving external entities. */
export function parseJUnit(xml: string): JUnitSummary {
  if (typeof xml !== "string" || !xml.trim() || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new Error("Invalid JUnit XML: empty input or declarations are not supported");
  }
  validateXmlStructure(xml);
  const elements = [...xml.matchAll(/<(testsuite|testsuites)\b([^>]*)>/gi)];
  if (!elements.length) throw new Error("Invalid JUnit XML: no testsuite element found");
  const attrs = (source: string): Record<string, string> => {
    const result: Record<string, string> = {};
    for (const match of source.matchAll(/([\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) result[match[1]!] = match[2] ?? match[3] ?? "";
    return result;
  };
  const number = (value: string | undefined, name: string): number => {
    if (value === undefined || !/^\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value))) throw new Error(`Invalid JUnit XML: invalid ${name}`);
    return Number(value);
  };
  const suites = elements.filter((match) => match[1]!.toLowerCase() === "testsuite").map((match) => attrs(match[2]!));
  const root = elements.find((match) => match[1]!.toLowerCase() === "testsuites");
  const aggregate = root ? attrs(root[2]!) : undefined;
  const counts = (key: "tests" | "failures" | "errors" | "skipped", fallback = 0) =>
    aggregate?.[key] !== undefined ? number(aggregate[key], key) : suites.reduce((sum, suite) => sum + number(suite[key] ?? String(fallback), key), 0);
  return {
    suites: aggregate ? number(aggregate.testsuites ?? String(suites.length), "testsuites") : suites.length,
    tests: counts("tests"), failures: counts("failures"), errors: counts("errors"), skipped: counts("skipped"),
    durationSeconds: aggregate?.time !== undefined ? number(aggregate.time, "time") : suites.reduce((sum, suite) => sum + number(suite.time ?? "0", "time"), 0)
  };
}

/** Attach parsed JUnit counts to a dossier as a synthetic, successful test command. */
export function importJUnit(state: DossierState, xml: string, source = "junit.xml"): DossierState {
  const summary = parseJUnit(xml);
  const output = `JUnit ${source}: ${summary.tests} tests, ${summary.failures} failures, ${summary.errors} errors, ${summary.skipped} skipped`;
  const command: CommandEvidence = {
    id: `junit-${Date.now()}`, command: ["junit-import", source], cwd: state.projectRoot,
    startedAt: new Date().toISOString(), endedAt: new Date().toISOString(), durationMs: Math.round(summary.durationSeconds * 1000),
    exitCode: summary.failures + summary.errors === 0 ? 0 : 1, stdout: output, stderr: "", env: {},
    git: { head: null, branch: null, dirty: false, status: [] }
  };
  return { ...state, commands: [...state.commands, command], updatedAt: new Date().toISOString() };
}
