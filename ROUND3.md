# Round-three fixes and verification

Base commit: `48faead`. All changes are authored in this fix session, without
network access, copied code, or shell heredoc writes. Game files remain vanilla
JavaScript, static, and seeded. No submission, repository creation, or push runs.

## Numbered review items

1. **Invisible gates:** `carve()` removes gate records in every carved rectangle.
   The 300-seed audit checks outbound and changed maps: **2,824 gate records,
   zero plain-floor records**, with every remaining gate matching its glyph.
2. **Attacks through walls:** damage and auto-withdraw risk use the same
   supercover attack-path test; both stone and rockfall block attacks, including
   diagonal corner cuts. The reported runner setup deals **0 through stone,
   0 through rockfall, 5 with a clear path**. Another **32 corner-path checks**
   pass. The complete position-checked forecast sweep matches **63,524/63,524**.
3. **Negative curse oil:** the clue and refusal text state **7 oil = 6 rite +
   1 lit turn**. **101 exactly-six-oil boundaries** refuse with no turn or oil
   charged. All **909 cases** across 101 curse seeds and oil 0–8 remain
   nonnegative; seven oil completes at zero. Minimum oil observed: **0**.
4. **Rest bypass:** movement no longer clears cold-rest debt, in either the
   turn resolver or its forecast. **40 alternating turns** (20 waits/20 moves)
   recover breath **0 → 6** but cost health **40 → 34**, with **40/40** forecasts
   matching. Full breath is never reached without a health cost in this probe.
5. **Cover tactics:** seed **731229**, region **3**, turn **124**, has a living
   adjacent flanker, active torch, true clue, and the unpicked cache. Stance
   forecasts differ **3/3**: Hold **1/0/0**, Flurry **4/0/−2**, Withdraw **0/0/0**
   (DEAL/TAKE/BREATH). The torch draws the beast back to the actual cache.
6. **Credible encounter:** seed **731204**, region **5**, turn **210**, has a
   two-HP ordinary brute winding up against two player breath. Hold forecasts
   **1/3/+1** and banks **+2 counter**; Flurry **2/0/−2** kills before the blow;
   Withdraw **0/0/+2** yields ground and restores breath. **Zero pairwise
   dominance relationships** on damage, health and breath. The renderer emits
   the literal **“Beast winds up — Hold, Flurry, or Withdraw?”** line.
7. **Same-region before/after:** `shots.json` specifies region **3** for both
   cover and return, seed **731229**. Both replays share the same **130-action
   prefix**; the return map differs in **4 terrain cells**, including a visible
   flood and the new den corridor. All **4 shot replays** are deterministic.
8. **Independent flood region:** flood and rockfall differ on **30/30 seeds**.
   Region numbers in these distributions are one-based:
   - Rockfall: **R3 4, R4 13, R5 7, R6 5, R7 1**.
   - Flood: **R2 10, R3 9, R4 2, R5 4, R6 1, R7 3, R8 1**.
   - There are **17** distinct rockfall/flood region pairs.
9. **Living return encounter:** seed **731229**, region **3**, turn **743**,
   retains **1 living seven-HP sapper** in the new den. The flood at **23,7**
   is not hidden by the player at **24,7**; the journal names flood and den.
10. **Decorative trail:** removed the directionless apostrophes and misleading
    trail UI claims. **270 lit-torch/clue-read region renders** across 30 seeds
    emit **zero decorative trail marks**. The clue still names the true region,
    landmark, and coordinates; torchlight still raises beast alert radius.
11. **Victory prose:** counts visited regions separately from concretely changed
    places. Changed flags match rockfall/flood/den locations on **30/30 seeds**;
    the victory replay reports **9 visited regions and 2 changed places**, not
    nine changed regions.
12. **Screenshot status:** README and build checker now record the existing
    **4** images as re-captured on **2026-12-10 at 19:27 UTC** and viewed by the
    lead. Flood and den share region 3 for seed 731229; rockfall is in region 4.
    These are historical round-three captures, not images of later fixes.
13. **Adaptive versus Hold:** seeds **731200–731229**: adaptive wins **20/30
    (66.7%)**, Hold-only **5/30 (16.7%)**. Remaining health totals are **347 vs
    46**; averages across all seeds, including deaths, are **11.6 vs 1.5**.
    No seed gives Hold a win over an adaptive loss or better health on shared
    wins. Both policies rest under the new rule; no combat-score tuning added.
14. **Full suite and packaging:** `round1-check.mjs` passes all **32,400 matrix
    actions** and **63,524 total forecasts**, including **55,049 moves, 8,475
    waits, 16,713 two-enemy cases, 594 region crossings**, and position checks
    on every action. Rope/low route wins with **24 HP in 829 turns**; piton/high
    route wins with **19 HP in 834 turns**, retaining their distinct gate,
    breath-cap and tool costs. **80** history-response pairs and **40** controls,
    **2** cache-keyboard checks, and **300** quest destinations pass: relic R9
    **98**; curse R7/R8 **49/52**; beast R5/R6 **49/52**.

## Historical Build And Caps

Two `main.ts` runs emit byte-identical files; both dossiers also match the
unchanged `buildDossier` library byte for byte. These are historical
round-three results after the lead's re-capture. Dossier measurements are not
embedded in entry files; the current artifact's measurements belong to the
external manifest referenced by `ROUND5.md`.

`game/` has **11 entries / 61,945 bytes**, `index.html` **1,518 bytes**.
The four round-three JPEGs are **1280×480**, sized **146,287 / 144,989 / 145,879 /
81,690 bytes**, all within the gates. Module syntax and `git diff --check` pass.

## Reproduce and handoff

- Run `node round3-check.mjs` and `node round1-check.mjs`.
- Run `main.ts` twice with distinct workspace `MAKEFUN_OUTPUT_DIR` paths, then
  `node round2-build-check.mjs <first output> <second output>`.
- **Round-three screenshots captured and viewed by the lead at 19:27 UTC on
  2026-12-10.** No Chrome launch or screenshot capture runs in this sandbox.
  Any later replay or renderer changes require fresh outside-sandbox captures
  and a dossier rebuild; see `ROUND5.md` for the current verified capture record.
- The capture script asserts the new forecasts and same-region/den evidence.
  Node replay/render-label tests pass; they are not represented as screenshots
  or as a real-browser visual verification.
- The kit check is deliberately not attempted here (known sandbox `git EPERM`).
  The lead must run it outside the sandbox. No other known item remains open.
