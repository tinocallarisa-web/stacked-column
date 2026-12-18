# Stacked Column & Bar Chart by TCViz

A Power BI custom visual: stacked, 100% stacked and clustered columns and bars that always show the totals.
It answers one question: **what is each total made of, and how does the mix change?**

- Totals on top of every stack, dimmed above every 100% column, and net (marked "net") when there are negative values.
- One stable Others for the smallest series, the same in every layout, column and panel.
- Series lines between stacks; data labels written only where they fit; a legend at the top or the series named at the end of the chart.
- In Stacked, a trend line of the totals (linear or moving average) and markers on the totals; hide zero values; copy or paste format into another Stacked Column & Bar Chart.
- **Pro:** small multiples with totals in every panel, the change in mix against another period, a baseline series and
  six collection style templates.

Documentation: https://tinocallarisa-web.github.io/stacked-column/support.html
Privacy: https://tinocallarisa-web.github.io/stacked-column/privacy.html ·
Terms: https://tinocallarisa-web.github.io/stacked-column/terms.html
Support: support@tcviz.com

## Field wells

| Well | Limit | What it does |
|---|---|---|
| Axis | 1 field | The columns (or bars): month, region, product |
| Legend | 1 field | What each column is made of: channel, brand, segment |
| Values | 1 measure with a Legend, up to 10 without | The measure; several measures without a Legend are one series each |
| Compare with (Pro) | 1 measure | The same measure for another period: the change in mix |
| Small multiples (Pro) | 1 field | One chart per value, on a shared scale |
| Tooltips | up to 10 | Extra values in the tooltip |

Rows: blocks of 30,000 combinations of axis, legend and panel, with up to 20 more blocks requested while Power BI has more.

## Privacy

`"privileges": []`: no network requests, no telemetry, no browser storage. Pro is resolved by Microsoft's licensing API
(`IVisualLicenseManager`); there is no activation key.

## Build

```
npm ci
node build-test.js            # test package (_test, Pro forced), stamp "test AAAA-MM-DD HH:MM v…" in a corner
node build-test.js --free     # test package with the real licence (_testfree)
node build-test.js --capturas # _test with Pro and no stamp, for store and web images
python tools/gen_docs.py      # docs/support, privacy, terms, changelog, index
```

Never `npx pbiviz package` by hand: production builds only after explicit confirmation.

Simulator (does not replace Power BI Desktop): `python tools/simulador/sim_stacked.py` (Pro) and `… free`.
Store images: `python tools/simulador/imagenes.py && python tools/gen_infographic.py`.

© 2026 TCViz
