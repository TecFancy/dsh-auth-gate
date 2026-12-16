# Agent Note: Use pnpm for dependency installs

Status: implemented

English | [中文](2026-12-15-pnpm-worktree-installs.zh.md)

## Problem

Development happens in a fresh git worktree per task, and each worktree previously re-ran `npm ci` for 498 packages (about 268 MB of `node_modules`). The npm cache avoided most downloads, but every worktree still expanded its own copy, so disk use and install time grew with task count.

## Decision

The repository pins pnpm 11.22.0 in `packageManager`. `pnpm-workspace.yaml` keeps `lockfileIncludeTarballUrl: true`, `strictDepBuilds: true`, and `allowBuilds` limited to `fsevents` and `unrs-resolver` (pnpm 11 replaced `onlyBuiltDependencies` with `allowBuilds`). `pnpm-lock.yaml` is generated against the public registry and replaces `package-lock.json`; `scripts/check-lockfile-registry.mjs` parses it with the existing `yaml` dependency, requires an https tarball URL and integrity hash on `registry.npmjs.org`, and rejects non-registry importer sources. CI and release installs use pnpm with an explicit public registry; the release workflow falls back to npm for a manually dispatched old tag that still carries `package-lock.json`. Hooks use `pnpm exec` and `pnpm run`, and the gate registry wiring and `verify` chain call pnpm.

`npm publish`, the OIDC Trusted Publishing flow, `npm pack`, `npm view`, and both the npm and pnpm consumer-install simulations remain on npm. `prepack` stays `npm run build` so npm-driven packing does not require pnpm. The workspace task script already prefers `pnpm install` when `pnpm-lock.yaml` exists.

## Alternatives considered

**Stay on npm.** It avoids a package-manager change, but every worktree keeps a full `node_modules`; the shared cache reduces downloads, not duplicate expansion.

**Share one `node_modules` directory across worktrees by symlink or hard-link copy.** Rejected: branches can carry different lockfiles, and package managers and lifecycle scripts rewrite or delete entries in place, so worktrees would corrupt each other.

**Keep pnpm 10 build settings (`onlyBuiltDependencies`).** Rejected: pnpm 11 removed that setting; the equivalent allowlist is `allowBuilds`.

**Rely on pnpm's default lockfile without tarball URLs.** Rejected for this repository: the lockfile registry gate would no longer be able to prove every package's source, so `lockfileIncludeTarballUrl` stays on.

## Consequences

Each new worktree still creates its own `node_modules` links and metadata, but package files can be hard-linked from the global store when the store and worktree share a filesystem; the store and the worktrees are on the same ext4 volume here. The real install savings still depend on store warmth and are measured during acceptance, not assumed. Contributors need pnpm 11.22.0, and a non-login shell must find pnpm on `PATH`. The lockfile registry gate now reports declared sources rather than the network path of a local install. pnpm 11's stricter layout may expose undeclared dependencies; the fix is to declare them rather than hoisting globally. The release workflow keeps a conditional npm path for old tags, which adds a branch to the install and build steps until old tags are no longer republished.
