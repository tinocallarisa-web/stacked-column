# Stacked Column & Bar Chart by TCViz — Tips & Hints (1.1.0.0)

Stacked, 100% stacked and clustered columns and bars that answer one question: what is each total made of, and how
does the mix change? The totals are always there, the smallest series are added up in one stable Others, and labels
are written only where they fit. This page is the short version of everything worth knowing.
Full documentation, with search: <https://tinocallarisa-web.github.io/stacked-column/support.html>

## Quick start

1. Axis: the columns — month, region, product.
2. Values: sales, volume or units.
3. Legend: what each column is made of — channel, brand, segment.
4. Format → Chart → Layout: Stacked, 100% stacked or Clustered.

The most common surprise: a series you expected is inside Others. Only the 8 largest series keep their name, each
with at least 2% of the total. Raise Format → Series → Show at most, or lower Group below %.

## Field wells

| Well | Limit | What it does |
|---|---|---|
| Axis | 1 field | The columns or bars. A date field draws columns, a text field draws bars (Orientation Auto). A hierarchy gives drilldown. |
| Legend | 1 field | What each column is made of. One series per value; the smallest go into Others. |
| Values | 1 measure with a Legend, up to 10 without | Several measures without a Legend are one series each. |
| Compare with (Pro) | 1 measure | The same measure for another period: the change in mix. |
| Small multiples (Pro) | 1 field | One chart per value, on a shared scale, with totals in every panel. |
| Tooltips | up to 10 | Extra values in the tooltip; report page tooltips work too. |

Rows: blocks of 30,000 combinations of axis, legend and panel; the visual asks for up to 20 more blocks while Power BI
has more. A warning icon and a note say when rows were left out.

## Reading it

- Stacked answers "how big is each total and what is it made of". 100% stacked answers "how does the mix change".
  Clustered puts the series of each column side by side.
- The total is on top of every stack. In 100% stacked it is the real total, dimmed: the height no longer tells you
  how big a column is, the number does.
- With negative values, positives stack up and negatives stack down from zero; the total is the net total and says
  "net" (or the two totals: Chart → Total shows). In 100% stacked, negatives cannot be a share: they are left out
  and counted in a note under the chart.
- Others is grey and hatched, always at the end of the stack, and the same set in every column, panel and layout.
  Its tooltip lists its five largest members.
- The largest series sits at the base by default; each series keeps its colour whatever the layout or order.

## Format pane

- Style template — Report theme or Classic (free), or Boardroom, Ledger, Editorial, Signal, Aurora, Terrace (Pro).
  The setup guide can be turned back on here. Copy or paste format copies this visual's format into another one.
- Chart — layout, orientation, gap between groups, stack order (total, model, name, change in mix in Pro), category
  order (axis, total, name), net or positive and negative totals, Hide zero values.
- Series — colour per series, Segment color (fx), Baseline series (Pro), Show at most, Group below %, Others label
  and colour, segment borders.
- Data labels — content (value, % of column, both), font, size, colour (empty = black or white for contrast),
  display units, decimals of the %, hide below % of the column.
- Totals (with Markers on the totals and the Σ group total in Clustered), Series lines, Compare with, Reference lines, Trend line, Value axis, Category axis,
  Legend, Small multiples, Accessibility, Background.

## Free features worth turning on

- Series lines (Format → Series lines → On): follow a series from column to column. On by default in 100% stacked
  with a date axis and up to 24 columns; not available in Clustered.
- Labels at the end (Format → Legend → Show series as): each series named at the end of the last column with its
  share. If they do not fit, the legend comes back (with Legend → Show on).
- Reference lines: a constant line in every layout — the field is Value (%) in 100% stacked and Value in the
  others — and the average of the totals in Stacked.
- Conditional formatting (fx) on Series → Segment color: rules that colour each segment by its result; Others stays
  grey.
- Clustered group total: Totals → Group total in Clustered writes Σ under each group.
- Trend line (Format → Trend line, Stacked): Linear for "up or down over the period?", Moving average (3 columns by
  default) to smooth a monthly total. One line per panel in small multiples.
- Markers on the totals (Totals → Markers): a circle, square or diamond at the net total of every stack (Stacked), good with the trend line.
- Hide zero values (Chart): no zero segments, no labels of 0, no columns that are zero in every panel.
- Copy or paste format (Style template): copy the format of one chart and paste it into the other stacked charts of
  the report, while you edit; Apply replaces the current look. Series colours, Layout, Total shows, the Others grouping, display
  units, the constant line value, Compare with, Accessibility, data, texts and fx rules are not copied.

## Pro

- Small multiples: one chart per value, the same Others, order and colours, totals in every panel, the value axis only on the first column of panels (bars: on the bottom row).
- Compare with: in 100% stacked each segment shows its change in points of share; in Stacked, its change in value
  (Compare with → Change shown). "new" and "gone" for series that appear or disappear. When share and value move in
  opposite directions the label says both, as plain text: "share −0.1 pp · value +2%".
- Stack order by change in mix: the series that gained share at the base.
- Baseline series: type a series name in Series → Baseline series; it moves to the axis and the rest are dimmed.
  Without a name, hovering a series in the legend previews it (nothing is saved).
- Six collection styles.

## Interaction

- Click a segment to filter the page; a total selects its whole column; a legend item or an end label selects the
  series. Ctrl+click adds; click the background to clear.
- Others carries all its members. Above 1,000 rows the selection stays inside the visual, with a note, so the
  report never breaks.
- Highlight from other visuals, bookmarks, drilldown, right-click context menu.
- Keyboard: Tab into the chart, ←/→ columns, ↑/↓ segments, Enter selects, Ctrl+Enter adds, Shift+F10 menu, Esc clears.

## Good to know

- Text shrinks with the visual. As it gets smaller, segment labels go first, then the legend and the series lines;
  the totals stay to the end, and in the smallest sizes only the first, last and largest totals remain.
- Clustered needs a Legend or several measures; a note says so.
- If several stacked measures have different formats, a note suggests Clustered.
- A date axis shows months as "Jan 2026", or the format of the column. Numbers use the format of the measure,
  dynamic format strings included; a measure without a format gets separators and short totals (1.95M).
- Asking "are we on plan?" rather than "what is each total made of?": that is Bar Chart with Variation %, also by
  TCViz. Columns as wide as each segment: Marimekko & Mekko Chart by TCViz.

## Free and Pro

Free is a complete, correct stacked chart with the same data limits as Pro. Pro adds small multiples, the change in
mix, stack order by change in mix, the baseline series and six styles. Without a licence, Pro features are drawn
working under a "Pro preview" watermark while you edit (small multiples: first 4 panels); reading view shows the
free chart. Pro is sold per user on Microsoft AppSource; there is no activation key.

## Privacy

No network requests (`"privileges": []`), no telemetry, no browser storage. Everything is computed inside your report.

Support: support@tcviz.com
