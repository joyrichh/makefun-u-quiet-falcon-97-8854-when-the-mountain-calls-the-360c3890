# Round Seven — Targeted Bumps, Moving Withdrawals And Honest Evidence

This round addresses Hermes re-review #5 on parent `09d7c9e`. No game systems,
region grammar, progression, quest structure, font sizes or shot definitions
are redesigned. No network, submit CLI, public repository or push is used.

## Fixes And Verification

1. Bumps carry the occupied enemy ID into combat and its directional forecast.
   The deterministic seed `731209` probe moves east into the Hollow Hart:
   **Hart damage 4, northern enemy damage 0, forecast target hollow-hart**.
   A **384-case** matrix covers all four directions, all three stances, both
   enemy-array orders, breath thresholds, banked counters and lethal hits.
2. Space/Withdraw plans its legal step before charging turn costs. A retreat
   pays stride/exhaustion and preserves rest debt, exactly like that manual
   step; a blocked retreat is still stationary. Seed `731200`, debt 2:
   **automatic HP 39 = manual HP 39**, position `(17,7)`, debt 2, stride 1.
   **324** lit/dark, weighted/unweighted, stride, breath, debt and intent
   combinations have no HP or debt mismatches. A blocked retreat costs cold.
3. The tactical headline retains enemy name, HP, intent, selected Space stance
   and total incoming damage (TAKE) in a shorter line. `node round7-check.mjs headline`
   checks all four shipped seeds/regions/quests for complete, untruncated text
   using conservative canvas-command measurement, not a browser screenshot.
   All three stance variants also retain every required field without `…`.
4. `game/src/outline.js` exports the six-item `ENTRY_TITLE`, imported first by
   the browser and also used by the build. The unchanged kit includes its
   first declaration early in dossier source text, and
   `main.ts` refuses a canonical dossier that lacks the complete outline.
5. All four older `.mjs` checkers now report completed round-five captures,
   not an unperformed capture. Whole-entry text scans include every file type.

## Screenshots

The four committed JPEGs were genuinely captured and viewed by the lead at
`9d47672`. The round-seven code has since been re-rendered in real Chrome
outside the sandbox and the frames re-captured and viewed by the lead
(screenshots commit `f63283d`, viewed report `e8bb59f`). **All four frames are
TAKEN/verified for round seven.**
Shot seeds/regions/quests remain exactly
`shots.json`: cover relic R3 `731229`, encounter beast R5 `731209`, return
relic R3 `731229`, end curse R1 `731200`.

`bash shots/run-shots.sh` was attempted once. Chrome exited with `SIGTRAP`:
`crashpad/util/linux/socket.cc:45 setsockopt: Operation not permitted (1)`.
The screenshot step STOPPED immediately; no alternative browser flags,
synthetic render, edited JPEG or invented comparison was used. No browser
framebuffer or pixel comparison was obtained. The four JPEGs and
`shots/report.json` remain byte-for-byte unchanged from the real round-five
capture. The report's `viewed: true` is historical, not round-seven verification.

The Node render-command probe does re-render the four deterministic states,
but it is not a browser screenshot or a native-font measurement. Their full
tactical lines fit the existing 545px panel using a conservative monospace
measurement, with unchanged minimum fonts. The new line differs in every
frame, so the lead must re-render, compare, re-capture and view all four with
the fixed code outside the sandbox. The capture flow now asserts complete
headlines using actual Chrome widths before comparing and replacing JPEGs.

## Reproduce And Handoff

- `node round7-check.mjs`: independent bump/Withdraw regressions and headlines.
- `node round1-check.mjs`: full 30-seed smoke test **PASS, exit 0**. Adaptive
  **23/30** wins, Hold **1/30**, Flurry **0/30**, alternation **4/30**;
  **zero Hold-only wins**, with no baseline-exclusive wins against adaptive.
  All **80,033** forecast turns agree, including **32,400** matrix actions.
  These are fixed-code results, not the historical round-five benchmark.
- `node round3-check.mjs`, `node round4-check.mjs`, `node round5-check.mjs`:
  prior mechanics, map, shot-state and layout regression checks.
- `bash shots/run-shots.sh`: real browser re-render and capture, never image
  editing or a synthetic substitute. Stop if Chrome is sandbox-blocked.
- Build `main.ts` into two separate `MAKEFUN_OUTPUT_DIR` directories and run
  `node round2-build-check.mjs <first> <second>` for identical canonical bytes.

The two independent builds match byte-for-byte, and both match the unchanged
library's rebuild. Grepping the fresh dossier finds the complete six-item
outline; `game/src/outline.js` is the first imported dependency after the
browser entrypoint, keeping the declaration early in the source outline.
Game caps, screenshot sizes/dimensions, JavaScript parsing and patch whitespace
checks pass. `main.ts` executes successfully with Node's native type stripping;
plain `node --check main.ts` does not strip its TypeScript import annotation.

The whole-entry scan covers every file type (including `.mjs`), not only
Markdown: zero stale round-five capture claims. The only non-status matches
are identifiers for in-flight DevTools requests, unrelated to screenshots.
There are no measured dossier hashes or sizes embedded in entry files.

Only `../round5-dossier-manifest.json`, outside `entry/`, records the final
dossier measurements, screenshot sizes and new commit after the final build.
No measured dossier hash or size belongs in an entry file.
The lead has re-captured all four round-seven frames (screenshots commit
`f63283d`, viewed report `e8bb59f`) and rebuilt the dossier twice
(byte-identical); the external manifest holds the refreshed measurements.
Do not reuse these measurements for new images.

Accepted, unchanged limitations: one region-generation grammar, fixed
progression, fixed combat vocabulary, three quest completion conditions, no
death frame in the four-frame set, and half-width fine-print readability.
Pipeline eligibility, public hosting and submission remain the lead's work.
