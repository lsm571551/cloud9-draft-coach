# Tooling: the JetBrains tools used, and what each one did

The hackathon asks for "which JetBrains tools you used and what each one did". This is
that record, written so it can be checked against the repository rather than taken on
trust.

## JetBrains IDE — WebStorm (primary environment)

The whole application was developed and debugged in **WebStorm**, with the project
configuration committed in `.idea/` (`draftcoach.iml`, `modules.xml`, `vcs.xml`,
`codeStyles.xml` — 2-space JS, 4-space Python — and an inspection profile).

What it was actually used for:

- **Running the app**: WebStorm's built-in HTTP server (right-click `index.html` → *Open in
  Browser*) is how the static ES-module app was tested, because ES modules need a server
  rather than `file://`.
- **Test runner**: the `node:test` suites are run from WebStorm's Node.js run
  configuration; the gutter run icons work per-suite, which is how the Fearless rules were
  iterated on (each rule got a failing test first).
- **Refactoring**: renaming `Series.currentGameIndex`, extracting `composition.js` into
  pure functions, and moving the feature definitions to a single source of truth were
  WebStorm refactors — the reason the Python training script and the browser call the same
  JS feature code.
- **Inspections**: the unused-import and unreachable-code inspections cleaned up the
  module boundaries (`recommend.js`, `share.js`) before the first push.
- **DataGrip-style data review** for the JSON aggregates: opening the 300 KB
  `data/team-tendencies.json` with structure view made it obvious that GRID champion names
  and Data Dragon ids had to be reconciled (that bug is now fixed at build time in
  `scripts/build_data.py`).

## JetBrains Air + Junie (AI coding agent)

`.junie/guidelines.md` is committed, and it is the file Junie was pointed at — it encodes
the constraints that a general-purpose agent would otherwise break: no backend, no runtime
dependency, ES modules only, feature maths in `src/core/composition.js` only, GRID data
never committed.

Where the agent was used, and what it changed:

- **Scaffolding the rules engine** from the measured draft order, then writing the tests
  that pin it down (`tests/rules.test.js`).
- **Drafting the GRID extraction pipeline** (`scripts/fetch_grid_data.py`,
  `scripts/export_training_features.mjs`) — the streaming zstd reader and the
  substring-prefilter came out of that session; it made a 370 MB parse take 17 s instead
  of hours.
- **Writing the first pass of the scouting analytics** (`tendency.js`), which was then
  corrected by hand: the agent's first version reported raw pick rates, which made a
  2-pick champion look like a 100% tendency. The Beta smoothing and confidence bands were
  added after reading that output.
- **Generating the UI markup and CSS** for the draft board and the scouting cards, then
  iterating on layout by screenshot.

What was written by hand, not by the agent: the feature set and the non-negativity
constraints in the model, the decision to exclude roster strength, the champion profiles
in `data/profiles.json`, the demo script, and every number reported in the README and
METHODOLOGY (all read from `data/model.json` rather than typed from memory).

## Data Dragon

Champion names, tags, attack ranges and portraits come from Riot's Data Dragon, cached at
`data/ddragon-champions.json` (patch 16.24.1) and merged with the curated profiles by
`scripts/build_data.py`. The app loads portraits from Riot's CDN at runtime and falls back
to initials when the CDN is unreachable, so the tool never breaks on a tournament laptop
without internet.

## Everything else

| Tool | Use |
| --- | --- |
| Node 18 (`node:test`) | test runner, no dependencies |
| Python 3.12 (`numpy`, `scipy`, `zstandard`) | data reduction, feature export, model fit |
| Git / GitHub | repository, Pages deployment of the live demo |
| Data Dragon CDN | champion art |
