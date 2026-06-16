---
status: completed
type: plan
scope: L
created: 2026-06-11
completedDate: 2026-06-15
lastUpdated: 2026-06-15
roadmap-ref: none
---

# Plan: Tall Text v1

## Implementation Summary

> Status: Completed
> Completed: 2026-06-15
> Verified by: user confirmation after live testing on User Story, Bug, Task, and Feature

Built and shipped a theme-aware multiline plainText work item form control for Azure DevOps.
Published 1.0.0 public on the marketplace (publisher scott-turner) and as a public MIT repo (github.com/turnert2005/tall-text).
Survived two review rounds (round 1: 12 findings; round 2: a 110-agent adversarial workflow, 24 findings), all fixed and live-verified.
Rolled out in production on flyfrontier across all four work item types: the control carries hint and watermark on Custom.BlockerReason and Custom.NextAction, native truncated controls hidden.

### Completed Features

| Component | Status | Notes |
|---|---|---|
| Theme-aware render (dark + light) | Done | CSS variables; the reason this exists |
| Field sync | Done | Write-through, coalesced, echo-guarded, rejection recovery |
| Configurable Rows | Done | 2 to 40, default 6 |
| Empty-state collapse + watermark | Done | One row when empty and unfocused |
| Inline help text | Done | Standing hint under the box |
| Forced ReadOnly | Done | Display-only, stays selectable and copyable |
| Drag-to-resize | Done | Session height via ResizeObserver |
| Missing/wrong-type guards | Done | Friendly inline message, never a broken iframe |
| Accessibility | Done | aria-label, aria-describedby, focus ring |
| Public listing assets | Done | Icon, overview, dark + light screenshots, MIT |

### Files Created

- src/control.ts, static/control.html, static/styles.css
- vss-extension.json, package.json, tsconfig.json
- scripts/publish.mjs, scripts/dev_org_setup.py, scripts/make_icon.py
- images/icon.png, images/screenshot-dark.png, images/screenshot-light.png
- overview.md, README.md, LICENSE, .env.example
- docs/test-matrix.md

### Production rollout (consuming org)

- Layout configured on all four types via scripts/20260613_tall_text_finish_rollout.py (in the consuming org's private repo)
- Verified ALL GREEN, validated live by the owner

---

## Summary

Build and publicly publish Tall Text, a theme-aware Azure DevOps work item form control for multiline plainText fields.
It replaces an earlier marketplace control that has been unmaintained since 2021, renders black text in dark mode, and carries an EUPL license.
First consumer: a customer org's blocker-tracking tab with two long-text fields.

## Identity

| Element | Value |
|---|---|
| Display name | Tall Text |
| Extension ID (permanent) | tall-text |
| Publisher display name | Scott Turner |
| Publisher ID (permanent) | scott-turner (fallback scottturner) |
| License | MIT |
| Repo | Public GitHub, personal account, repo tall-text |
| Tagline | Theme-aware multiline plain text fields for Azure DevOps work items. No more one-line truncation. |

## Acceptance Criteria

1. Field text renders fully (scroll past configured rows) with theme-matching colors in dark AND light mode.
2. Control loads the configured field value; edits mark the item dirty; save persists and round-trips.
3. Refresh, undo, and save events re-sync the textarea; no stale values.
4. Readonly work items render the control disabled.
5. Empty unfocused field collapses to one row with watermark; focus expands to configured rows.
6. Configured HelpText renders under the box; omitted renders nothing.
7. Missing or wrong-type field shows a friendly inline message, never a broken iframe.
8. Keyboard-only flow works; textarea carries aria-label and aria-describedby.
9. tfx produces a valid .vsix that passes public marketplace validation; listing shows name, publisher, tagline, MIT, icon, dark and light screenshots.
10. Rollout: both long-text fields on the first production org's blocker tab render full text on all four work item types, native truncated controls removed.

## Scope Assessment

- Size: L
- Files affected: ~12 new (tall-text repo) + 1 rollout script (consuming org's private repo)
- Layers touched: extension UI, manifest/packaging, marketplace listing, first production org's process layout

## Tasks

### Task 1: Scaffold the tall-text repo
- Files: `package.json`, `tsconfig.json`, `.gitignore`, `LICENSE`, `README.md`, `src/control.ts` (stub), `docs/plans/`, `docs/plans-completed/`
- Do: git init; TypeScript + esbuild toolchain; deps azure-devops-extension-sdk, devDeps typescript/esbuild/tfx-cli; npm scripts build/package; MIT under Scott Turner; README skeleton.
- Test: `npm run build` exits 0 and emits `dist/control.js` from the stub.
- Depends on: none

### Task 2: Spike the publish loop (Scott manual + hello world)
- Files: `vss-extension.json` (minimal), `static/control.html`
- Do: Scott creates a free personal dev ADO org and the Marketplace publisher (scott-turner); package hello-world control; publish private; share to dev org; install; control renders on a work item.
- Test: hello-world control visible on a work item form in the dev org.
- Depends on: Task 1

### Task 3: Full manifest
- Files: `vss-extension.json`
- Do: work-item-form-control contribution `tall-text-control` with inputs Field (workItemField, plainText), Rows (number, default 6), HelpText (string, optional), Watermark (string, optional); gallery flags public; icon + content links.
- Test: `npm run package` emits .vsix with no tfx validation errors.
- Depends on: Task 2

### Task 4: Control module
- Files: `src/control.ts`, `static/control.html`
- Do: SDK v4 init with applyTheme; register control; WorkItemFormService field read on load; debounced write (300ms) + blur flush; re-sync on onLoaded/onFieldChanged/onSaved/onReset/onRefreshed; readonly via isReadOnly(); missing-field guard renders inline message; SDK.resize to fit.
- Test: dev-org manual: type, save, refresh, undo round-trips; readonly item disables box.
- Depends on: Task 3

### Task 5: Styling and accessibility
- Files: `static/styles.css`, `static/control.html`, `src/control.ts`
- Do: theme CSS variables for text/background/border/focus; empty-state collapse to 1 row with watermark, expand on focus; HelpText hint block; aria-label from field name, aria-describedby to hint; visible focus ring.
- Test: dev-org manual in dark AND light: colors match shell, collapse/expand works, screen-reader labels present in DOM.
- Depends on: Task 4

### Task 6: Manual test matrix
- Files: `docs/test-matrix.md`
- Do: execute and record the matrix: {dark, light} x {empty, short, 4000-char, readonly, undo, refresh, missing field, wrong-type field}.
- Test: every cell PASS recorded with date; failures fixed before Task 7.
- Depends on: Task 5

### Task 7: Listing assets and public publish
- Files: `images/icon.png`, `overview.md`, `vss-extension.json`
- Do: 128px icon; overview with dark+light screenshots, feature list, roadmap, no-telemetry note; tags (multiline, plain text, work item, form control, dark mode, custom control); bump to 1.0.0; publish public; Scott sign-off on listing.
- Test: public marketplace listing live and installable from a clean org.
- Depends on: Task 6

### Task 8: First production rollout
- Files: layout swap script tracked in the consuming org's own private repo; install request note
- Do: install request to the consuming org's admin with the public listing link; after install, the layout API swaps the two long-text fields to the Tall Text contribution control on one work item type first, verify in dark mode, then swap the remaining types and remove the native truncated controls.
- Test: fresh layout GET shows contribution controls on all target types; full text renders on the live blocked items.
- Depends on: Task 7

## Scope Addendum (2026-06-12, user-perspective gap review)

Added to v1 after walking seven user journeys; all shipped in 0.3.0:

1. Write-through field sync on every input, replacing the 300ms debounce.
The debounce lost keystrokes when a user saved within the window.
2. Session drag-to-resize (vertical) with the iframe following via ResizeObserver.
Persisted height stays in v1.2.
3. Forced ReadOnly input rendering the field display-only (the most-requested feature on the earlier extension's issue tracker).
4. Verified cells: two instances on one form, new work item dialog, forced ReadOnly.
5. Listing content requirements recorded: plainText field-creation trap walkthrough, inherited-process step zero, no-lock-in trust messaging, on-prem honesty line.

## Adversarial Review Round 2 (2026-06-12)

110-agent adversarial workflow: 35 raw findings, 24 confirmed after three-refuter verification, 11 refuted.
Fixed in the round-2 build: host readonly state persisted across the pre-build event window; onUnloaded flush removed (cross-item write risk on form recycling); flushWrite pre-build guard; CRLF normalization at the value boundary; userDirty model closing the focused-load blur-wipe path; pre-first-load write gate; coalesced write-through (one payload per round trip, latest wins); rejection notice shown to the user; html numeric 4 added to the depth guard; spellcheck disabled above 50k chars; shipped vsix no longer contains the sourcemap; publish script hardened (quote-stripped .env parsing, publish-PAT preference warning, resolved tfx entry); .env.example added; clean-room provenance note.
Verified clean: no EUPL code similarity (the prior extension compared line by line); vsix contents; PAT round-trip safety through spawnSync shell:false.

HARD PUSH GATE: the existing git history predates the docs scrub and still contains internal references.
The public GitHub repo MUST be created from a squashed clean root (orphan branch or fresh init), never by pushing this history.
Gate command before any public push: `git log --all -p | grep -iE "internal-org-names"` must return zero hits on the published history.

## Risks & Unknowns

- [ ] scott-turner publisher ID taken → fallback scottturner; surfaced in Task 2.
- [ ] Marketplace validation rejects or stalls → private publish in Task 2 proves the package early.
- [ ] Contribution-control layout API payload shape unverified → verify against working layout scripts during Task 8; UI fallback exists.
- [ ] SDK event model quirks (onFieldChanged echo loops) → guard with last-written-value check in Task 4.
- [ ] Scott-manual steps gate progress (org, publisher, install, sign-offs) → flagged inside Tasks 2, 7, 8.

## Testing Strategy

- Unit: none in v1; first pure functions (linkify) arrive v1.1 with Vitest.
- Manual: Task 6 matrix is the primary gate; the control lives in ADO's iframe host where Playwright cannot cheaply reach.
- Integration: hello-world spike (Task 2) and dev-org install validate the publish pipeline end to end.
- Rollout verification: scripted layout GET plus Scott's dark mode eyeball on real blocker items.

## Definition of Done

- [ ] All 10 acceptance criteria pass with recorded evidence
- [ ] Test matrix complete, all cells PASS
- [ ] Public listing live with correct identity and assets
- [ ] First production org's blocker tab renders full text on all four types
- [ ] README documents inputs, install, and local build
- [ ] Plan archived to docs/plans-completed/ via /complete-plan
