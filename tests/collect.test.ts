import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, cp, rm, mkdir, symlink, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { collectFiles, initProject } from "../src/index.js";

test("skips matching symlinks without reading outside-root content", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "rundossier-collect-link-"));
  const outside = await mkdtemp(path.join(tmpdir(), "rundossier-outside-"));
  try {
    await mkdir(path.join(root, "docs"));
    await writeFile(path.join(root, "docs", "inside.md"), "safe");
    await writeFile(path.join(outside, "secret.md"), "outside secret");
    await symlink(path.join(outside, "secret.md"), path.join(root, "docs", "linked.md"));
    await initProject(root);
    const files = await collectFiles(root);
    assert.ok(files.some((file) => file.path === "docs/inside.md"));
    assert.ok(!files.some((file) => file.path === "docs/linked.md"));
    assert.ok(!files.some((file) => file.sha256 === "outside secret"));
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test("collects fixture files and artifacts", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "rundossier-collect-"));
  try {
    await cp(path.resolve("fixtures/sample-project"), root, { recursive: true });
    await initProject(root);
    const files = await collectFiles(root);
    assert.ok(files.some((file) => file.path === "package.json"));
    assert.ok(files.some((file) => file.kind === "artifact" && file.path === "test-results/result.txt"));
    assert.ok(files.every((file) => file.sha256.length === 64));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("does not collect file or directory symlinks outside the project root", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "rundossier-collect-links-"));
  const outside = await mkdtemp(path.join(tmpdir(), "rundossier-outside-"));
  try {
    await initProject(root);
    await mkdir(path.join(root, "files"));
    await writeFile(path.join(outside, "secret.txt"), "outside evidence");
    await mkdir(path.join(outside, "nested"));
    await writeFile(path.join(outside, "nested", "secret.md"), "outside doc");
    await symlink(path.join(outside, "secret.txt"), path.join(root, "files", "secret.txt"));
    await symlink(outside, path.join(root, "external-dir"), "dir");
    const configPath = path.join(root, ".rundossier", "config.json");
    const config = JSON.parse(await readFile(configPath, "utf8"));
    config.collect = { files: ["files/*", "external-dir/**/*.md"], artifacts: [] };
    await writeFile(configPath, `${JSON.stringify(config)}\n`);

    const files = await collectFiles(root);
    assert.deepEqual(files, []);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});
