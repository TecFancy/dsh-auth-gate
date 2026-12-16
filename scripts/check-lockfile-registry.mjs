#!/usr/bin/env node
/**
 * Lockfile registry gate (`pnpm run lock:check`): assert that every package in
 * `pnpm-lock.yaml` came from the public npm registry.
 *
 * The repository pins `registry=https://registry.npmjs.org/` and sets
 * `lockfileIncludeTarballUrl: true`, so pnpm records an explicit tarball URL
 * for every package. Internal-mirror hosts (Nexus) make `pnpm install` fail
 * on GitHub-hosted runners, which cannot reach them. This gate checks the
 * declared sources, not the network path a local install happened to take.
 *
 * Rules:
 *   1. `package-lock.json` must not coexist with `pnpm-lock.yaml`.
 *   2. `.npmrc` must pin the public registry and `pnpm-workspace.yaml` must
 *      keep `lockfileIncludeTarballUrl: true`.
 *   3. Every package resolution has an integrity hash and an https tarball URL
 *      on exactly `registry.npmjs.org`, with no credentials or custom port.
 *   4. Every importer specifier/version is a registry resolution, not a
 *      `file:`, `link:`, `workspace:`, git, or http(s) source.
 *
 * Usage:
 *   node scripts/check-lockfile-registry.mjs              # check this repo
 *   node scripts/check-lockfile-registry.mjs --self-test  # prove broken inputs fail
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC_REGISTRY = "https://registry.npmjs.org/";
const PUBLIC_REGISTRY_NO_SLASH = PUBLIC_REGISTRY.replace(/\/+$/, "");
const PUBLIC_HOST = "registry.npmjs.org";
const DEPENDENCY_GROUPS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
];
const NON_REGISTRY_SPECIFIER =
  /^(?:file:|link:|git(?:\+[a-z0-9]+)?:|https?:|github:|gitlab:|bitbucket:|workspace:)/i;

/** @param {string} npmrc */
export function parseRegistry(npmrc) {
  const line = npmrc
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => entry.startsWith("registry="));
  return line?.slice("registry=".length).trim().replace(/\/+$/, "");
}

/**
 * @typedef {{ integrity?: string; tarball?: string }} Resolution
 * @typedef {{
 *   lockfileVersion: string;
 *   importers: Record<string, Record<string, Record<string, { specifier?: string; version?: string }>>>;
 *   packages: Record<string, { resolution?: Resolution }>;
 * }} FixtureLock
 * @typedef {{ lock: FixtureLock; hasNpmLock: boolean; npmrc: string; workspace: string }} Fixture
 */

/**
 * @param {string} key
 * @param {unknown} resolution
 * @param {string[]} problems
 */
function checkResolution(key, resolution, problems) {
  if (!resolution || typeof resolution !== "object" || Array.isArray(resolution)) {
    problems.push(`${key}: missing resolution`);
    return;
  }
  const record = /** @type {Record<string, unknown>} */ (resolution);
  if (typeof record["integrity"] !== "string" || record["integrity"] === "") {
    problems.push(`${key}: missing resolution.integrity`);
  }
  if (typeof record["tarball"] !== "string" || record["tarball"] === "") {
    problems.push(`${key}: missing resolution.tarball (lockfileIncludeTarballUrl must stay true)`);
    return;
  }
  const tarball = record["tarball"];
  let url;
  try {
    url = new URL(tarball);
  } catch {
    problems.push(`${key}: invalid tarball URL ${tarball}`);
    return;
  }
  if (url.protocol !== "https:") {
    problems.push(`${key}: tarball must use https: ${tarball}`);
  }
  if (url.hostname !== PUBLIC_HOST) {
    problems.push(`${key}: tarball host must be ${PUBLIC_HOST}: ${tarball}`);
  }
  if (url.port !== "" || url.username !== "" || url.password !== "") {
    problems.push(`${key}: tarball URL must not carry a port or credentials: ${tarball}`);
  }
}

/**
 * @param {unknown} importers
 * @param {string[]} problems
 */
function checkImporters(importers, problems) {
  if (!importers || typeof importers !== "object" || Array.isArray(importers)) {
    problems.push("pnpm-lock.yaml has no importers section");
    return;
  }
  for (const [importer, data] of Object.entries(importers)) {
    if (!data || typeof data !== "object" || Array.isArray(data)) continue;
    for (const group of DEPENDENCY_GROUPS) {
      const deps = /** @type {Record<string, unknown>} */ (data)[group];
      if (!deps || typeof deps !== "object" || Array.isArray(deps)) continue;
      for (const [name, info] of Object.entries(deps)) {
        if (!info || typeof info !== "object" || Array.isArray(info)) continue;
        const entry = /** @type {Record<string, unknown>} */ (info);
        for (const field of ["specifier", "version"]) {
          const value = typeof entry[field] === "string" ? entry[field] : "";
          if (NON_REGISTRY_SPECIFIER.test(value)) {
            problems.push(`${importer} ${group}.${name}: non-registry ${field} ${value}`);
          }
        }
      }
    }
  }
}

/**
 * @param {{
 *   lock: unknown;
 *   hasNpmLock?: boolean;
 *   npmrc?: string;
 *   workspace?: string;
 * }} input
 * @returns {string[]}
 */
export function validateLockfile({ lock, hasNpmLock = false, npmrc = "", workspace = "" }) {
  const problems = [];
  if (hasNpmLock) {
    problems.push("package-lock.json still exists; pnpm-lock.yaml must be the only lockfile");
  }
  if (parseRegistry(npmrc) !== PUBLIC_REGISTRY_NO_SLASH) {
    problems.push(`.npmrc must set registry=${PUBLIC_REGISTRY}`);
  }
  let workspaceDoc;
  try {
    workspaceDoc = parseYaml(workspace);
  } catch {
    problems.push("pnpm-workspace.yaml is not valid YAML");
  }
  if (workspaceDoc && typeof workspaceDoc === "object" && !Array.isArray(workspaceDoc)) {
    const ws = /** @type {Record<string, unknown>} */ (workspaceDoc);
    if (ws["lockfileIncludeTarballUrl"] !== true) {
      problems.push("pnpm-workspace.yaml must set lockfileIncludeTarballUrl: true");
    }
  } else if (workspaceDoc !== undefined) {
    problems.push("pnpm-workspace.yaml must be a YAML mapping");
  }
  if (!lock || typeof lock !== "object" || Array.isArray(lock)) {
    problems.push("pnpm-lock.yaml is missing or not a YAML mapping");
    return problems;
  }
  const doc = /** @type {Record<string, unknown>} */ (lock);
  if (typeof doc["lockfileVersion"] !== "string" || doc["lockfileVersion"] === "") {
    problems.push("pnpm-lock.yaml has no lockfileVersion");
  }
  const packages = doc["packages"];
  if (!packages || typeof packages !== "object" || Array.isArray(packages)) {
    problems.push("pnpm-lock.yaml has no packages section");
  } else if (Object.keys(packages).length === 0) {
    problems.push("pnpm-lock.yaml packages section is empty");
  } else {
    for (const [key, entry] of Object.entries(packages)) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        problems.push(`${key}: package entry is not a mapping`);
        continue;
      }
      const packageEntry = /** @type {Record<string, unknown>} */ (entry);
      checkResolution(key, packageEntry["resolution"], problems);
    }
  }
  checkImporters(doc["importers"], problems);
  return problems;
}

/** @returns {Fixture} */
function baseFixture() {
  return {
    lock: {
      lockfileVersion: "9.0",
      importers: {
        ".": { dependencies: { yaml: { specifier: "^2.9.0", version: "2.9.0" } } },
      },
      packages: {
        "yaml@2.9.0": {
          resolution: {
            integrity: "sha512-good",
            tarball: "https://registry.npmjs.org/yaml/-/yaml-2.9.0.tgz",
          },
        },
      },
    },
    hasNpmLock: false,
    npmrc: "registry=https://registry.npmjs.org/\n",
    workspace: "lockfileIncludeTarballUrl: true\n",
  };
}

function selfTest() {
  /** @param {Resolution} resolution */
  const withPackage = (resolution) => {
    const next = baseFixture();
    const entry = next.lock.packages["yaml@2.9.0"];
    if (entry) entry.resolution = resolution;
    return next;
  };
  /** @param {(next: Fixture) => void} mutate */
  const mutated = (mutate) => {
    const next = baseFixture();
    mutate(next);
    return next;
  };
  /** @type {Array<[string, Fixture, string | null]>} */
  const cases = [
    ["a public registry lockfile", baseFixture(), null],
    [
      "a coexisting package-lock.json",
      { ...baseFixture(), hasNpmLock: true },
      "package-lock.json still exists",
    ],
    [
      "a mirror registry in .npmrc",
      { ...baseFixture(), npmrc: "registry=https://nexus.internal/\n" },
      ".npmrc must set registry",
    ],
    [
      "lockfileIncludeTarballUrl disabled",
      { ...baseFixture(), workspace: "lockfileIncludeTarballUrl: false\n" },
      "lockfileIncludeTarballUrl: true",
    ],
    [
      "invalid pnpm-workspace.yaml",
      { ...baseFixture(), workspace: "allowBuilds: [\n" },
      "pnpm-workspace.yaml is not valid YAML",
    ],
    [
      "a mirror tarball host",
      withPackage({
        integrity: "sha512-good",
        tarball: "https://nexus.internal/yaml/-/yaml-2.9.0.tgz",
      }),
      "tarball host must be",
    ],
    [
      "an http tarball",
      withPackage({
        integrity: "sha512-good",
        tarball: "http://registry.npmjs.org/yaml/-/yaml-2.9.0.tgz",
      }),
      "tarball must use https:",
    ],
    [
      "a tarball with credentials",
      withPackage({
        integrity: "sha512-good",
        tarball: "https://user:pass@registry.npmjs.org/yaml/-/yaml-2.9.0.tgz",
      }),
      "must not carry a port or credentials",
    ],
    [
      "a tarball with a custom port",
      withPackage({
        integrity: "sha512-good",
        tarball: "https://registry.npmjs.org:8443/yaml/-/yaml-2.9.0.tgz",
      }),
      "must not carry a port or credentials",
    ],
    [
      "a missing tarball URL",
      withPackage({ integrity: "sha512-good" }),
      "missing resolution.tarball",
    ],
    [
      "a missing integrity",
      withPackage({ tarball: "https://registry.npmjs.org/yaml/-/yaml-2.9.0.tgz" }),
      "missing resolution.integrity",
    ],
    [
      "a file: importer specifier",
      mutated((next) => {
        const yaml = next.lock.importers["."]?.["dependencies"]?.["yaml"];
        if (yaml) yaml.specifier = "file:../yaml";
      }),
      "non-registry specifier",
    ],
    [
      "a git importer version",
      mutated((next) => {
        const yaml = next.lock.importers["."]?.["dependencies"]?.["yaml"];
        if (yaml) yaml.version = "github:user/yaml";
      }),
      "non-registry version",
    ],
    [
      "an empty packages section",
      mutated((next) => {
        next.lock.packages = {};
      }),
      "packages section is empty",
    ],
  ];
  const failures = [];
  for (const [label, input, needle] of cases) {
    const problems = validateLockfile(input);
    if (needle === null) {
      if (problems.length > 0) {
        failures.push(`${label}: expected pass, got [${problems.join("; ")}]`);
      }
    } else if (!problems.some((problem) => problem.includes(needle))) {
      failures.push(`${label}: expected "${needle}", got [${problems.join("; ")}]`);
    }
  }
  if (failures.length > 0) {
    console.error("lock:check self-test FAILED");
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  console.log(
    `OK: lock:check self-test (${cases.length - 1} broken lockfiles rejected, baseline passes)`,
  );
}

function main() {
  if (process.argv.includes("--self-test")) return selfTest();
  const lockPath = join(ROOT, "pnpm-lock.yaml");
  const npmrcPath = join(ROOT, ".npmrc");
  const workspacePath = join(ROOT, "pnpm-workspace.yaml");
  let lock;
  try {
    lock = parseYaml(readFileSync(lockPath, "utf8"));
  } catch (error) {
    console.error(
      `pnpm-lock.yaml is missing or not valid YAML: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
  const problems = validateLockfile({
    lock,
    hasNpmLock: existsSync(join(ROOT, "package-lock.json")),
    npmrc: existsSync(npmrcPath) ? readFileSync(npmrcPath, "utf8") : "",
    workspace: existsSync(workspacePath) ? readFileSync(workspacePath, "utf8") : "",
  });
  if (problems.length > 0) {
    console.error(`lockfile registry gate FAILED (${problems.length}):`);
    for (const problem of problems.slice(0, 20)) console.error(`  - ${problem}`);
    process.exit(1);
  }
  const packages = /** @type {Record<string, unknown>} */ (lock)["packages"];
  const count =
    packages && typeof packages === "object" && !Array.isArray(packages)
      ? Object.keys(packages).length
      : 0;
  console.log(
    `OK: pnpm-lock.yaml registry sources verified (${count} packages, all ${PUBLIC_HOST})`,
  );
}

main();
