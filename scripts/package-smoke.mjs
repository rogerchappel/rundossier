import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
const binTargets = (bin) =>
  Object.values(typeof bin === "string" ? { [packageJson.name]: bin } : bin ?? {}).map(
    (target) => target.replace(/^\.\//, ""),
  );
const assertBinTargetsExist = (bin, exists) => {
  for (const target of binTargets(bin)) {
    assert.ok(exists(target), `declared package bin target is missing from built artifact: ${target}`);
  }
};
const cliPath = packageJson.bin.rundossier.replace(/^\.\//, "");

assertBinTargetsExist(packageJson.bin, (target) => target === cliPath);
assert.throws(
  () => assertBinTargetsExist({ missing: "dist/missing.js" }, () => false),
  /declared package bin target is missing from built artifact: dist\/missing\.js/,
);

const help = execFileSync(process.execPath, [cliPath, "--help"], {
  encoding: "utf8",
});
assert.match(help, /^rundossier \S+/m, `${cliPath} did not print CLI help`);

const packDirectory = mkdtempSync(join(tmpdir(), "rundossier-package-smoke-"));

try {
  const pack = JSON.parse(
    execFileSync("npm", ["pack", "--json", "--pack-destination", packDirectory], {
      encoding: "utf8",
    }),
  );
  const files = pack[0].files.map(({ path }) => path);
  assertBinTargetsExist(packageJson.bin, (target) => files.includes(target));

  for (const required of [
    cliPath,
    "dist/src/index.js",
    "dist/src/index.d.ts",
  ]) {
    assert.ok(files.includes(required), `npm package is missing ${required}`);
  }

  const compiledTests = files.filter((path) => path.startsWith("dist/tests/"));
  assert.deepEqual(
    compiledTests,
    [],
    `npm package contains compiled tests:\n${compiledTests.join("\n")}`,
  );

  const installDirectory = join(packDirectory, "install");
  const tarball = join(packDirectory, pack[0].filename);
  execFileSync("npm", ["install", "--prefix", installDirectory, tarball], {
    encoding: "utf8",
  });
  const installedCli = join(installDirectory, "node_modules", ".bin", "rundossier");
  const installedManifest = JSON.parse(
    readFileSync(join(installDirectory, "node_modules", "rundossier", "package.json")),
  );
  assert.equal(
    installedManifest.bin?.rundossier,
    cliPath,
    "published package manifest does not expose the rundossier CLI",
  );
  const installedHelp = execFileSync(installedCli, ["--help"], {
    encoding: "utf8",
  });
  assert.match(
    installedHelp,
    /^rundossier \S+/m,
    "installed package CLI did not print help",
  );

  console.log(
    `package smoke passed (${files.length} files, installed CLI: ${installedCli})`,
  );
} finally {
  rmSync(packDirectory, { recursive: true, force: true });
}
