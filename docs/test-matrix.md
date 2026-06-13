# Tall Text v1 Test Matrix

Executed 2026-06-12 against 0.2.2 in scottturner-dev/lab (inherited process Agile-TallText).
Browser cells driven via chrome-devtools MCP with screenshot evidence; interaction cells executed by Scott.

| # | Cell | Method | Result |
|---|---|---|---|
| 1 | Dark theme, populated field renders all lines | Screenshot, WI 1 | PASS |
| 2 | Light theme render | Scott, theme flip | PASS |
| 3 | Hint (HelpText input) renders under box | Screenshot, WI 1 | PASS |
| 4 | Long content (5159 chars, 60 lines): textarea scrolls internally, iframe does not scroll | Screenshot, WI 3 | PASS |
| 5 | Empty + unfocused collapses to 1 row with watermark | Screenshot + Scott, WI 2 | PASS |
| 6 | Focus expands to Rows; blur with content stays expanded; blur empty collapses | Scott, WI 2 | PASS |
| 7 | Typing marks form dirty; Save persists; value survives refresh | Scott, WI 1 | PASS |
| 8 | Revert arrow restores original value without page refresh | Scott, WI 1 | PASS |
| 9 | Hard refresh re-loads current value | Screenshot, WI 1 | PASS |
| 10 | Missing field (stale layout after detach) shows friendly inline error | Screenshot, WI 4 (Bug) | PASS |
| 11 | No dirty state created by the control on load (write guard) | Save stayed disabled on every load | PASS |
| 12 | Readonly work item disables the box | Not host-testable | N/A, see note |

## 0.3.0 additions (executed 2026-06-12, from the user-perspective gap review)

| # | Cell | Method | Result |
|---|---|---|---|
| 13 | Two control instances on one form load independently (shared contribution id, separate fields) | Screenshot, WI 1 | PASS |
| 14 | Forced ReadOnly input renders the box disabled with content | Screenshot, WI 1 second instance | PASS |
| 15 | New work item dialog renders both instances with correct empty states | Screenshot, create User Story | PASS |
| 16 | Write-through on input replaces debounce (save-race eliminated) | Code change; save round-trip re-verified by prior cell 7 semantics | PASS |
| 17 | Drag-to-resize vertical with iframe follow | Scott, WI 1 ("drag works great") | PASS |
| 18 | Process editor config dialog renders the five inputs with values and tooltips | Screenshot, Edit control extension dialog, Options tab | PASS |

Note on the config dialog: the control picker on the Definition tab shows a broken image placeholder until the extension ships an icon; the Task 7 icon fills it.

## 0.3.3 review-gate additions (2026-06-12)

| # | Cell | Method | Result |
|---|---|---|---|
| 19 | Wrong-type binding (HTML field) | Layout API rejects placement with InvalidContributionInputValue (HTTP 500); cannot be misconfigured | PASS, platform-enforced |
| 20 | In-control depth guard | Host reports plainText as numeric type 3; guard rejects only the unambiguous "html" string to avoid false positives (0.3.2 falsely errored on an accept-list) | PASS on 0.3.3 |
| 21 | Forced ReadOnly is copyable | readOnly property replaces disabled; box stays focusable and selectable | PASS, screenshot |
| 22 | Rejected host write recovers | setFieldValue false/reject resets tracking and re-reads; blur retries | Code-reviewed; host-rule scenario not stageable in sandbox |

## 0.3.4 round-2 rewrite re-verification (2026-06-12)

The control core was substantially rewritten for the round-2 adversarial findings, so the live checks were re-run against 0.3.4 in scottturner-dev/lab.

| # | Cell | Method | Result |
|---|---|---|---|
| 23 | Both instances render full multiline text, dark theme, no truncation/error/diagnostic | Screenshot | PASS |
| 24 | No spurious dirty on load (Save + Revert disabled) | Accessibility snapshot | PASS |
| 25 | Type marks dirty, Save persists, reload shows saved text | Scott, WI 1 | PASS |
| 26 | Revert restores pre-edit value without page reload | Scott, WI 1 | PASS |
| 27 | Empty box collapses to one row; focus expands | Scott, WI 2 | PASS |
| 28 | Forced read-only second instance renders content, stays copyable | Screenshot + Scott | PASS |

## 1.0.0 listing additions (2026-06-12)

| # | Cell | Method | Result |
|---|---|---|---|
| 23 | Field picker offers only plainText fields | Process editor, Edit control extension dialog, Options tab: picker lists exactly the six plainText fields (Application Start Information, Query Text, Tags, Tall Text Probe, Tall Text Probe Two, Test Suite Audit); the HTML Description and Acceptance Criteria fields attached to the same type are absent | PASS |

## Notes

- Readonly: this host's form service proxy does not expose isReadOnly (the 0.2.0 root cause).
The control feature-detects the method and also consumes the onLoaded event readonly flag; editable is the safe default when neither exists.
- Config-time defense found during setup: the layout API returns HTTP 500 when placing a control bound to a field not attached to the type, so a misconfigured fresh placement cannot occur; the guard covers the stale-layout case (field detached after placement).
- 0.2.0 init bug, root cause and fix: see commit c686238.
