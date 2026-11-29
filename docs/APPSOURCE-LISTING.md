# AppSource Listing — Stacked Column & Bar Chart by TCViz 1.0.0.0

Copy ready to paste into Partner Center, English only. **Editing this file does not change the offer**: every field
is pasted by hand in Partner Center. The description is pasted as HTML (the code, tags visible, never copied from the
preview): `python C:\tcviz\utillaje\ficha_html.py "C:\tcviz\dev\StackedColumn" --copiar` writes
`docs/APPSOURCE-DESCRIPTION.html`.

Limits measured in Partner Center: *Search results summary* 100 characters, *Description* 5,000 characters including
the HTML tags (cut silently), *Certification notes* 2,500 counted with CRLF and **cleared on every resubmission**.

Rules for this listing: no comparison with other marketplace visuals by name; compare only with the native Power BI
stacked column chart, and only with limits verified in Microsoft Learn or the Fabric community (100% stacked without
total, no total labels in small multiples, series cut at the top 60 — `utillaje/notas/stacked-column-investigacion.md`
§2.2). Our own Bar Chart with Variation % and Marimekko are cited on purpose (SPEC §9: the listings point at each
other). No superlatives that cannot be proven. "Power BI" with capitals. "Dynamic format strings" and "conditional
formatting (fx)" written as such: OKviz looks for them. Never mention the organisation licence here (policy 100.4).
Left out on purpose because the code does not do it or it is not tested in Desktop: format on the canvas (declared,
not tested), hiding zero values, a scale per panel in small multiples, extra measures in the label, plan or prior year
per bar, variation between columns.

---

## Offer name

```
Stacked Column & Bar Chart by TCViz
```

## Search results summary (max 100)

```
Stacked, 100% and clustered columns and bars with totals always, a stable Others and series lines.
```

## Keywords (3)

```
stacked column chart
100% stacked chart
sales mix
```

- `stacked column chart` — the name of the type: whoever types it wants one, and the offer has to be found by it
  even though the native visual and many offers compete for it. Its sibling `stacked bar chart` is covered by the
  offer name.
- `100% stacked chart` — the problem: the native 100% stacked chart has no total, and that is the first thing this
  visual fixes. Whoever searches it is already building one.
- `sales mix` — the question the chart answers ("what is each total made of, how does the mix change") and the Pro
  reading (change in mix). Not `product mix`: Treemap uses it, and the two offers should not compete.
  Inferred, no volume data: check Search Console and the offer's page views at six weeks.

## Description

```
A stacked chart is supposed to say two things at once: how big each total is, and what it is made of. Switch the native chart to 100% stacked and the totals disappear. Split it into small multiples and the total labels are disabled. Give it more than 60 series and it keeps the first 60 and drops the rest instead of adding them up.

Stacked Column & Bar Chart by TCViz keeps both readings in every layout. It works like a native Power BI visual — cross-filtering, highlight, bookmarks, tooltips — and always shows the totals: on top of every stack, dimmed above every 100% column, and net when there are negative values.

BEST FOR
• Monthly reviews: sales or volume by month, split by channel, brand or region
• Mix analysis: how the share of each brand or segment moves from one period to the next
• Many series: dozens of products or customers, the smallest added up in one Others
• Stock or margin changes with positive and negative values

READ WHAT EACH TOTAL IS MADE OF
• Three layouts — Stacked, 100% stacked and Clustered — as columns or bars; Auto draws a date axis as columns and a text axis as bars
• Totals always: on top of every stack, the real total above every 100% column, an optional group total under each cluster
• Negative values stacked below zero with a net total marked "net"; in 100% stacked they are left out and counted in a note, never hidden
• One stable Others: the largest series keep their name (8 by default) and the rest are added up, the same set in every column and layout; its tooltip lists its five largest members
• Series lines between the stacks, to follow a series from one column to the next
• Labels with value, % of the column or both, written only where they fit, never cut with "…"
• A legend at the top, or the series named at the end of the chart
• Reference lines: a target in every layout (a % in 100% stacked) and the average of the totals in Stacked

PRO
• Small multiples: one chart per channel or region on a shared scale, with totals in every panel and the same Others
• Change in mix against another period: each series' change in points of share at 100%, or in value when stacked; "new" and "gone"; plain text when share and value move in opposite directions
• Stack order by change in mix
• Baseline series: bring one series down to the axis to compare it column by column
• Six collection style templates: Boardroom, Ledger, Editorial, Signal, Aurora and Terrace

FREE AND PRO
The free version is a complete, correct stacked chart with the same data limits as Pro: the three layouts, totals, negatives, Others, series lines, labels, reference lines and conditional formatting (fx): rules that colour each segment by its result. Pro adds the reading of how the mix changed. Turn on a Pro feature while editing without a licence and it is drawn working, on your own data, under a "Pro preview" watermark that names it; reading view shows the free chart.

WORKS LIKE A NATIVE VISUAL
• Click a segment, a total, a legend item or Others to filter the page; Ctrl+click for several; highlight from other visuals; bookmarks; drilldown; report page tooltips
• The number format of the measure, dynamic format strings included, so labels match the rest of your report
• Text that shrinks with the visual; Format pane and texts in 12 languages
• Report theme and Classic styles, a setup guide and a start screen

ACCESSIBILITY
Keyboard navigation with a single tab stop, screen-reader descriptions for every segment, high contrast with outlined segments, patterns to tell series apart without colour, labels in black or white for contrast and a minimum text size.

PRIVACY
The visual makes no network requests and declares no privileges, so Power BI does not let it send anything anywhere. Everything is computed inside your report.

GETTING STARTED
You need a category or date field and a measure; for the mix, a second field such as channel or brand.
1. Axis: the columns — month, region, product.
2. Values: sales, volume or units.
3. Legend: what each column is made of — channel, brand, segment. With Pro, add last year to Compare with.

Asking "are we on plan?" rather than "what is each total made of?": Bar Chart with Variation %, also by TCViz, answers that one. Columns as wide as each segment: Marimekko & Mekko Chart by TCViz.

Documentation, FAQ and Tips & Hints: https://tinocallarisa-web.github.io/stacked-column/support.html
Support: support@tcviz.com
```

## Plan

| Field | Value |
|---|---|
| Plan ID | **`stacked-column-pro`** (exactly this: the code accepts it and any other paid plan of this offer, `PLAN_IDS` / `OFFER_PREFIX` in `src/visual.ts`) |
| Plan name | Stacked Column Pro |
| Price | 0.99 USD per user per month, 9.99 USD per user per year, as Marimekko and Treemap (SPEC 27-11-2026; round local prices with `utillaje/redondear_precios.py`) |
| Trial | None, as Marimekko, Treemap, Radar and Box & Whisker |
| Plan description | see below (pasted into a rich editor that drops bold: lines start with an emoji) |

```
⭐ Pro adds small multiples with totals in every panel and the same Others
📈 The change in mix against another period: points of share at 100%, value when stacked
🏷️ Stack order by change in mix and a baseline series
✅ Six collection style templates, and everything in the free version
```

## Offer setup

| Field | Value |
|---|---|
| Offer ID | `stacked-column-tcviz` (the code expects `tino_callarisa.stacked-column-tcviz.<plan>`) |
| Offer alias | `stacked-column-by-tcviz` (internal to Partner Center, buyers do not see it; 3-50 lowercase letters, numbers, hyphens and underscores) |
| Categories | Part-to-whole; Comparison |
| Industries | Retail; Financial services |
| Video | **Not recorded yet.** Paste only the canonical form `https://www.youtube.com/watch?v=<id>` — no shortener, no `/shorts/`, no `/embed/` (policy 100.3.3.3). Then put it in `VIDEO` of `tools/gen_docs.py` and regenerate; linking it from the start screen means `URL_VIDEO` in `src/visual.ts` and a new build. |
| Support / documentation | https://tinocallarisa-web.github.io/stacked-column/support.html |
| Privacy | https://tinocallarisa-web.github.io/stacked-column/privacy.html |
| Terms (EULA) | https://tinocallarisa-web.github.io/stacked-column/terms.html |
| Logo | `assets/logo_300x300.png` |
| Screenshots | `assets/Screenshot_1.png` … `Screenshot_5.png` (1366x768) |
| Infographics | `assets/infographic.png`, `assets/infographic-pro.png` |
| Certification notes | `docs/CERTIFICATION-NOTES-SHORT.txt` |
| Sample .pbix | built with the **production** package only, with this visual only, no `_test` |
