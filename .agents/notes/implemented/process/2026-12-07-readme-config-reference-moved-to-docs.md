# Agent Note: the configuration reference moved out of the README

Status: implemented

English | [中文](2026-12-07-readme-config-reference-moved-to-docs.zh.md)

## Problem

The two root READMEs had crossed the 50 KiB doc red line: 56.8 KB in English and 51.9 KB in
Chinese. One section accounted for most of the overage, `## Configuration`: a twenty-row table
whose cells each answer a support question (the shared-token floor, `publicHost` under a
rewriting proxy, every passkey field, `trustedProxyCidrs`). That is reference material, but it
sat on the landing page, so every README edit risked growing the page further. `docs:check`
only warns at the line because the README is the published front door; the warning had been
there for a while.

## Decision

`docs/configuration.md` (with its `_zh` pair) now carries the field-by-field reference: the
mount and override, the full table, the shared-token paragraph and the TOTP paragraph, moved
verbatim apart from the telemetry row's cross-reference, which now points back at the README
section it names. The landing page keeps a short summary — the default mode, the usual first
override, and links to the reference and to deployment — so a reader can still answer "does it
do TOTP or passkey?" without leaving the README. Both READMEs fell to 40.6 KB and 39.0 KB.

## Alternatives considered

- **Trim the table cells in place.** The cells are long because each one answers a question
  that was already asked once; cutting them would lose the answer or move it into prose below,
  which is the same bytes in a worse shape.
- **Slice the README into a skeleton plus `references/`.** That is the documented remedy for a
  `docs/` page over the red line, not for the landing page: the README is not a reference doc,
  and splitting the front door makes install harder, not easier.
- **Move the screenshots section instead.** It is the second-largest section, but the images
  are the page's selling point and the plugin market's card reads them; the field table is the
  part nobody reads on the way in, only when a switch misbehaves.

## Consequences

The README no longer explains a config field inline; the reference is one click away, and the
docs map (`docs/README.md`) gained a row so the page is reachable and passes the orphan check.
The landing page is back under the 50 KiB warning line, with about 40 KB of headroom to the
80 KiB hard ceiling. The Chinese README stays a real translation: the moved text is the
translation that already existed, and the pair keeps the section shape the parity gate compares.
