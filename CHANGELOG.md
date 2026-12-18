# Changelog — Stacked Column & Bar Chart by TCViz

## 1.1.0.0 — trend line, markers, hide zeros and copy format (December 2026)
- Trend line of the totals in Stacked: linear (least squares) or a moving average of 2 to 24 columns, with its own colour; one per panel in small multiples. Free.
- Markers on the totals in Stacked: circle, square or diamond, 2 to 16 px, in the colour of the totals. Free.
- Hide zero values: segments that are zero are not drawn and a column that is zero in every panel is left out, in every layout. Free.
- Copy or paste format (Format → Style template): copy the fonts, sizes, the colours of totals, labels, axes, Others and lines, and the chart settings of this visual and paste them into another Stacked Column & Bar Chart, while you edit. Not copied: series colours, Layout, Total shows, Show at most and Group below %, display units, the constant line value, Compare with, Accessibility, data, texts, fx rules and Power BI's General tab. Free.
- The setup guide steps aside while the copy or paste format panel is open.
- The start screen links to the product page and the video.
- Hide zero values is applied before the column limit, so the note "Showing n of m columns" counts only the columns that remain.

## 1.0.0.0 — first release (3 December 2026)
- Three layouts — Stacked, 100% stacked and Clustered — as columns or bars; Orientation Auto draws a date axis as columns and a text axis as bars.
- Totals always: on top of every stack, the real total dimmed above every 100% column, and an optional group total (Σ) under each cluster.
- Negative values stacked below zero, with a net total marked "net" or the positive and negative totals; in 100% stacked, negatives are left out and counted in a note.
- Others: the largest series keep their name (8 by default, each with at least 2% of the total) and the rest are added up in one grey, hatched Others, the same in every layout and column; its tooltip lists its five largest members.
- Series lines between stacks, with the band of the series under the pointer.
- Data labels with value, % of the column or both, written only where they fit; series names at the end of the chart or a legend.
- Reference lines: a constant line in every layout and the average of the totals in Stacked.
- Stack order and category order; conditional formatting (fx) on the segment colour; Report theme and Classic styles.
- Cross-filtering, highlight, bookmarks, drilldown, context menu, report page tooltips, keyboard navigation, screen-reader descriptions, high contrast and patterns.
- Number format of the measure, dynamic format strings included; text that shrinks with the visual; 12 languages.
- Pro: small multiples with totals in every panel, the change in mix against another period, stack order by change in mix, a baseline series and six collection style templates.
