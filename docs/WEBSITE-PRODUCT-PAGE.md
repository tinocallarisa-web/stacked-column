# Website product page — Stacked Column & Bar Chart by TCViz 1.1.0.0

Entry for `C:\tcviz\web\src\data.jsx` (array `PRODUCTS`, after `treemap`): replace the live entry when Microsoft publishes
1.1.0.0 (the offer is live, so no `pending`). Since 1.1.0.0 the start screen links to the support page, the product page
(`?ref=visual-stacked`) and the video.
Then: icon `logos/icons/stacked-column.png` (copy `tools/iconos/stacked-column.png`; SVG in `tools/iconos/stacked-column.svg`),
screenshot and infographic with `node scripts/screenshots.js`, the guide is generated from this entry by
`scripts/guides.js`, `node scripts/build.js`.

The infographic of the offer (`assets/infographic.png`) is generated from this entry by `tools/gen_infographic.py`:
correct the entry, not the image.

Price as Marimekko and Treemap (0.99 USD per user per month, 9.99 per year, no trial), from the SPEC (27-11-2026).
`youtube`: the product video, canonical form only (never a short link).

```js
  {
    id: "stacked-column",
    docs: "https://tinocallarisa-web.github.io/stacked-column/support.html",
    certified: false,
    screenshot: "/logos/screenshots/stacked-column.png?v=1",
    infographic: "/logos/screenshots/stacked-column-infographic.png?v=1",
    appSource: "https://marketplace.microsoft.com/en-us/product/tino_callarisa.stacked-column-tcviz?tab=Overview",
    youtube: "https://www.youtube.com/watch?v=Yvk0Zpzy7hc",
    guide: "/guides/stacked-column.html",
    name: "Stacked Column & Bar Chart by TCViz",
    icon: "/logos/icons/stacked-column.png",
    tagline: "Stacked, 100% and clustered columns and bars that always show the totals, with one stable Others and series lines.",
    seoTitle: "Stacked Column Chart for Power BI: Totals on 100% Stacked, Others, Series Lines | tcviz",
    seoDescription: "A Power BI stacked column and bar chart that always shows the totals — also on 100% stacked and small multiples — with one stable Others and series lines. Change in mix in Pro.",
    category: "Part-to-whole",
    price: 0.99,
    noTrial: true,
    version: "1.1.0.0",
    updated: "2026-12-18",
    downloads: 0,
    rating: 0,
    tags: ["Stacked column chart", "Stacked bar chart", "100% stacked", "Sales mix"],
    summary: "A stacked chart is supposed to say two things: how big each total is and what it is made of. A 100% stacked chart drops the first, small multiples drop the totals, and a long legend gets cut or dropped instead of added up. Stacked Column & Bar Chart by TCViz keeps both readings in every layout: the total on top of every stack, the real total dimmed above every 100% column, a net total when there are negative values, one stable Others for the smallest series, series lines between the stacks and labels written only where they fit. Pro adds small multiples with totals in every panel, the change in mix against another period, a baseline series and six style templates.",
    features: [
      { id: "F01", name: "Three layouts", desc: "Stacked, 100% stacked and Clustered, as columns or bars; Auto turns a date axis into columns and a text axis into bars.", free: true, pro: true },
      { id: "F02", name: "Totals always", desc: "On top of every stack, dimmed above every 100% column, and an optional group total under each cluster.", free: true, pro: true },
      { id: "F03", name: "Honest negatives", desc: "Negatives stack below zero with a net total marked \"net\"; in 100% stacked they are counted in a note.", free: true, pro: true },
      { id: "F04", name: "Stable Others", desc: "The largest series keep their name; the rest are added up in one Others, the same in every column and layout.", free: true, pro: true },
      { id: "F05", name: "Series lines", desc: "Lines between the stacks to follow a series; the series under the pointer fills its band.", free: true, pro: true },
      { id: "F06", name: "Labels that fit", desc: "Value, % of the column or both, only where they fit, never cut; a legend at the top or the series named at the end of the chart.", free: true, pro: true },
      { id: "F07", name: "Reference lines", desc: "A constant line in every layout and the average of the totals in Stacked.", free: true, pro: true },
      { id: "F08", name: "Conditional formatting (fx)", desc: "Rules that colour each segment by its result.", free: true, pro: true },
      { id: "F15", name: "Trend line and markers", desc: "In Stacked: a linear or moving-average trend of the totals, and markers on the totals.", free: true, pro: true },
      { id: "F16", name: "Hide zero values", desc: "No zero segments, and no columns that are zero in every panel, in every layout.", free: true, pro: true },
      { id: "F17", name: "Copy or paste format", desc: "Copy the fonts, sizes and chart settings of one Stacked Column & Bar Chart into another while you edit.", free: true, pro: true },
      { id: "F09", name: "Native interactions", desc: "Cross-filtering, highlight, bookmarks, drilldown, context menu, keyboard, high contrast, patterns.", free: true, pro: true },
      { id: "F10", name: "Number format and 12 languages", desc: "The number format of the measure, dynamic format strings included; Format pane and texts in 12 languages.", free: true, pro: true },
      { id: "F11", name: "Small multiples", desc: "One chart per value on a shared scale, with totals in every panel and the same Others.", free: false, pro: true },
      { id: "F12", name: "Change in mix", desc: "Share change in points (100%) or value change (Stacked) against another period, on every segment.", free: false, pro: true },
      { id: "F13", name: "Baseline series", desc: "Bring one series down to the axis to compare it column by column.", free: false, pro: true },
      { id: "F14", name: "Collection styles", desc: "Boardroom, Ledger, Editorial, Signal, Aurora and Terrace.", free: false, pro: true }
    ],
    dataRoles: [
      { role: "Axis", kind: "Grouping", required: true, desc: "The columns or bars: month, region, product." },
      { role: "Values", kind: "Measure", required: true, desc: "One measure, or up to 10 measures without a Legend." },
      { role: "Legend", kind: "Grouping", required: false, desc: "What each column is made of: channel, brand." },
      { role: "Compare with (Pro)", kind: "Measure", required: false, desc: "Last year: the change in mix." },
      { role: "Small multiples (Pro)", kind: "Grouping", required: false, desc: "One chart per value, shared scale." },
      { role: "Tooltips", kind: "Measure", required: false, desc: "Extra values in the tooltip." }
    ],
    quickStart: [
      "Install Stacked Column & Bar Chart by TCViz from Microsoft AppSource",
      "Drag month or region into Axis and the measure into Values",
      "Drag channel or brand into Legend: each column shows what it is made of",
      "Choose Stacked, 100% stacked or Clustered in Format → Chart"
    ],
    freemium: {
      free: "A complete stacked chart: Stacked, 100% stacked and Clustered as columns or bars, totals always (also on 100% stacked), net totals with negative values, a stable Others, series lines, labels that fit, a legend or series names at the end, reference lines, a trend line and markers on the totals, hide zero values, stack and category order, conditional formatting (fx), copy or paste format, Report theme and Classic styles, filtering, highlight, bookmarks, drilldown, keyboard, high contrast and 12 languages.",
      pro: [
        "Small multiples with totals",
        "Change in mix vs a prior period",
        "Stack order by change in mix",
        "Baseline series",
        "Six collection styles"
      ]
    },
    formattingPane: [
      { group: "Style", items: "Report theme, Classic; Boardroom, Ledger, Editorial, Signal, Aurora, Terrace (Pro); setup guide; copy or paste format" },
      { group: "Chart", items: "Layout, orientation, gap, stack order, category order, net or positive and negative totals, hide zero values" },
      { group: "Series", items: "Colours with fx, baseline series (Pro), show at most, group below %, Others label and colour, borders" },
      { group: "Data labels and totals", items: "Content, font, size, bold, colour, display units, decimals, hide below %; totals font, markers and Σ in Clustered" },
      { group: "Trend line", items: "Linear or moving average (2–24 columns); colour" },
      { group: "Series lines", items: "Auto, on or off; line colour" },
      { group: "Compare with (Pro)", items: "Show the change in mix; share (pp), value or both" },
      { group: "Reference lines", items: "Constant line with label; average of the totals; colour" },
      { group: "Axes and legend", items: "Fonts, gridlines, axis titles; legend or labels at the end, position" },
      { group: "Small multiples (Pro)", items: "Columns, gap, title font and alignment, panel background and border" },
      { group: "Accessibility", items: "High contrast, patterns, focus colour and width, minimum text size" }
    ],
    changelog: [
      ["1.1.0.0", "2026-12-18", "Trend line of the totals (linear or moving average) and markers on the totals in Stacked, hide zero values, and copy or paste format between Stacked Column & Bar Charts — all free. The start screen links to this page and the video."],
      ["1.0.0.0", "2026-12-03", "First release: stacked, 100% stacked and clustered columns or bars, totals in every layout, net totals with negative values, one stable Others, series lines, labels that fit and reference lines. Pro: small multiples with totals, change in mix against another period, baseline series and six collection styles."]
    ]
  },
```
