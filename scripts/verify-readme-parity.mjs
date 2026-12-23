#!/usr/bin/env node
/**
 * README parity gate (`npm run readme:parity`).
 *
 * The two root READMEs are this product's front door in English and Chinese, and they
 * drifted before: the Chinese file was 283 lines against the English 352, having silently
 * dropped half of `Notes & limitations` and two whole configuration rows. Prose is
 * translated, structure is not negotiable, so this gate compares the parts that must stay
 * identical and fails loudly on drift:
 *
 * 1. **Sections** - both files carry the same number of `##` sections.
 * 2. **Shape** - per section, the same number of list items, fenced code blocks, `###`
 *    subsections and table rows (with matching column counts): a translation may be
 *    shorter, it may not lose blocks or rows.
 * 3. **Images** - one shared screenshot set: the two reference lists must be identical and
 *    every path must exist on disk. The English UI is the default set; a `*.zh.png` asset is
 *    allowed only as an explicitly paired localized companion (same stem as an existing
 *    `*.png` sibling, both referenced by both READMEs). Unreferenced locale-split assets in
 *    `docs/demo/` still fail.
 * 4. **Link targets** - the same set of relative repository paths is referenced by both
 *    after collapsing language suffixes (`deployment.md` == `deployment_zh.md`), so a
 *    translation cannot silently drop a reference; the language switch is excluded.
 * 5. **Contents list** - each README's table of contents lists exactly its own `##`
 *    headings, in order, using GitHub's anchor slugs.
 *
 * Run via `npm run verify`. Exits non-zero with every violation listed.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILES = { en: "README.md", zh: "README.zh.md" };
const SWITCH_LINKS = new Set(["README.md", "README.zh.md"]);
const errors = [];
const note = (message) => errors.push(message);

/** 切出 `##` 段（标题 + 段体）。 */
function sectionsOf(text) {
  const sections = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("## ")) sections.push({ title: line.slice(3).trim(), body: [] });
    else if (sections.length > 0) sections.at(-1).body.push(line);
  }
  return sections.map((section) => ({ title: section.title, body: section.body.join("\n") }));
}

/** 一段的结构指纹：列表项、围栏代码块、`###` 小节、表格行（含每行占几列）。 */
function shapeOf(body) {
  const counts = { bullets: 0, code: 0, h3: 0, rows: 0, cols: "" };
  const widths = [];
  let fenced = false;
  for (const line of body.split("\n")) {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      if (fenced) counts.code += 1;
      continue;
    }
    if (fenced) continue;
    if (/^([-*]|\d+\.) /.test(line)) counts.bullets += 1;
    if (/^### /.test(line)) counts.h3 += 1;
    if (line.startsWith("|")) {
      counts.rows += 1;
      widths.push(line.split("|").length - 2);
    }
  }
  counts.cols = widths.join(",");
  return counts;
}

/** 括号里的目标（图片除外）。 */
function targetsOf(text) {
  const all = [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]);
  return all.filter((target) => !target.startsWith("http") && !target.startsWith("#"));
}

/** 本地图片引用。 */
function imagesOf(text) {
  return [...text.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)]
    .map((match) => match[1])
    .filter((path) => !path.startsWith("http"));
}

/**
 * 语言后缀归一：`x_zh.md`（本仓惯例）、`x.zh.md` / `x.en.md`、`x.zh.png` / `x.en.png`
 * 在跨语言比较时视作同一个目标 - 两份 README 本来就该各链自己语言的版本。
 */
function normalizeTarget(target) {
  return target.replace(/_zh\.(md|png)$/, ".$1").replace(/\.(?:en|zh)\.(md|png)$/, ".$1");
}

/** GitHub 的锚点规则：小写、去标点（保留字母数字、空格、连字符）、空格换连字符。 */
function slugOf(title) {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/ /g, "-");
}

/** 目录段里列出的锚点。 */
function anchorsOf(body) {
  return [...body.matchAll(/^[-*]\s+\[[^\]]+\]\(#([^)]+)\)/gm)].map((match) => match[1]);
}

const parsed = {};
for (const [locale, file] of Object.entries(FILES)) {
  const text = readFileSync(join(ROOT, file), "utf8");
  parsed[locale] = {
    file,
    text,
    sections: sectionsOf(text),
    images: imagesOf(text),
    targets: targetsOf(text)
      .filter((target) => !SWITCH_LINKS.has(target))
      .map(normalizeTarget),
  };
}

const { en, zh } = parsed;

if (en.sections.length !== zh.sections.length) {
  note(`section count: ${en.file} has ${en.sections.length}, ${zh.file} has ${zh.sections.length}`);
}
const shared = Math.min(en.sections.length, zh.sections.length);
for (let index = 0; index < shared; index += 1) {
  const a = shapeOf(en.sections[index].body);
  const b = shapeOf(zh.sections[index].body);
  const diff = ["bullets", "code", "h3", "rows", "cols"].filter((key) => a[key] !== b[key]);
  if (diff.length > 0) {
    const detail = diff.map((key) => `${key} ${a[key]} vs ${b[key]}`).join(", ");
    note(
      `section ${index + 1} shape: ${en.sections[index].title} / ${zh.sections[index].title} (${detail})`,
    );
  }
}

if (en.images.length !== zh.images.length) {
  note(`image count: ${en.images.length} vs ${zh.images.length}`);
}
const enImages = new Set(en.images);
const zhImages = new Set(zh.images);
for (const path of enImages)
  if (!zhImages.has(path)) note(`${zh.file}: missing shared image ${path}`);
for (const path of zhImages)
  if (!enImages.has(path)) note(`${en.file}: missing shared image ${path}`);
const referencedImages = new Set([...enImages, ...zhImages]);
for (const data of Object.values(parsed)) {
  for (const path of data.images) {
    if (!existsSync(join(ROOT, path))) note(`${data.file}: missing image ${path}`);
  }
}
for (const path of referencedImages) {
  if (!path.endsWith(".zh.png")) continue;
  const sibling = path.replace(/\.zh\.png$/, ".png");
  if (!referencedImages.has(sibling))
    note(`${path}: localized screenshot requires the paired English-UI sibling ${sibling}`);
}
const demoDir = join(ROOT, "docs/demo");
for (const asset of readdirSync(demoDir)) {
  if (!asset.endsWith(".zh.png")) continue;
  const sibling = asset.replace(/\.zh\.png$/, ".png");
  if (!existsSync(join(demoDir, sibling)))
    note(`docs/demo/${asset}: localized screenshot has no English-UI sibling docs/demo/${sibling}`);
  if (!referencedImages.has(`docs/demo/${asset}`))
    note(`docs/demo/${asset}: locale-split screenshot must be referenced by both READMEs`);
}

const enTargets = new Set(en.targets);
const zhTargets = new Set(zh.targets);
for (const target of enTargets)
  if (!zhTargets.has(target)) note(`only in ${en.file}: link ${target}`);
for (const target of zhTargets)
  if (!enTargets.has(target)) note(`only in ${zh.file}: link ${target}`);

for (const data of Object.values(parsed)) {
  const contents = data.sections.find((section) => anchorsOf(section.body).length > 1);
  if (contents === undefined) {
    note(`${data.file}: no table of contents found`);
    continue;
  }
  const listed = anchorsOf(contents.body);
  const expected = data.sections
    .filter((section) => section !== contents)
    .map((section) => slugOf(section.title));
  if (listed.join("|") !== expected.join("|"))
    note(`${data.file}: contents list does not match its headings`);
}

if (errors.length > 0) {
  console.error("readme:parity FAILED:");
  for (const message of errors) console.error(`  - ${message}`);
  process.exit(1);
}
console.log(
  `OK: README parity verified (${en.sections.length} sections, ${en.images.length} images, ${enTargets.size} link targets)`,
);
