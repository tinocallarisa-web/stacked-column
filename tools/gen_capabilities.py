# -*- coding: utf-8 -*-
"""Genera capabilities.json y tools/caps_en.json a partir de una sola definición.

Las demás lenguas salen de tools/i18n.py (mismas claves). Ejecutar desde la raíz del repo:
    python tools/gen_capabilities.py && python tools/extract_ui.py && python tools/i18n.py

Stacked Column & Bar Chart by TCViz. Pozos validados en Desktop el 27-11-2026 (utillaje/notas/stacked-column-prueba-mapeo.md):
Axis, Legend y Small multiples como TRES categorías (la Legend no agrupa values), Values / Compare with / Tooltips como
medidas, window 30000 con fetchMoreData. Dos condiciones: sin Legend hasta 10 medidas (una serie por medida); con Legend,
una sola medida.

Los nombres internos de objetos y propiedades NO se renombran nunca después de publicar (rompería los informes guardados):
solo el nombre visible, el orden y opciones nuevas.
"""
import io, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ROLES = [
    ("category", "Axis", "Grouping", "The columns (or bars): month, region, product."),
    ("series", "Legend", "Grouping", "What each column is made of: channel, brand, segment. One series per value."),
    ("panel", "Small multiples (Pro)", "Grouping", "One chart per value, on a shared scale."),
    ("values", "Values", "Measure", "One measure with a Legend, or several measures without a Legend (one series per measure)."),
    ("comparison", "Compare with (Pro)", "Measure", "The same measure for another period, for the change in mix."),
    ("tooltips", "Tooltips", "Measure", "Extra values in the tooltip, up to 10."),
]

def E(*items):
    return [{"value": v, "displayName": n, "displayNameKey": k} for v, k, n in items]

# Report theme y Classic son gratis; los seis de la colección son Pro (vista previa con marca de agua al editar).
TEMPLATES = E(("report", "Enum_tpl_report", "Report theme"), ("classic", "Enum_tpl_classic", "Classic"),
              *[(k, "Enum_tpl_" + k, k.capitalize() + " (Pro)") for k in ("boardroom", "ledger", "editorial", "signal", "aurora", "terrace")])

UNITS = E(("auto", "Enum_un_auto", "Auto"), ("none", "Enum_un_none", "None"), ("thousands", "Enum_un_thousands", "Thousands"),
          ("millions", "Enum_un_millions", "Millions"), ("billions", "Enum_un_billions", "Billions"))

# (objeto, nombre, [(prop, nombre, tipo)])  tipo: bool | num | text | color | colorfx | font | size | fmt | enum:[...]
# Orden de las tarjetas = estándar de la cartera: Style template, Chart, lo propio, ejes, Legend, Small multiples,
# Accessibility, Background.
OBJECTS = [
    ("general", "General", [
        # Formato dinámico de la medida: llega por fila en values[c].objects[i].general.formatString
        ("formatString", "Format string", "fmt"),
    ]),
    ("style", "Style template", [
        ("template", "Template", TEMPLATES),
        ("guide", "Setup guide", "bool"),
        ("copyFormat", "Copy or paste format", "bool"),
    ]),
    ("chart", "Chart", [
        ("layout", "Layout", E(("stacked", "Enum_ly_stacked", "Stacked"), ("percent", "Enum_ly_percent", "100% stacked"),
                               ("clustered", "Enum_ly_clustered", "Clustered"))),
        ("orientation", "Orientation", E(("auto", "Enum_or_auto", "Auto (dates: columns, text: bars)"), ("columns", "Enum_or_columns", "Columns"),
                                         ("bars", "Enum_or_bars", "Bars"))),
        ("gap", "Gap between groups %", "num"),
        ("stackOrder", "Stack order", E(("total", "Enum_so_total", "By total (largest at the base)"), ("model", "Enum_so_model", "Model order"),
                                        ("name", "Enum_so_name", "By name"), ("change", "Enum_so_change", "By change in mix (Pro)"))),
        ("categoryOrder", "Category order", E(("axis", "Enum_co_axis", "Axis order"), ("total", "Enum_co_total", "By total"),
                                              ("name", "Enum_co_name", "By name"))),
        ("totalShows", "Total shows", E(("net", "Enum_ts_net", "Net"), ("posneg", "Enum_ts_posneg", "Positive and negative"))),
        ("hideZeros", "Hide zero values", "bool"),
    ]),
    ("series", "Series", [
        ("fill", "Color", "colorfx"),
        # fx: regla por fila (ConstantOrRule + selector comodín + altConstantValueSelector null); llega en objects[i].series.cellColor
        ("cellColor", "Segment color (fx)", "colorfx"),
        ("baseline", "Baseline series (Pro): name of a series", "text"),
        ("baselineHover", "Preview the baseline on legend hover (Pro)", "bool"),
        ("maxSeries", "Show at most (series with a name)", "num"),
        ("groupBelow", "Group below %", "num"),
        ("othersLabel", "Others label", "text"),
        ("othersColor", "Others color", "color"),
        ("borderColor", "Segment border color", "color"),
        ("borderWidth", "Segment border width", "num"),
    ]),
    ("labels", "Data labels", [
        ("show", "Show", "bool"),
        ("content", "Content", E(("auto", "Enum_lc_auto", "Auto (Stacked: value, 100%: %)"), ("value", "Enum_lc_value", "Value"),
                                 ("percent", "Enum_lc_percent", "% of column"), ("both", "Enum_lc_both", "Value and %"))),
        ("fontFamily", "Font", "font"),
        ("fontSize", "Text size", "size"),
        ("bold", "Bold", "bool"),
        ("color", "Text color (empty = automatic)", "color"),
        ("units", "Display units", UNITS),
        ("pctDecimals", "Decimals of the %", "num"),
        ("hideBelow", "Hide below % of the column", "num"),
    ]),
    ("totals", "Totals", [
        ("show", "Show", "bool"),
        ("fontFamily", "Font", "font"),
        ("fontSize", "Text size", "size"),
        ("bold", "Bold", "bool"),
        ("color", "Text color (empty = automatic)", "color"),
        ("clustered", "Group total in Clustered", "bool"),
        ("markers", "Markers on the totals (Stacked)", "bool"),
        ("markerShape", "Marker shape", E(("circle", "Enum_mk_circle", "Circle"), ("square", "Enum_mk_square", "Square"), ("diamond", "Enum_mk_diamond", "Diamond"))),
        ("markerSize", "Marker size", "num"),
    ]),
    ("connectors", "Series lines", [
        ("show", "Show", E(("auto", "Enum_cn_auto", "Auto (100% with dates, up to 24 columns)"), ("on", "Enum_cn_on", "On"), ("off", "Enum_cn_off", "Off"))),
        ("color", "Line color (empty = automatic)", "color"),
    ]),
    ("compare", "Compare with", [
        ("show", "Show the change in mix (Pro)", "bool"),
        ("changeShown", "Change shown", E(("auto", "Enum_cs_auto", "Auto (100%: pp, Stacked: value)"), ("pp", "Enum_cs_pp", "Share (pp)"),
                                          ("value", "Enum_cs_value", "Value"), ("both", "Enum_cs_both", "Both"))),
    ]),
    ("referenceLines", "Reference lines", [
        ("constShow", "Constant line", "bool"),
        ("constValue", "Value", "num"),
        ("constLabel", "Label", "text"),
        ("meanShow", "Average of the totals (Stacked)", "bool"),
        ("color", "Line color (empty = automatic)", "color"),
    ]),
    ("trend", "Trend line", [
        ("show", "Trend of the totals (Stacked)", "bool"),
        ("type", "Type", E(("linear", "Enum_tr_linear", "Linear"), ("moving", "Enum_tr_moving", "Moving average"))),
        ("period", "Moving average: columns", "num"),
        ("color", "Line color (empty = automatic)", "color"),
    ]),
    ("valueAxis", "Value axis", [
        ("show", "Show", "bool"),
        ("fontFamily", "Font", "font"),
        ("fontSize", "Text size", "size"),
        ("bold", "Bold", "bool"),
        ("color", "Text color", "color"),
        ("gridlines", "Gridlines", "bool"),
        ("showTitle", "Axis title", "bool"),
        ("titleText", "Title text (empty = automatic)", "text"),
    ]),
    ("categoryAxis", "Category axis", [
        ("show", "Show", "bool"),
        ("fontFamily", "Font", "font"),
        ("fontSize", "Text size", "size"),
        ("bold", "Bold", "bool"),
        ("color", "Text color", "color"),
        ("showTitle", "Axis title", "bool"),
        ("titleText", "Title text (empty = automatic)", "text"),
    ]),
    ("legend", "Legend", [
        ("show", "Show", "bool"),
        # Leyenda (por defecto, decisión de Tino 28-11) o etiquetas de serie al final: las dos usan la fuente, el tamaño, la negrita y el color de esta tarjeta.
        ("seriesAs", "Show series as", E(("legend", "Enum_sl_legend", "Legend"), ("end", "Enum_sl_end", "Labels at the end"),
                                         ("both", "Enum_sl_both", "Both"), ("auto", "Enum_sl_auto", "Auto (end labels when there is room)"))),
        ("position", "Position", E(("top", "Enum_lg_top", "Top"), ("bottom", "Enum_lg_bottom", "Bottom"), ("right", "Enum_lg_right", "Right"))),
        ("endPercent", "End labels: % of the column", "bool"),
        ("fontFamily", "Font", "font"),
        ("fontSize", "Text size", "size"),
        ("bold", "Bold", "bool"),
        ("color", "Text color", "color"),
    ]),
    ("smallMultiples", "Small multiples", [
        ("columns", "Columns (0 = automatic)", "num"),
        ("gap", "Space between panels", "num"),
        ("titleFontFamily", "Title font", "font"),
        ("titleSize", "Title size", "size"),
        ("titleColor", "Title color", "color"),
        ("titleBold", "Bold title", "bool"),
        ("titleAlign", "Title alignment", E(("left", "Enum_al_left", "Left"), ("center", "Enum_al_center", "Center"))),
        ("background", "Panel background", "color"),
        ("border", "Panel border", "bool"),
        ("borderColor", "Panel border color", "color"),
    ]),
    ("accessibility", "Accessibility", [
        ("highContrast", "High contrast", E(("auto", "Enum_hc_auto", "Automatic (Windows setting)"), ("on", "Enum_hc_on", "On"))),
        ("patterns", "Pattern on Others", "bool"),
        ("dataPatterns", "Patterns on series (tell them apart without color)", "bool"),
        ("focusColor", "Keyboard focus color", "color"),
        ("focusWidth", "Keyboard focus width", "num"),
        ("minTextSize", "Minimum text size", "size"),
    ]),
    ("background", "Background", [
        ("color", "Color", "color"),
    ]),
]

def ptype(t):
    if t == "bool": return {"bool": True}
    if t == "num": return {"numeric": True}
    if t == "text": return {"text": True}
    if t in ("color", "colorfx"): return {"fill": {"solid": {"color": True}}}
    if t == "fmt": return {"formatting": {"formatString": True}}
    if t == "font": return {"formatting": {"fontFamily": True}}
    if t == "size": return {"formatting": {"fontSize": True}}
    return {"enumeration": t}

def main():
    en = {}
    roles = []
    for name, disp, kind, desc in ROLES:
        k = f"Role_{name}"
        en[k] = disp; en[k + "_Desc"] = desc
        roles.append({"name": name, "kind": kind, "displayName": disp, "displayNameKey": k,
                      "description": desc, "descriptionKey": k + "_Desc"})
    objects = {}
    for obj, disp, props in OBJECTS:
        en[f"Obj_{obj}"] = disp
        p = {}
        for prop, pd, t in props:
            key = f"Prop_{obj}_{prop}"
            en[key] = pd
            p[prop] = {"displayName": pd, "displayNameKey": key, "type": ptype(t)}
            if isinstance(t, list):
                for it in t: en[it["displayNameKey"]] = it["displayName"]
        objects[obj] = {"displayName": disp, "displayNameKey": f"Obj_{obj}", "properties": p}
    caps = {
        "dataRoles": roles,
        "dataViewMappings": [{
            "conditions": [
                # Sin Legend: hasta 10 medidas, una serie por medida.
                {"category": {"max": 1}, "series": {"max": 0}, "panel": {"max": 1}, "values": {"max": 10},
                 "comparison": {"max": 1}, "tooltips": {"max": 10}},
                # Con Legend: una medida (Desktop rechaza la segunda; validado el 27-11).
                {"category": {"max": 1}, "series": {"max": 1}, "panel": {"max": 1}, "values": {"max": 1},
                 "comparison": {"max": 1}, "tooltips": {"max": 10}},
            ],
            "categorical": {
                "categories": {
                    # una fila por columna × serie × panel: cada segmento lleva sus propias identidades
                    "select": [{"bind": {"to": "category"}}, {"bind": {"to": "series"}}, {"bind": {"to": "panel"}}],
                    "dataReductionAlgorithm": {"window": {"count": 30000}},
                },
                "values": {
                    "select": [{"bind": {"to": "values"}}, {"bind": {"to": "comparison"}}, {"bind": {"to": "tooltips"}}],
                },
            },
        }],
        "objects": objects,
        "tooltips": {"supportedTypes": {"default": True, "canvas": True}, "roles": ["tooltips"]},
        "drilldown": {"roles": ["category"]},
        "sorting": {"default": {}},
        "supportsHighlight": True,
        "supportsLandingPage": True,
        "supportsEmptyDataView": True,
        "supportsKeyboardFocus": True,
        "supportsMultiVisualSelection": True,
        "privileges": [],
        "supportsOnObjectFormatting": True,
        "enablePointerEventsFormatMode": True,
    }
    io.open(os.path.join(ROOT, "capabilities.json"), "w", encoding="utf-8", newline="\n").write(
        json.dumps(caps, indent=2, ensure_ascii=False) + "\n")
    io.open(os.path.join(ROOT, "tools", "caps_en.json"), "w", encoding="utf-8", newline="\n").write(
        json.dumps(en, indent=2, ensure_ascii=False) + "\n")
    print("capabilities.json:", len(roles), "roles,", len(objects), "objects,", len(en), "keys")

if __name__ == "__main__":
    main()
