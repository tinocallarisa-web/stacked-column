# Stacked Column & Bar Chart by TCViz

A Power BI custom visual: stacked, 100% stacked and clustered columns and bars that always show the totals.
In development (fork of Marimekko & Mekko Chart by TCViz). Specification: `C:\tcviz\utillaje\notas\stacked-column-SPEC.md`.

**Current state (day 1):** `src/visual.ts` is a data-mapping DIAGNOSTIC, not the chart. It prints what Power BI delivers
(roles, rows, measures, series, panels, highlights, `metadata.segment`, fetchMoreData rounds, negatives, totals).
Test guide: `C:\tcviz\utillaje\notas\stacked-column-prueba-mapeo.md`. Test data: `StackedColumn_Dataset.xlsx`.
The Marimekko source it starts from is the first commit of this repo.

`docs/`, `tools/` and `stringResources/` still contain the Marimekko texts: they are rewritten in the documentation stage.

- Documentation: https://tinocallarisa-web.github.io/stacked-column/support.html (not published yet)
- support@tcviz.com

## Build

```
npm ci
node build-test.js          # test package (_test), stamp "test AAAA-MM-DD HH:MM v…" on the first line
node build-test.js --free   # test package, real licence (_testfree)
```

Never `npx pbiviz package` by hand: production builds only after explicit confirmation.
