# -*- coding: utf-8 -*-
"""Páginas publicadas (docs/) de Stacked Column & Bar Chart by TCViz (armazón de Treemap / Word Cloud).

Estilo, cabecera y buscador: los de Word Cloud (certificado), como Treemap y Donut. El contenido describe lo que
hace el código (capabilities.json, src/visual.ts, src/model.ts, stringResources/en-US) a 28-11-2026; si cambia una
función, cambiarla aquí y regenerar:   python tools/gen_docs.py
Para OKviz: "conditional formatting (fx)" y "dynamic format strings" van escritos tal cual (general.formatString
declarado en capabilities.json y leído por fila en visual.ts).
Fuera a propósito (no implementado o sin probar en Desktop): formato sobre el lienzo (on-object), ocultar ceros,
escala por panel en small multiples, Label values, plan/AA por barra, variación entre columnas.
"""
import io, json, os, re, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WC = r"C:\tcviz\dev\WordCloud\docs"
NAME = "Stacked Column & Bar Chart by TCViz"
BASE = "https://tinocallarisa-web.github.io/stacked-column/"
REPO = "https://github.com/tinocallarisa-web/stacked-column"
VERSION = json.load(io.open(os.path.join(ROOT, "pbiviz.json"), encoding="utf-8"))["visual"]["version"]
FECHA = "18 December 2026"
# Vídeo de producto (29-11-2026). Solo vale la forma canónica https://www.youtube.com/watch?v=<id> (política 100.3.3.3).
VIDEO = "https://www.youtube.com/watch?v=Yvk0Zpzy7hc"

plantilla = io.open(os.path.join(WC, "privacy.html"), encoding="utf-8").read()
HEAD = plantilla[:plantilla.index("<body>")]
HEADER = plantilla[plantilla.index("<header>"):plantilla.index("</header>") + len("</header>")]
sup = io.open(os.path.join(WC, "support.html"), encoding="utf-8").read()
# El script del buscador (no el último: desde el 14-12 el último es el de GoatCounter).
SCRIPT = next(m.group(0) for m in re.finditer(r"<script>.*?</script>", sup, re.S) if "docsearch" in m.group(0))
E = html.escape


def page(title, sub, body, nav="", search=False):
    head = HEAD.replace("Privacy Policy – Word Cloud by TCViz", f"{title} – {E(NAME)}")
    hdr = HEADER.replace("Word Cloud by TCViz", E(NAME)).replace(">Privacy Policy<", f">{E(sub)}<")
    sb = ""
    if search:
        sb = '''<div class="searchbar">
  <div class="searchbox">
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"
         stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
    <input id="docsearch" type="search" placeholder="Search the documentation — try &quot;Others&quot;, &quot;total&quot;, &quot;negative&quot;…"
           autocomplete="off" aria-label="Search the documentation">
    <button id="searchclear" type="button" aria-label="Clear search" hidden>&times;</button>
  </div>
  <div id="searchstatus" class="search-status" role="status" aria-live="polite"></div>
</div>
'''
    foot = f'''<footer>
  <div style="margin-bottom:10px;">
    <a href="{BASE}support.html">Documentation</a>
    <a href="{BASE}privacy.html">Privacy Policy</a>
    <a href="{BASE}terms.html">Terms of Use</a>
    <a href="{BASE}changelog.html">Changelog</a>
    <a href="{REPO}/discussions" target="_blank">Discussions</a>
    <a href="{REPO}" target="_blank">GitHub</a>
    <a href="https://tcviz.com" target="_blank">tcviz.com</a>
  </div>
  <p>© 2026 TCViz · {E(NAME)} · <a href="mailto:support@tcviz.com">support@tcviz.com</a></p>
</footer>
'''
    # Solo en support.html (14-12-2026): enlace a la ficha de tcviz.com y contador GoatCounter sin cookies.
    ficha = ('<p class="tcviz-product-link" style="margin:12px auto;max-width:960px;padding:10px 14px;border:1px solid #d0d7de;border-radius:8px;font-size:15px">'
             'Prices, free vs Pro and licensing: <a href="https://tcviz.com/product/stacked-column/">product page on tcviz.com</a></p>\n\n') if search else ""
    goat = ('\n<p style="text-align:center;font-size:12px;color:#6b7280;margin:16px 0">This page counts visits with GoatCounter (no cookies, no personal data). The visual itself collects nothing.</p>'
            '\n<script data-goatcounter="https://tcviz.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>') if search else ""
    return (head + "<body>\n" + hdr + "\n" + ficha + nav + sb + body + foot + (SCRIPT if search else "") + goat + "\n</body>\n</html>\n")


# ── Datos comunes (contrastados con capabilities.json, src/visual.ts y src/model.ts, 28-11-2026) ─────────────────

FIELDS = [
    ("Axis", "Grouping", "Yes, 1 field", "The columns (or bars): month, region, product. With Orientation on Auto, a date field draws columns and a text field draws bars. A hierarchy gives drilldown."),
    ("Legend", "Grouping", "No, 1 field", "What each column is made of: channel, brand, segment. One series per value; the series beyond <em>Show at most</em> are added up in Others."),
    ("Values", "Measure", "Yes", "One measure with a Legend, or up to 10 measures without a Legend (one series per measure)."),
    ("Compare with", "Measure", "No — Pro, 1 measure", "The same measure for another period, for example last year: the change in mix on every segment."),
    ("Small multiples", "Grouping", "No — Pro, 1 field", "One chart per value — channel, region, year — on a shared scale, with totals in every panel."),
    ("Tooltips", "Measure", "No, up to 10", "Extra values in the tooltip. Report page tooltips work too."),
]

FREE_PRO = [
    ("Three layouts — Stacked, 100% stacked and Clustered — as columns or bars (Auto: a date axis draws columns, a text axis draws bars); switching layout keeps colours, order, Others and the selection", "✓", "✓"),
    ("Totals always: on top of every stack; the real total, dimmed, above every 100% column; an optional group total (Σ) under each cluster", "✓", "✓"),
    ("Negative values stacked below zero, with a net total marked \"net\" or the positive and negative totals; in 100% stacked, negatives are left out and counted in a note under the chart", "✓", "✓"),
    ("Others: the largest series keep their name (8 by default, each with at least 2% of the total) and the rest are added up in one grey, hatched Others — the same set in every layout and column; its tooltip lists its five largest members", "✓", "✓"),
    ("Series lines between stacks (on by default in 100% stacked with a date axis, up to 24 columns); the series under the pointer fills its band", "✓", "✓"),
    ("Data labels: value, % of the column or both, written only where they fit — never cut with \"…\" — in black or white for contrast; hide below a % of the column", "✓", "✓"),
    ("A legend (top by default; bottom or right) that wraps and ends in \"+n more\", or the series names at the end of the last column (or above the first bar)", "✓", "✓"),
    ("Reference lines: a constant line in every layout (a % in 100% stacked) and the average of the totals in Stacked", "✓", "✓"),
    ("Stack order by total, model order or name; category order by axis, total or name; each series keeps its colour", "✓", "✓"),
    ("Conditional formatting (fx): rules that colour each segment by its result", "✓", "✓"),
    ("Trend line of the totals in Stacked: linear or a moving average of 2 to 24 columns; one per panel in small multiples", "✓", "✓"),
    ("Markers on the net total of every stack in Stacked: circle, square or diamond", "✓", "✓"),
    ("Hide zero values: no zero segments, and no columns that are zero in every panel, in every layout", "✓", "✓"),
    ("Copy or paste format: copy the fonts, sizes, colours of totals, labels, axes and lines and the chart settings of one Stacked Column & Bar Chart into another while you edit (series colours and Layout are not copied)", "✓", "✓"),
    ("Value and category axes with titles, fonts and gridlines; Report theme and Classic styles; setup guide; start screen", "✓", "✓"),
    ("Cross-filtering by segment, whole column, legend item or Others; highlight; bookmarks; drilldown; context menu; report page tooltips; keyboard navigation; screen-reader descriptions; high contrast; patterns", "✓", "✓"),
    ("Number format of the measure, dynamic format strings included, so labels match the rest of your report; text that shrinks with the visual; 12 languages", "✓", "✓"),
    ("Small multiples: one chart per value on a shared scale, with the same Others, order and colours, and totals in every panel", "—", "✓"),
    ("Change in mix against another period (Compare with): share change in points in 100% stacked, value change in Stacked, or both; \"new\" and \"gone\"; plain text when share and value move in opposite directions", "—", "✓"),
    ("Stack order by change in mix", "—", "✓"),
    ("Baseline series: bring one series down to the axis and dim the rest; preview any series by hovering it in the legend", "—", "✓"),
    ("Six collection style templates: Boardroom, Ledger, Editorial, Signal, Aurora, Terrace", "—", "✓"),
]

FORMAT = [
    ("Style template", "Report theme or Classic (free), or one of the six collection styles (Pro). Setup guide: turn it back on to see the guide again. Copy or paste format: opens a panel, while you edit, to copy this visual's format or paste one copied from another Stacked Column & Bar Chart (series colours and Layout are not copied)."),
    ("Chart", "Layout: Stacked, 100% stacked or Clustered. Orientation: Auto (dates: columns, text: bars), Columns or Bars. Gap between groups. Stack order: by total (largest at the base), model order, by name, or by change in mix (Pro). Category order: axis order, by total or by name. Total shows: Net or Positive and negative. Hide zero values."),
    ("Series", "Colour of each series; Segment color (fx) for conditional formatting; Baseline series (Pro) — type the name of a series — and Preview the baseline on legend hover (Pro); Show at most (series with a name, 8 by default, up to 60); Group below % (2 by default); Others label and colour; segment border colour and width."),
    ("Data labels", "Show; content: Auto (Stacked: value, 100%: %), Value, % of column, or Value and %; font, size, bold and colour (empty = black or white, whichever reads); display units; decimals of the %; hide below % of the column (3 by default)."),
    ("Totals", "Show; font, size, bold and colour; group total in Clustered (off by default); Markers on the totals (Stacked), Marker shape (circle, square or diamond) and Marker size."),
    ("Series lines", "Show: Auto (100% stacked with dates, up to 24 columns), On or Off; line colour. Not available in Clustered."),
    ("Compare with", "Show the change in mix (Pro); change shown: Auto (100%: pp, Stacked: value), Share (pp), Value or Both."),
    ("Reference lines", "Constant line with its value and label — the field is called Value (%) in 100% stacked and Value in the other layouts; Average of the totals (Stacked); line colour."),
    ("Trend line", "Trend of the totals (Stacked); Type: Linear or Moving average; Moving average: columns (3 by default, 2 to 24); line colour (empty = automatic)."),
    ("Value axis", "Show; font, size, bold and colour; gridlines; axis title and its text (empty = the measure name)."),
    ("Category axis", "Show; font, size, bold and colour; axis title and its text (empty = the field name)."),
    ("Legend", "Show; Show series as: Legend, Labels at the end, Both, or Auto (end labels when there is room); position top, bottom or right; % of the column on the end labels; font, size, bold and colour, also used by the end labels."),
    ("Small multiples", "Columns (0 = automatic); space between panels; title font, size, colour, bold and alignment; panel background; panel border and its colour."),
    ("Accessibility", "High contrast: automatic (Windows setting) or on; pattern on Others; patterns on series, to tell them apart without colour; keyboard focus colour and width; minimum text size."),
    ("Background", "Colour of the whole visual."),
]

FAQ = [
    ("Why does a 100% stacked column show a number on top?",
     "<p>That is the real total of the column, dimmed. In a 100% chart every column is the same height, so the height no longer tells you "
     "how big each column is; the total above it does. Turn totals off in <strong>Format → Totals</strong>.</p>"),
    ("How are negative values drawn?",
     "<p>In Stacked and Clustered, positive segments stack up from zero and negative segments stack down. The total of a column with any "
     "negative value is its net total, marked \"net\", with two small ticks at its height. <strong>Format → Chart → Total shows → Positive and "
     "negative</strong> writes the two totals instead. A 100% chart cannot show a share of a net total, so in 100% stacked the negative values "
     "are not drawn and a note under the chart counts them: \"Excluded: 31 negative values (−432K)\".</p>"),
    ("What is Others, and how is it chosen?",
     "<p>The series with the largest totals in the whole visual keep their name — 8 by default (<strong>Show at most</strong>), each with at least "
     "2% of the total (<strong>Group below %</strong>). The rest are added up in one grey, hatched Others, always at the end of the stack. It is "
     "the same set in every column, panel and layout, so its colour and place never move. If only one series would go into Others, it keeps its "
     "name instead. Its tooltip lists its five largest members and how many more there are.</p>"),
    ("What happens when I click Others?",
     "<p>Others carries every row inside it, so the rest of the page filters to all its members. Above 1,000 rows the selection is shown only "
     "inside the visual, with a note (\"Too many rows to filter other visuals\"), so a large Others never breaks the report.</p>"),
    ("What are the series lines?",
     "<p>Thin lines that join the edges of each segment with the same segment in the next column, so you can follow a series across the chart. "
     "On Auto they appear in 100% stacked with a date axis and up to 24 columns; turn them on or off in <strong>Format → Series lines</strong>. "
     "Hover a segment, an end label or a legend item and the band of that series fills between the columns. They are not available in "
     "Clustered, and they step aside in small visuals.</p>"),
    ("Why is a segment without a label?",
     "<p>A label is written only if it fits inside its segment: the full label, or else the shorter part, or else nothing. Labels are never cut "
     "with \"…\" and never drawn outside the stack. Segments below 3% of their column get no label (<strong>Hide below % of the column</strong>). "
     "The tooltip always gives the value, the % of the column and the column total.</p>"),
    ("How do I put the series names next to the chart instead of a legend?",
     "<p><strong>Format → Legend → Show series as → Labels at the end</strong>: each series is named at the end of the last column (above the "
     "first bar in a bar chart) with its % of that column. If they do not all fit, the legend comes back (with Legend → Show on), so no series is left unnamed. "
     "<strong>Both</strong> shows legend and labels; <strong>Auto</strong> uses end labels when there are up to 8 named series and room. They use "
     "the font of the Legend card. Clustered and small multiples use the legend.</p>"),
    ("Can I stack several measures?",
     "<p>Yes: leave Legend empty and add up to 10 measures to <strong>Values</strong>; each measure is a series. If the measures have different "
     "formats, a note suggests Clustered, which compares them better than a stack.</p>"),
    ("How do I show the change in mix against last year?",
     "<p>Add the same measure for the prior period to <strong>Compare with</strong> (Pro) — for example with SAMEPERIODLASTYEAR. In 100% stacked "
     "every segment shows its change in share, in percentage points; in Stacked, its change in value (<strong>Format → Compare with → Change "
     "shown</strong>). Series with no prior value say \"new\"; series that only exist in the prior period say \"gone\". When share and value move in "
     "opposite directions the label says both, as plain text: \"share −0.1 pp · value +2%\". <strong>Chart → Stack order → By change in mix</strong> "
     "orders the stack by the change over the whole period.</p>"),
    ("What is the baseline series?",
     "<p>Type the name of a series in <strong>Format → Series → Baseline series</strong> (Pro): it moves down to the axis in every column and the "
     "other series are dimmed, so you can compare it column by column against a common base. The totals do not change. Without a name, hovering a "
     "series in the legend previews it as the baseline while the pointer is there (not in Clustered); nothing is saved.</p>"),
    ("Why does Clustered say it needs a Legend?",
     "<p>Clustered puts the series of each column side by side, so it needs more than one series: a field in Legend, or several measures in "
     "Values.</p>"),
    ("How do I add a trend line?",
     "<p><strong>Format → Trend line → Trend of the totals (Stacked)</strong>. <strong>Linear</strong> fits a straight line to the totals (least "
     "squares); <strong>Moving average</strong> follows the average of the last columns — 3 by default, set it in <strong>Moving average: "
     "columns</strong>, so the line starts at the third column. It follows the net total, so negative values pull it down. In small multiples "
     "each panel gets its own line. It is drawn only in Stacked: in 100% stacked every column is 100%, and Clustered has no single total. "
     "With Hide zero values on, a column left out is left out of the trend too.</p>"),
    ("What does Hide zero values do?",
     "<p><strong>Format → Chart → Hide zero values</strong> leaves out the segments whose value is zero, and the columns that are zero in every "
     "panel, so a series that sold nothing in a month does not get a label or a tooltip of 0.</p>"),
    ("How do I copy the format of one chart to another?",
     "<p>While you edit, turn on <strong>Format → Style template → Copy or paste format</strong>. A panel opens over the visual: <strong>Copy this "
     "format</strong> puts the fonts, sizes, the colours of totals, labels, axes, Others and lines, and the chart settings on the clipboard as text. "
     "In the other Stacked Column &amp; Bar Chart, open the same panel, paste the text and choose <strong>Apply</strong>: it replaces the current look. "
     "Not copied: series colours, Layout, Total shows, Show at most and Group below %, display units, the constant line value, Compare with, "
     "Accessibility, the data, texts, fx rules and Power BI's General tab. Theme colours are pasted as fixed colours. The panel never shows in "
     "reading view.</p>"),
    ("Can I use conditional formatting (fx)?",
     "<p>Yes: <strong>Format → Series → Segment color (fx)</strong>. Rules, gradients and field values colour each segment by its result; "
     "Others stays grey. A fixed colour there paints every named segment.</p>"),
    ("How many rows can it use?",
     "<p>Power BI sends up to 30,000 combinations of axis, legend and panel at a time, and the visual asks for further blocks while Power BI has "
     "more, up to 20 more blocks. If rows are left out, a warning icon in the visual header and a note under the chart say so. If a column is "
     "too narrow to draw, the chart says how many columns it shows.</p>"),
    ("What is the \"Pro preview\" watermark?",
     "<p>While you edit a report without a licence, the Pro features you turn on are drawn working under a watermark that names them, and Power BI "
     "shows its licence notice; small multiples show their first 4 panels. Reading view shows the free chart, with a note naming the Pro features "
     "it leaves out. Where Power BI provides no licence information (for example when you are not signed in to Power BI Desktop), the free chart "
     "is shown.</p>"),
    ("How do I get Pro?",
     "<p>On the visual's Microsoft AppSource page, choose <strong>Buy now</strong> (not Install free). Licences are per user and managed by "
     "Microsoft; restart Power BI Desktop after the licence is assigned. See <a href=\"https://tcviz.com/licensing.html\">tcviz.com/licensing</a>.</p>"),
    ("How are numbers and dates formatted?",
     "<p>With the number format of the measure from the model, <strong>dynamic format strings</strong> included, in the report's language. A "
     "measure with no format gets thousands separators and short totals (1.95M). A date axis shows months as \"Jan 2026\", or the format of the "
     "column.</p>"),
    ("Is my data sent anywhere?",
     "<p>No. The visual makes no network requests and stores nothing outside your report. The links on the start screen open only when you click "
     "them, through Power BI.</p>"),
]

TROUBLE = [
    ("The visual shows the start screen", "Add a field to Axis and a measure to Values. Add a field to Legend to see what each column is made of."),
    ("Every column is 100% and there is one colour", "100% stacked needs a Legend (or several measures): add a field to Legend."),
    ("A series I expected is inside Others", "Raise Format → Series → Show at most, or lower Group below %."),
    ("No series lines", "They are on by default only in 100% stacked with a date axis and up to 24 columns; set Series lines → Show to On. They are not available in Clustered and step aside in small visuals."),
    ("The change in mix does not show", "Compare with is Pro and needs a measure in the Compare with well; check Format → Compare with → Show the change in mix."),
    ("No trend line", "It is drawn only in Stacked, with at least 2 columns, and with a moving average only when there are at least as many columns as its period (per panel)."),
    ("The constant line sits on zero", "In Stacked and Clustered its value is in the units of the measure; in 100% stacked it is a percent. The field name says which (Value or Value (%))."),
    ("Clicks do not filter", "The report author has turned interactions off, or the visual is in format mode."),
]


def table(headers, rows):
    th = "".join(f"<th>{E(h)}</th>" for h in headers)
    trs = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    return f"<table><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table>"


READ_SVG = '''<svg viewBox="0 0 660 250" role="img" aria-label="Annotated stacked chart: total on top, segment label, Others, series lines and the dimmed total of a 100% column" style="width:100%;max-width:660px;display:block;margin:0 auto">
  <defs><pattern id="oth" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#C8C6C4"/><line x1="0" y1="0" x2="0" y2="6" stroke="#FFFFFF" stroke-width="2"/></pattern></defs>
  <g font-family="Segoe UI, sans-serif" font-size="12" fill="#535146">
    <line x1="20" y1="220" x2="300" y2="220" stroke="#8A8886"/>
    <g stroke="#FFFFFF" stroke-width="1">
      <rect x="40" y="140" width="60" height="80" fill="#2B6CB0"/><rect x="40" y="100" width="60" height="40" fill="#3E9C5B"/><rect x="40" y="80" width="60" height="20" fill="url(#oth)"/>
      <rect x="140" y="110" width="60" height="110" fill="#2B6CB0"/><rect x="140" y="62" width="60" height="48" fill="#3E9C5B"/><rect x="140" y="40" width="60" height="22" fill="url(#oth)"/>
      <rect x="240" y="130" width="60" height="90" fill="#2B6CB0"/><rect x="240" y="88" width="60" height="42" fill="#3E9C5B"/><rect x="240" y="66" width="60" height="22" fill="url(#oth)"/>
    </g>
    <g stroke="#8A8886" stroke-opacity="0.6"><line x1="100" y1="140" x2="140" y2="110"/><line x1="200" y1="110" x2="240" y2="130"/><line x1="100" y1="100" x2="140" y2="62"/><line x1="200" y1="62" x2="240" y2="88"/></g>
    <text x="70" y="74" text-anchor="middle" font-weight="700" fill="#252423">1.09M</text><text x="170" y="34" text-anchor="middle" font-weight="700" fill="#252423">1.95M</text><text x="270" y="60" text-anchor="middle" font-weight="700" fill="#252423">1.54M</text>
    <text x="170" y="170" text-anchor="middle" fill="#FFFFFF">471K</text><text x="170" y="90" text-anchor="middle" fill="#FFFFFF">312K</text>
    <text x="70" y="236" text-anchor="middle">Jan</text><text x="170" y="236" text-anchor="middle">Jul</text><text x="270" y="236" text-anchor="middle">Sep</text>
    <text x="340" y="38" font-weight="700" fill="#252423">Total, always</text><text x="340" y="54">on top of every stack; dimmed above a 100% column</text>
    <text x="340" y="88" font-weight="700" fill="#252423">Data label</text><text x="340" y="104">value or % of the column, only where it fits</text>
    <text x="340" y="138" font-weight="700" fill="#83827D">Others</text><text x="340" y="154">the smallest series added up, same set in every column</text>
    <text x="340" y="188" font-weight="700" fill="#252423">Series lines</text><text x="340" y="204">follow a series from one column to the next</text>
  </g>
</svg>'''


def support():
    nav = '''<nav>
  <a href="#quickstart" class="active">Quick Start</a>
  <a href="#read">How to read it</a>
  <a href="#fields">Field Wells</a>
  <a href="#freepro">Free and Pro</a>
  <a href="#format">Format Pane</a>
  <a href="#interaction">Selection</a>
  <a href="#accessibility">Accessibility</a>
  <a href="#tips">Tips &amp; Hints</a>
  <a href="#faq">FAQ</a>
  <a href="#trouble">Troubleshooting</a>
  <a href="changelog.html">Changelog</a>
  <a href="#contact">Contact</a>
</nav>
'''
    video = (f'<div class="video-wrap"><iframe src="https://www.youtube.com/embed/{VIDEO.split("v=")[-1]}" title="{E(NAME)} video" '
             f'allowfullscreen></iframe></div>') if VIDEO else ""
    faq = "".join(f'<details><summary>{E(q)}</summary><div class="faq-body">{a}</div></details>' for q, a in FAQ)
    body = f'''<div class="wrap">

<div class="verpill">Visual v{VERSION} &nbsp;·&nbsp; docs updated {FECHA} &nbsp;·&nbsp; <a href="changelog.html">what's new</a></div>

<p class="lead">Stacked, 100% stacked and clustered columns and bars that answer one question: <em>what is each total made of, and how does
the mix change?</em> The totals are always there — on top of every stack, dimmed above every 100% column, net when there are negative
values. The smallest series are added up in one stable Others, series lines join the stacks, and labels are written only where they fit.
<strong>Pro</strong> adds small multiples with totals in every panel and one common scale (the value axis only on the first column of panels; bars: on the bottom row), the change in mix against another period, a baseline series and six
style templates.</p>
{video}
<h2 id="quickstart">Quick Start</h2>
<div class="card">
<ol style="padding-left:20px;font-size:14px;color:var(--t2)">
<li>Add <strong>{E(NAME)}</strong> to the page. With no fields it shows a start screen with these steps.</li>
<li>Drag the columns to <strong>Axis</strong> — month, region, product. A date field draws columns, a text field draws bars.</li>
<li>Drag the measure to <strong>Values</strong> — sales, volume, units.</li>
<li>Drag what each column is made of to <strong>Legend</strong> — channel, brand, segment.</li>
<li>Pick the layout in <strong>Format → Chart → Layout</strong>: Stacked, 100% stacked or Clustered. While you edit, the setup guide in the
corner lists the optional fields and lets you try the styles.</li>
<li>Pro: add last year's measure to <strong>Compare with</strong>, or a field to <strong>Small multiples</strong>.</li>
</ol>
<p style="font-size:13px;color:var(--t3);margin-top:8px">The screenshots use Begudes Nord, a fictitious drinks company: litres by month and brand.</p>
</div>

<h2 id="read">How to read it</h2>
<div class="card">
<figure style="margin:0 0 14px">
{READ_SVG}
</figure>
<p>Each column is a total and each segment is a part of it. The largest series sits at the base by default and Others always sits at the
end of the stack, so the order is the same in every column. In 100% stacked every column is the same height: read the shares from the
segments and the size of each column from the dimmed total above it. With negative values, the total is the net total and says "net".</p>
</div>

<h2 id="fields">Field Wells</h2>
{table(["Field", "Kind", "Required", "What it does"], [(f"<strong>{a}</strong>", b, c, d) for a, b, c, d in FIELDS])}

<h2 id="freepro">Free and Pro</h2>
{table(["Capability", "Free", "Pro"], FREE_PRO)}
<p>The free version is a complete, correct stacked chart, with the same limits as Pro. Turn on a Pro capability without a licence
while editing and it is drawn working under a "Pro preview" watermark that names it. Reading view shows the free chart. Pro is sold per
user on Microsoft AppSource.</p>

<h2 id="format">Format Pane</h2>
{table(["Card", "Settings"], [(f"<strong>{a}</strong>", b) for a, b in FORMAT])}

<h2 id="interaction">Selection and interaction</h2>
<div class="card">
<ul>
<li>Click a segment to filter the rest of the page by it. Ctrl/Cmd + click adds; click the background to clear.</li>
<li>Click a total to select the whole column; click a legend item or an end label to select that series in every column.</li>
<li>Click Others to select all its members (up to 1,000 rows; above that, the selection shows only inside the visual, with a note).</li>
<li>Highlight: when another visual filters this one, the highlighted part of each segment is drawn in full colour and the rest is dimmed.</li>
<li>Bookmarks restore the selection. Right-click opens the Power BI context menu. A hierarchy in Axis gives drilldown.</li>
<li>Hover a segment for its tooltip: axis, legend, value, % of the column and column total, plus your tooltip fields.</li>
<li>When the report author turns interactions off, clicks do not filter.</li>
</ul>
</div>

<h2 id="accessibility">Accessibility</h2>
<div class="card">
<ul>
<li>Keyboard: Tab enters the chart (one stop); ←/→ move between columns and ↑/↓ between segments; Enter selects, Ctrl+Enter adds, Shift+F10 opens the context menu, Esc clears.</li>
<li>Screen readers hear each segment with its column, its series, its value, its % of the column and the column total (and, with Compare with, its change).</li>
<li>High contrast: automatic with the Windows setting, or on. The visual uses the colours of the contrast theme, outlines every segment and dashes the series lines.</li>
<li>Patterns: Others is hatched by default; patterns on series tell them apart without colour.</li>
<li>Data labels are black or white, whichever reads on the segment. A minimum text size keeps text readable.</li>
<li>Text shrinks with the visual. In small visuals the segment labels go first, then the legend and the series lines; the totals are the last thing to go, and in the smallest sizes the first, last and largest totals stay.</li>
</ul>
</div>

<h2 id="tips">Tips &amp; Hints</h2>
<div class="card">
<ul>
<li>Not sure which layout? Stacked answers "how big is each total and what is it made of"; 100% stacked answers "how does the mix change"; Clustered compares the series of each column side by side.</li>
<li>Leave Orientation on Auto: months become columns, a text axis (regions, brands) becomes bars and stays readable.</li>
<li>Keep the mix readable: 8 named series is the default. More than that rarely reads; the rest go to Others, which never moves.</li>
<li>The total is on top of every 100% column, dimmed: keep it, it is the only thing that tells you a column is small.</li>
<li>Turn the series lines on in Stacked too when the axis is time and the columns are few.</li>
<li>Labels at the end of the chart (Format → Legend → Show series as) read faster than a legend when there are few series.</li>
<li>For a target, use a constant reference line; in 100% stacked its value is a percent.</li>
<li>A moving average of 3 columns smooths a monthly total without hiding the turn of the season; the linear trend answers "up or down over the whole period?".</li>
<li>Made a chart you like? Copy its format (Format → Style template → Copy or paste format) and paste it into the other stacked charts of the report.</li>
<li>Pro: Compare with + 100% stacked shows which series gained share and which lost it, in points.</li>
<li>Pro: set a baseline series to compare one series across columns against a flat base.</li>
<li>Asking "are we on plan?" rather than "what is it made of?" — that is a bar chart against plan, not a stack.</li>
</ul>
</div>

<h2 id="faq">FAQ</h2>
{faq}

<h2 id="trouble">Troubleshooting</h2>
{table(["What you see", "What to do"], TROUBLE)}

<h2 id="contact">Contact</h2>
<div class="contact-box"><div class="icon">✉</div><div>
<h3>Questions, bugs, ideas</h3>
<p>Write to <a href="mailto:support@tcviz.com">support@tcviz.com</a> — a person reads and replies — or open a thread in
<a href="{REPO}/discussions" target="_blank">GitHub Discussions</a>. Bugs: <a href="{REPO}/issues" target="_blank">GitHub Issues</a>.</p>
</div></div>

</div>
'''
    return page("Documentation", "Documentation", body, nav=nav, search=True)


def privacy():
    body = f'''<div class="wrap prose">
<h1>Privacy Policy</h1>
<p><strong>Last updated:</strong> {FECHA} (version {VERSION})</p>
<h2>1. Overview</h2>
<p>{E(NAME)} is a Power BI custom visual developed by TCViz (Tino Callarisa). This policy describes how data is handled when you use it.</p>
<h2>2. Data collection</h2>
<p>The visual <strong>does not collect, transmit or store any data</strong>. Every calculation — the stacks, the totals, Others, the percentages,
the change in mix — happens inside Power BI, on the data of your report.</p>
<h2>3. No network access</h2>
<p>The visual declares <strong>no network privileges</strong> (<code>"privileges": []</code>), so Power BI does not let it make any web request.
The icon on the start screen is bundled inside the visual.</p>
<p>The links on the start screen (guide, product page, video) ask Power BI to open the page in your browser, only when you click them (Power BI
Desktop asks first). The visual sends nothing.</p>
<p><em>Copy or paste format</em> puts the format settings of the visual (never your data) on your clipboard, only when you click Copy this format.</p>
<h2>4. Cookies and storage</h2>
<p>No cookies and no browser storage. Formatting settings are saved in your report by Power BI, like those of any visual.</p>
<h2>5. Licensing</h2>
<p>To know whether you have a Pro licence, the visual asks Microsoft's licensing API in Power BI (<code>IVisualLicenseManager</code>). TCViz receives
no data from this check. See the <a href="https://privacy.microsoft.com/privacystatement">Microsoft Privacy Statement</a>.</p>
<h2>6. Third parties</h2>
<p>No analytics, tracking or advertising.</p>
<h2>7. Contact</h2>
<p><a href="mailto:support@tcviz.com">support@tcviz.com</a></p>
</div>
'''
    return page("Privacy Policy", "Privacy Policy", body)


def terms():
    free = "; ".join(r[0][0].lower() + r[0][1:] for r in FREE_PRO if r[1] == "✓")
    pro = "; ".join(r[0][0].lower() + r[0][1:] for r in FREE_PRO if r[1] == "—")
    body = f'''<div class="wrap prose">
<h1>Terms of Use</h1>
<p><strong>Effective date:</strong> {FECHA} &nbsp;·&nbsp; applies to version {VERSION} and later</p>
<h2>1. Acceptance</h2>
<p>By installing or using {E(NAME)} ("the Visual"), you agree to these Terms of Use. If you do not agree, do not install or use the Visual.</p>
<h2>2. License grant</h2>
<p>TCViz grants you a non-exclusive, non-transferable, revocable license to use the Visual within Microsoft Power BI, subject to these Terms
and any applicable Microsoft AppSource subscription terms.</p>
<p><strong>Free tier:</strong> available to all users at no cost, with the same data limits as Pro. Includes: {E(free)}.</p>
<p><strong>Pro tier:</strong> available through a Microsoft AppSource subscription, licensed per user. Adds: {E(pro)}.
Without an active licence, Pro features are shown in edit mode only, as a preview marked with a watermark (small multiples limited to the
first 4 panels); reading view shows the free result.</p>
<h2>3. Restrictions</h2>
<ul>
<li>Do not reverse-engineer, decompile or disassemble the Visual, except where applicable law permits it.</li>
<li>Do not redistribute, resell, sublicense or transfer the Visual.</li>
<li>Do not remove or alter proprietary notices, branding or watermarks.</li>
<li>Do not use the Visual in breach of applicable laws.</li>
</ul>
<h2>4. Intellectual property</h2>
<p>The Visual, including its source code, design and documentation, is the intellectual property of TCViz. The source code is published on
GitHub for transparency and review; publication does not grant a licence to copy it or to build competing products.</p>
<h2>5. Disclaimer of warranties</h2>
<p>The Visual is provided "as is", without warranty of any kind, express or implied, including merchantability, fitness for a particular
purpose and non-infringement. TCViz does not warrant that the Visual will be error-free or uninterrupted.</p>
<h2>6. Limitation of liability</h2>
<p>To the maximum extent permitted by law, TCViz shall not be liable for any indirect, incidental, special, consequential or punitive damages
arising from the use of, or inability to use, the Visual.</p>
<h2>7. Updates</h2>
<p>TCViz may update the Visual and these Terms. Updated Terms are posted at this address with a new date; continued use means acceptance.</p>
<h2>8. Governing law</h2>
<p>These Terms are governed by the laws of Spain. Any dispute shall be resolved in the courts of Barcelona, Spain.</p>
<h2>9. Contact</h2>
<p><a href="mailto:support@tcviz.com">support@tcviz.com</a></p>
</div>
'''
    return page("Terms of Use", "Terms of Use", body)


def changelog():
    md = io.open(os.path.join(ROOT, "CHANGELOG.md"), encoding="utf-8").read()
    partes = re.split(r"^## ", md, flags=re.M)[1:]
    bloques = []
    for p in partes:
        cab, _, cuerpo = p.partition("\n")
        items = "".join(f"<li>{E(l[2:].strip())}</li>" for l in cuerpo.splitlines() if l.startswith("- "))
        bloques.append(f'<div class="card"><h3>{E(cab.strip())}</h3><ul>{items}</ul></div>')
    body = f'<div class="wrap prose"><h1>Changelog</h1><p>{E(NAME)} · current version {VERSION}</p>{"".join(bloques)}</div>\n'
    return page("Changelog", "Changelog", body)


def main():
    os.makedirs(os.path.join(ROOT, "docs"), exist_ok=True)
    for nombre, f in (("support.html", support), ("privacy.html", privacy), ("terms.html", terms), ("changelog.html", changelog)):
        io.open(os.path.join(ROOT, "docs", nombre), "w", encoding="utf-8", newline="\n").write(f())
    io.open(os.path.join(ROOT, "docs", "index.html"), "w", encoding="utf-8", newline="\n").write(
        f'<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=support.html"><title>{E(NAME)}</title><a href="support.html">Documentation</a>\n')
    print("docs:", sorted(os.listdir(os.path.join(ROOT, "docs"))))


if __name__ == "__main__":
    main()
