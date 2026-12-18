# -*- coding: utf-8 -*-
"""Simulador Playwright del Stacked Column & Bar Chart (hito 1), con el dataset de Begudes Nord.

Carga el bundle de la última build de prueba (.tmp/drop/visual.js) con el host simulado de harness.py y dataViews
categorical construidos desde StackedColumn_Dataset.xlsx (agregados como los entrega Power BI). No sustituye a Desktop:
identidades reales, marcadores, menús y licencia solo se ven allí.

Uso:  node build-test.js        && python tools/simulador/sim_stacked.py
      node build-test.js --free && python tools/simulador/sim_stacked.py free
Capturas en tools/simulador/capturas/ (no se versionan).
"""
import asyncio, io, json, os, re, sys
import pandas as pd
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DROP = os.path.join(ROOT, ".tmp", "drop")
OUT = os.path.join(HERE, "capturas")
MODE = sys.argv[1] if len(sys.argv) > 1 else "pro"
GUID = json.load(io.open(os.path.join(DROP, "pbiviz.json"), encoding="utf-8"))["visual"]["guid"]
_h = io.open(os.path.join(HERE, "harness.py"), encoding="utf-8").read()
STUB = re.search(r'STUB = r"""(.*?)"""', _h, re.S).group(1).replace(
    "createSelectionManager(){ return { select(){ return Promise.resolve([]); }",
    "createSelectionManager(){ return { select(ids,m){ (window.__sel = window.__sel || []).push(ids.length); return Promise.resolve([]); }")

XL = os.path.join(ROOT, "StackedColumn_Dataset.xlsx")
V = pd.read_excel(XL, sheet_name="Ventas")
VS = [c for c in V.columns if c.startswith("Variaci")][0]
DT = pd.read_excel(XL, sheet_name="Detalle")


def src(name, query, role, fmt=None):
    s = {"displayName": name, "queryName": query, "roles": {role: True}, "type": {"text": True}}
    if fmt: s["format"] = fmt
    return s


def dv(df, axis, legend, measures, roles=None, objects=None, hl=None, panel=None, cmp=None, rule=None):
    keys = [axis] + ([legend] if legend else []) + ([panel] if panel else [])
    ms = measures + ([cmp] if cmp else [])
    g = df.groupby(keys, sort=True)[ms].sum().reset_index()
    cats = [{"source": src(axis, "T." + axis, "category"), "values": g[axis].astype(str).tolist()}]
    if legend: cats.append({"source": src(legend, "T." + legend, "series"), "values": g[legend].astype(str).tolist()})
    if panel: cats.append({"source": src(panel, "T." + panel, "panel"), "values": g[panel].astype(str).tolist()})
    vals = []
    for m in measures:
        c = {"source": dict(src(m, "Sum(T." + m + ")", "values"), isMeasure=True), "values": [float(x) for x in g[m]]}
        if hl is not None: c["highlights"] = [float(x) * hl(r) for x, r in zip(g[m], g.to_dict("records"))]
        if rule is not None: c["objects"] = [({"series": {"cellColor": {"solid": {"color": rule(r)}}}} if rule(r) else {}) for r in g.to_dict("records")]
        vals.append(c)
    if cmp: vals.append({"source": dict(src(cmp, "Sum(T." + cmp + ")", "comparison"), isMeasure=True), "values": [float(x) for x in g[cmp]]})
    return {"metadata": {"columns": [c["source"] for c in cats] + [v["source"] for v in vals], "objects": objects or {}},
            "categorical": {"categories": cats, "values": vals}}


async def page(browser, W, H, opts):
    pg = await browser.new_page(viewport={"width": W, "height": H}, device_scale_factor=1.5)
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.set_content(f"<html><body style='margin:0;background:#FFFFFF'><div id='host' style='position:relative;width:{W}px;height:{H}px;overflow:hidden'></div></body></html>")
    await pg.add_style_tag(path=os.path.join(DROP, "visual.css"))
    await pg.add_script_tag(content=STUB)
    await pg.add_script_tag(path=os.path.join(DROP, "visual.js"))
    await pg.evaluate("([g, o]) => { window.__v = powerbi.visuals.plugins[g].create({ element: document.getElementById('host'), host: __mkHost(o) }); }", [GUID, opts])
    return pg, errs


async def update(pg, d, W, H, view=0):
    await pg.evaluate("([dv, W, H, vm]) => __v.update({ dataViews: dv ? [dv] : [], viewport: {width: W, height: H}, type: 2, operationKind: 0, viewMode: vm })",
                      [d, W, H, view])
    await pg.wait_for_timeout(350)


results = []


def check(name, ok, detail=""):
    results.append((name, ok))
    print(f"  [{'OK ' if ok else 'FALLA'}] {name}  {detail}")


TEXTS = """() => Array.from(document.querySelectorAll('svg text')).map(t => ({ t: t.textContent, r: t.getBoundingClientRect().toJSON(), ff: t.getAttribute('font-family') || '',
    cls: (t.closest('g[class]') || {}).getAttribute ? t.closest('g[class]').getAttribute('class') : '' }))"""


async def scene(b, name, d, W=900, H=520, opts=None, view=0, extra=None):
    pg, errs = await page(b, W, H, opts or {})
    await update(pg, d, W, H, view)
    await pg.screenshot(path=os.path.join(OUT, name + ".png"))
    tt = await pg.evaluate(TEXTS)
    out = [x["t"] for x in tt if x["r"]["width"] > 0 and (x["r"]["left"] < -1 or x["r"]["top"] < -1 or x["r"]["right"] > W + 1 or x["r"]["bottom"] > H + 1)]
    ell = [x["t"] for x in tt if "…" in (x["t"] or "") and x["cls"] in ("tcsc-labels", "tcsc-totals")]
    ev = await pg.evaluate("() => __ev.join('')")
    # Ningún texto del gráfico sin font-family (sin ella el SVG cae al Times por defecto: etiquetas al final, 28-11)
    sinf = [x["t"] for x in tt if not x["ff"].strip()]
    check(f"{name}: render 1:1, sin errores, textos dentro, sin «…» en etiquetas/totales, todos los textos con font-family", ev == "SF" and not errs and not out and not ell and not sinf,
          f"ev={ev} fuera={out[:3]} elipsis={ell[:3]} sin_fuente={sinf[:3]} {errs[:2]}")
    r = None
    if extra: r = await extra(pg)
    await pg.close()
    return tt, r


def texts_of(tt, cls):
    return [x["t"] for x in tt if x["cls"] == cls]


async def run_pro(b):
    base = dv(V, "Mes", "Marca", ["Litros"])
    tt, _ = await scene(b, "01_stacked_columnas", base)
    tot = texts_of(tt, "tcsc-totals")
    check("Stacked: 9 totales; enero 1,09 M y julio 1,95 M", len(tot) == 9 and tot[0].startswith("1,09") is False and any("1.09" in x or "1,09" in x for x in tot) and any("1.95" in x or "1,95" in x for x in tot), str(tot))
    leg = texts_of(tt, "tcsc-legend")
    check("Otros con 8 series + Others (10 marcas, Show at most 8) y leyenda arriba por defecto (Tino, 28-11)", "Others" in leg and len([x for x in leg if x]) == 9 and not texts_of(tt, "tcsc-endlabels"), str(leg))
    tt, _ = await scene(b, "02_percent", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": "percent"}}))
    lab = texts_of(tt, "tcsc-labels")
    check("100 %: etiquetas en %", lab and all("%" in x for x in lab), str(lab[:5]))
    tt, _ = await scene(b, "03_clustered", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": "clustered"}}))
    leg = texts_of(tt, "tcsc-legend")
    check("Clustered: 8 series + Others por defecto, el mismo «Otros» que en Stacked (Tino 28-11)", len([x for x in leg if x]) == 9 and leg[-1] == "Others", str(leg))
    await scene(b, "03b_clustered_sigma", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": "clustered"}, "totals": {"clustered": True}}))
    await scene(b, "04_barras", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"orientation": "bars"}}))
    tt, _ = await scene(b, "05_negativos_stacked", dv(V, "Mes", "Marca", [VS]))
    tot = texts_of(tt, "tcsc-totals")
    check("Negativos: julio −172 K neto con marca «net»", any(("172" in x) and "net" in x for x in tot), str(tot))
    await scene(b, "05b_negativos_posneg", dv(V, "Mes", "Marca", [VS], objects={"chart": {"totalShows": "posneg"}}))
    await scene(b, "05c_negativos_barras", dv(V, "Mes", "Marca", [VS], objects={"chart": {"orientation": "bars"}}))
    async def note(pg): return await pg.evaluate("() => document.querySelector('.tcsc-note').textContent")
    tt, n = await scene(b, "06_negativos_percent", dv(V, "Mes", "Marca", [VS], objects={"chart": {"layout": "percent"}}), extra=note)
    check("100 % con negativos: nota «Excluded: 31 negative values»", "31" in (n or "") and "Excluded" in (n or ""), n)
    await scene(b, "06b_negativos_clustered", dv(V, "Mes", "Marca", [VS], objects={"chart": {"layout": "clustered"}}))
    async def otros(pg):
        await pg.evaluate("() => { const g = Array.from(document.querySelectorAll('g[data-pt]')).find(g => g.getAttribute('data-pt').indexOf('\\u0000others') >= 0); g.dispatchEvent(new MouseEvent('click', {bubbles:true})); g.dispatchEvent(new MouseEvent('mousemove', {bubbles:true, clientX:50, clientY:50})); }")
        await pg.wait_for_timeout(200)
        return await pg.evaluate("() => ({ sel: window.__sel || [], tip: __tips[__tips.length-1], ev: __ev.join('') })")
    tt, r = await scene(b, "07_otros_distribuidor", dv(DT, "Marca", "Distribuidor", ["Litros"]), extra=otros)
    check("Otros (84 distribuidores): clic pasa todas sus filas a select y no repite eventos", r and r["sel"] and r["sel"][-1] >= 70 and r["ev"] == "SF", f"sel={r and r['sel']} ev={r and r['ev']}")
    check("Otros: tooltip con los 5 mayores y «+n more»", r and sum(1 for i in r["tip"] if i["displayName"].startswith("· ")) == 5 and any("more" in i["displayName"] for i in r["tip"]), str([i["displayName"] for i in (r["tip"] if r else [])][:12]))
    await scene(b, "08_medidas_sin_leyenda", dv(V, "Mes", None, ["Litros", "Plan litros"], objects={"chart": {"layout": "clustered"}}))
    await scene(b, "09_resaltado", dv(V, "Mes", "Marca", ["Litros"], hl=lambda r: 0.35))
    for nm, (w, h) in (("10_mosaico_470x380", (470, 380)), ("10b_mosaico_400x250", (400, 250)), ("10c_pequeno_300x170", (300, 170)), ("10d_diminuto_190x130", (190, 130))):
        await scene(b, nm, dv(V, "Mes", "Marca", ["Litros"]), w, h)
    await scene(b, "10e_barras_400x250", dv(V, "Zona", "Canal", ["Litros"]), 400, 250)
    await scene(b, "11_texto_eje_barras", dv(V, "Zona", "Marca", ["Litros"]))
    await scene(b, "12_estilo_aurora", dv(V, "Mes", "Marca", ["Litros"], objects={"style": {"template": "aurora"}}))
    await scene(b, "13_alto_contraste", dv(V, "Mes", "Marca", ["Litros"], objects={"accessibility": {"highContrast": "on"}}))
    await scene(b, "14_small_multiples_pro", dv(V, "Mes", "Marca", ["Litros"], panel="Canal"))
    # Fuente del título de small multiples (FontControl: titleFontFamily + titleSize + titleBold)
    async def smfont(pg):
        t = await pg.evaluate("() => { const t = Array.from(document.querySelectorAll('svg text')).find(x => x.textContent === 'AFH'); return t ? [t.getAttribute('font-family'), t.getAttribute('font-size'), t.getAttribute('font-weight')] : null; }")
        fm = await pg.evaluate("() => __v.getFormattingModel()")
        sl = [x for c in fm["cards"] if c["uid"] == "smallMultiples_card" for g in c["groups"] for x in g["slices"]]
        fc = [x for x in sl if x["control"]["type"] == "FontControl"]
        loose = [x["uid"] for x in sl if x["uid"] in ("smallMultiples_titleSize", "smallMultiples_titleBold")]
        return t, fc, loose
    _, r = await scene(b, "14b_sm_fuente_titulo", dv(V, "Mes", "Marca", ["Litros"], panel="Canal",
                       objects={"smallMultiples": {"titleFontFamily": "Courier New", "titleSize": 14, "titleBold": False}}), extra=smfont)
    t, fc, loose = r
    props = fc[0]["control"]["properties"] if fc else {}
    check("SM: título con la fuente, el tamaño (14 pt = 18,7 px) y sin negrita del panel", bool(t) and t[0].startswith("Courier New") and abs(float(t[1]) - 18.67) < 0.1 and t[2] == "400", str(t))
    check("SM: FontControl con titleFontFamily / titleSize / titleBold, sin slices sueltos", bool(fc) and props["fontFamily"]["descriptor"]["propertyName"] == "titleFontFamily"
          and props["fontSize"]["descriptor"]["propertyName"] == "titleSize" and props["bold"]["descriptor"]["propertyName"] == "titleBold" and not loose, f"{[x['uid'] for x in fc]} sueltos={loose}")
    async def smstyle(pg): return await pg.evaluate("() => { const t = Array.from(document.querySelectorAll('svg text')).find(x => x.textContent === 'AFH'); return t && t.getAttribute('font-family'); }")
    _, r = await scene(b, "14c_sm_estilo_ledger", dv(V, "Mes", "Marca", ["Litros"], panel="Canal", objects={"style": {"template": "ledger"}}), extra=smstyle)
    check("SM: con Ledger y la fuente por defecto, el título toma la fuente del estilo (Georgia), como las demás", (r or "").startswith("Georgia"), str(r))
    # Títulos de eje: siguen la fuente y el color de su eje (Tino, 28-11)
    TIT = "() => Array.from(document.querySelectorAll('.tcsc-axis-titles text')).map(t => [t.textContent, t.getAttribute('font-family'), t.getAttribute('fill'), !!t.getAttribute('transform'), t.getAttribute('font-size')])"
    async def tit(pg): return await pg.evaluate(TIT)
    ax = {"valueAxis": {"showTitle": True, "fontFamily": "Courier New", "color": {"solid": {"color": "#C0392B"}}},
          "categoryAxis": {"showTitle": True, "fontFamily": "Georgia", "color": {"solid": {"color": "#1F7A4D"}}}}
    _, r = await scene(b, "18_titulos_eje_fuente_color", dv(V, "Mes", "Marca", ["Litros"], objects=ax), extra=tit)
    vt = [x for x in r if x[3]]; ct = [x for x in r if not x[3]]
    check("títulos de eje (columnas): valores con Courier New y #C0392B girado; categorías con Georgia y #1F7A4D abajo; 10 pt",
          vt and ct and vt[0][1].startswith("Courier New") and vt[0][2] == "#C0392B" and ct[0][1].startswith("Georgia") and ct[0][2] == "#1F7A4D" and abs(float(vt[0][4]) - 13.33) < 0.05, str(r))
    _, r = await scene(b, "18b_titulos_eje_barras", dv(V, "Mes", "Marca", ["Litros"], objects=dict(ax, chart={"orientation": "bars"})), extra=tit)
    vt = [x for x in r if not x[3]]; ct = [x for x in r if x[3]]
    check("títulos de eje (barras): el de valores abajo y el de categorías girado, cada uno con lo de su eje",
          vt and ct and vt[0][1].startswith("Courier New") and vt[0][2] == "#C0392B" and ct[0][1].startswith("Georgia") and ct[0][2] == "#1F7A4D", str(r))
    _, r = await scene(b, "18c_titulos_eje_ledger_hc", dv(V, "Mes", "Marca", ["Litros"], objects={"style": {"template": "ledger"}, "valueAxis": {"showTitle": True}, "categoryAxis": {"showTitle": True}}), extra=tit)
    check("títulos de eje con Ledger y fuente por defecto: Georgia y el color de eje del estilo (#6E6652)", r and all(x[1].startswith("Georgia") and x[2] == "#6E6652" for x in r), str(r))
    _, r = await scene(b, "18d_titulos_eje_alto_contraste", dv(V, "Mes", "Marca", ["Litros"], objects=dict(ax, accessibility={"highContrast": "on"})), extra=tit)
    check("títulos de eje en alto contraste: tinta del tema (#000000)", r and all(x[2] == "#000000" for x in r), str(r))
    # Negrita de cada eje: etiquetas y título; por defecto 400 (Tino, 28-11)
    W8 = """() => ({ vt: Array.from(document.querySelectorAll('.tcsc-axis-titles text')).map(t => [t.textContent, t.getAttribute('font-weight')]),
        va: Array.from(new Set(Array.from(document.querySelectorAll('.tcsc-axis text')).map(t => t.getAttribute('font-weight')))),
        ca: Array.from(new Set(Array.from(document.querySelectorAll('.tcsc-catlabels text')).map(t => t.getAttribute('font-weight')))) })"""
    async def w8(pg): return await pg.evaluate(W8)
    for orient in ("columns", "bars"):
        for vb, cb in ((False, False), (True, True), (True, False)):
            objs = {"chart": {"orientation": orient}, "valueAxis": {"showTitle": True}, "categoryAxis": {"showTitle": True}}
            if vb: objs["valueAxis"]["bold"] = True
            if cb: objs["categoryAxis"]["bold"] = True
            _, r = await scene(b, f"19_negrita_{orient}_v{int(vb)}_c{int(cb)}", dv(V, "Mes", "Marca", ["Litros"], objects=objs), extra=w8)
            ev, ec = ("600" if vb else "400"), ("600" if cb else "400")
            tit = dict(r["vt"])
            check(f"negrita ejes ({orient}, valores={'on' if vb else 'off'}, categorías={'on' if cb else 'off'}): etiquetas y título a {ev}/{ec}",
                  r["va"] == [ev] and r["ca"] == [ec] and tit.get("Litros") == ev and tit.get("Mes") == ec, str(r))
    await hito2(b)
    await scene(b, "15_landing", None)
    # Español
    await scene(b, "16_es_percent_negativos", dv(V, "Mes", "Marca", [VS], objects={"chart": {"layout": "percent"}}), opts={"locale": "es-ES"})
    # Teclado y selección: Enter selecciona sin eventos de render extra
    async def teclado(pg):
        await pg.keyboard.press("Tab"); await pg.keyboard.press("ArrowRight"); await pg.keyboard.press("ArrowUp"); await pg.keyboard.press("Enter")
        await pg.wait_for_timeout(200)
        return await pg.evaluate("() => ({ ev: __ev.join(''), sel: window.__sel || [], live: document.querySelector('.tcsc-live').textContent })")
    _, r = await scene(b, "17_teclado", dv(V, "Mes", "Marca", ["Litros"]), extra=teclado)
    check("teclado: Tab + flechas + Enter selecciona, región viva, eventos 1:1", r["ev"] == "SF" and r["sel"] and r["live"], str(r))


async def hito2(b):
    Q = lambda sel: "() => document.querySelectorAll('" + sel + "').length"
    # Conectores: Auto = 100 % con eje de fechas; apagados en Stacked; nunca en Clustered; On en Stacked.
    async def nconn(pg): return await pg.evaluate(Q("line.tcsc-cl"))
    _, r = await scene(b, "30_conectores_percent", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": "percent"}}), extra=nconn)
    check("conectores: Auto en 100 % con fechas → dibujados", r > 50, f"{r} conectores")
    _, r = await scene(b, "30b_sin_conectores_stacked", dv(V, "Mes", "Marca", ["Litros"]), extra=nconn)
    check("conectores: apagados en Stacked por defecto", r == 0, str(r))
    _, r = await scene(b, "30c_conectores_on_stacked", dv(V, "Mes", "Marca", ["Litros"], objects={"connectors": {"show": "on"}}), extra=nconn)
    check("conectores: On en Stacked", r > 50, str(r))
    _, r = await scene(b, "30d_conectores_clustered", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": "clustered"}, "connectors": {"show": "on"}}), extra=nconn)
    check("conectores: nunca en Clustered", r == 0, str(r))
    _, r = await scene(b, "30e_conectores_300x170", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": "percent"}}), 300, 170, extra=nconn)
    check("conectores: se retiran a 300x170 (panel < 150 px de alto; el total sigue)", r == 0, str(r))
    async def hover(pg):
        await pg.evaluate("() => { const g = document.querySelector('g[data-pt][data-ser]'); g.dispatchEvent(new MouseEvent('mouseenter')); }")
        await pg.wait_for_timeout(100)
        await pg.screenshot(path=os.path.join(OUT, "30f_banda_hover.png"))
        return await pg.evaluate("() => ({ bands: Array.from(document.querySelectorAll('polygon.tcsc-band')).filter(p => p.getAttribute('fill-opacity') === '0.22').length, ev: __ev.join('') })")
    _, r = await scene(b, "30f_conectores_hover", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": "percent"}}), extra=hover)
    check("conectores: al pasar por una serie se pinta su banda, sin eventos de render", r["bands"] >= 8 and r["ev"] == "SF", str(r))
    # Etiquetas al final
    EL = "() => ({ el: Array.from(document.querySelectorAll('.tcsc-endlabel text')).map(t => [t.textContent, t.getBoundingClientRect().toJSON()]), leg: document.querySelectorAll('.tcsc-legend g[data-series]').length })"
    async def endl(pg): return await pg.evaluate(EL)
    def overlap(items):
        rs = [x[1] for x in items]
        return any(a["left"] < b["right"] and b["left"] < a["right"] and a["top"] < b["bottom"] and b["top"] < a["bottom"] for i, a in enumerate(rs) for b in rs[i + 1:])
    _, r = await scene(b, "31_etiquetas_final_columnas", dv(V, "Mes", "Marca", ["Litros"], objects={"legend": {"seriesAs": "end"}}), extra=endl)
    check("etiquetas al final (8 marcas + Otros): todas, con %, sin leyenda, sin solaparse", len(r["el"]) == 9 and r["leg"] == 0 and all("%" in x[0] for x in r["el"]) and not overlap(r["el"]), str([x[0] for x in r["el"]]))
    _, r = await scene(b, "31b_etiquetas_final_barras", dv(V, "Zona", "Canal", ["Litros"], objects={"legend": {"seriesAs": "end"}}), extra=endl)
    check("etiquetas al final en barras (encima de la primera barra): AFH y HOME", len(r["el"]) == 2 and r["leg"] == 0 and not overlap(r["el"]), str([x[0] for x in r["el"]]))
    _, r = await scene(b, "31c_etiquetas_final_retirada_470x300", dv(V, "Mes", "Marca", ["Litros"], objects={"legend": {"seriesAs": "end"}}), 470, 300, extra=endl)
    check("etiquetas al final que no caben: se retiran y vuelve la leyenda (ninguna serie se pierde)", (len(r["el"]) == 9 and r["leg"] == 0) or r["leg"] >= 9, f"{len(r['el'])} etiquetas, leyenda {r['leg']}")
    EF = "() => Array.from(document.querySelectorAll('.tcsc-endlabel text')).map(t => [t.getAttribute('font-family'), t.getAttribute('font-size'), t.getAttribute('fill'), t.getAttribute('font-weight')])"
    async def endfont(pg): return await pg.evaluate(EF)
    _, r = await scene(b, "31e_etiquetas_final_fuente_leyenda", dv(V, "Mes", "Marca", ["Litros"], objects={"legend": {"seriesAs": "end", "fontFamily": "Courier New", "fontSize": 11,
                       "color": {"solid": {"color": "#C0392B"}}, "bold": True}}), extra=endfont)
    check("etiquetas al final con la fuente, el tamaño (11 pt = 14,7 px), el color y la negrita de la tarjeta Legend",
          len(r) == 9 and all(x[0].startswith("Courier New") and abs(float(x[1]) - 14.67) < 0.05 and x[2] == "#C0392B" and x[3] == "600" for x in r), str(r[:2]))
    _, r = await scene(b, "31f_etiquetas_final_por_defecto", dv(V, "Mes", "Marca", ["Litros"], objects={"legend": {"seriesAs": "end"}}), extra=endfont)
    check("etiquetas al final por defecto: cadena de la colección (Segoe UI…), 9 pt, peso normal", r and all("Segoe UI" in x[0] and x[3] == "400" for x in r), str(r[:1]))
    async def legcard(pg):
        fm = await pg.evaluate("() => __v.getFormattingModel()")
        sl = [x["uid"] for c in fm["cards"] if c["uid"] == "legend_card" for g in c["groups"] for x in g["slices"]]
        return sl, [c["uid"] for c in fm["cards"]]
    _, r = await scene(b, "31g_tarjeta_leyenda", dv(V, "Mes", "Marca", ["Litros"]), extra=legcard)
    check("tarjeta Legend con «Show series as» y el % de las etiquetas al final; sin tarjeta Series labels aparte",
          "legend_seriesAs" in r[0] and "legend_endPercent" in r[0] and "legend_fontFamily" in r[0] and "seriesLabels_card" not in r[1], str(r[0]))
    _, r = await scene(b, "31h_auto_opcion", dv(V, "Mes", "Marca", ["Litros"], objects={"legend": {"seriesAs": "auto"}}), extra=endl)
    check("Show series as = Auto (opción, no defecto): etiquetas al final cuando caben", len(r["el"]) == 9 and r["leg"] == 0, f"{len(r['el'])}/{r['leg']}")
    _, r = await scene(b, "31d_leyenda_y_final", dv(V, "Mes", "Marca", ["Litros"], objects={"legend": {"seriesAs": "both"}}), extra=endl)
    check("Both: leyenda y etiquetas al final", len(r["el"]) == 9 and r["leg"] == 9, f"{len(r['el'])}/{r['leg']}")
    # Líneas de referencia
    RF = "() => Array.from(document.querySelectorAll('.tcsc-refs text')).map(t => t.textContent)"
    async def refs(pg): return await pg.evaluate(RF)
    _, r = await scene(b, "32_referencias_stacked", dv(V, "Mes", "Marca", ["Litros"], objects={"referenceLines": {"constShow": True, "constValue": 1500000, "constLabel": "Target", "meanShow": True}}), extra=refs)
    check("referencias: constante «Target 1.50M» y media de los totales (1.55M)", any(x.startswith("Target") for x in r) and any(x.startswith("Average") and "1.55" in x for x in r), str(r))
    _, r = await scene(b, "32b_referencia_percent", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": "percent"}, "referenceLines": {"constShow": True, "constValue": 50, "meanShow": True}}), extra=refs)
    check("referencias en 100 %: constante en % (50%) y sin media", r == ["50%"], str(r))
    # Valor de la referencia: etiqueta del panel según el modo y texto de la línea (Tino, 28-11)
    async def refpanel(pg):
        fm = await pg.evaluate("() => __v.getFormattingModel()")
        sl = [x for c in fm["cards"] if c["uid"] == "referenceLines_card" for g in c["groups"] for x in g["slices"] if x["uid"] == "referenceLines_constValue"]
        txt = await pg.evaluate(RF)
        return (sl[0]["displayName"] if sl else None), txt
    for lay, val, want_lab, want_txt in (("percent", 50, "Value (%)", "50%"), ("stacked", 1500000, "Value", "1.50M"), ("stacked", 50, "Value", "50"), ("clustered", 300000, "Value", "300K")):
        _, r = await scene(b, f"32c_ref_valor_{lay}_{val}", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": lay}, "referenceLines": {"constShow": True, "constValue": val}}), extra=refpanel)
        check(f"referencia ({lay}, {val}): panel «{want_lab}» y línea «{want_txt}»", r[0] == want_lab and r[1] == [want_txt], str(r))
    _, r = await scene(b, "32d_ref_valor_es", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": "percent"}, "referenceLines": {"constShow": True, "constValue": 50}}), opts={"locale": "es-ES"}, extra=refpanel)
    check("referencia en español (100 %): panel «Valor (%)»", r[0] == "Valor (%)", str(r))
    # fx: regla por fila
    FX = "() => Array.from(new Set(Array.from(document.querySelectorAll('g[data-pt] rect.tcsc-hit')).map(r => r.getAttribute('fill'))))"
    async def fx(pg): return await pg.evaluate(FX)
    _, r = await scene(b, "33_fx_regla", dv(V, "Mes", "Marca", ["Litros"], rule=lambda row: "#C0392B" if row["Litros"] > 300000 else None), extra=fx)
    check("fx: la regla pinta los segmentos > 300 K en rojo; el resto, su serie", "#C0392B" in r and len(r) > 2, str(r))
    async def fxfm(pg):
        fm = await pg.evaluate("() => __v.getFormattingModel()")
        sl = [x for c in fm["cards"] if c["uid"] == "series_card" for g in c["groups"] for x in g["slices"] if x["uid"] == "series_cellColor"]
        return sl[0]["control"]["properties"]["descriptor"] if sl else None
    _, r = await scene(b, "33b_fx_descriptor", dv(V, "Mes", "Marca", ["Litros"]), extra=fxfm)
    check("fx: descriptor ConstantOrRule + selector comodín + altConstantValueSelector null", bool(r) and r.get("instanceKind") == 3 and "selector" in r and r.get("altConstantValueSelector", 1) is None, json.dumps(r)[:150])
    # Small multiples: eje de valores solo en la primera columna; títulos de eje pegados a sus etiquetas
    async def smax(pg):
        return await pg.evaluate("""() => Array.from(document.querySelectorAll('svg > g[transform]')).map(g => g.querySelectorAll('.tcsc-axis text').length)""")
    _, r = await scene(b, "34_sm_eje_primera_columna", dv(V, "Mes", "Marca", ["Litros"], panel="Canal"), extra=smax)
    check("SM (AFH | HOME): eje de valores solo en el primer panel", len(r) == 2 and r[0] > 0 and r[1] == 0, str(r))
    _, r = await scene(b, "34c_sm_9_zonas_1400x900", dv(V, "Mes", "Marca", ["Litros"], panel="Zona"), 1400, 900, extra=smax)
    check("SM (9 zonas, 3×3, 1400×900): eje de valores solo en la primera columna (3 paneles)", len([x for x in r if x > 0]) == 3, str(r))
    _, r = await scene(b, "34d_sm_barras", dv(V, "Zona", "Marca", ["Litros"], panel="Canal", objects={"smallMultiples": {"columns": 1}}), 900, 700, extra=smax)
    check("SM en barras (2 filas): eje de valores solo en la última fila", len(r) == 2 and r[0] == 0 and r[1] > 0, str(r))
    async def tdist(pg):
        return await pg.evaluate("""() => { const t = Array.from(document.querySelectorAll('.tcsc-axis-titles text')).find(x => !x.getAttribute('transform'));
            const lab = Array.from(document.querySelectorAll('.tcsc-catlabels text')).map(x => x.getBoundingClientRect().bottom);
            return t ? t.getBoundingClientRect().top - Math.max(...lab) : null; }""")
    _, r = await scene(b, "34b_titulo_categorias_cerca", dv(V, "Mes", "Marca", ["Litros"], panel="Canal", objects={"categoryAxis": {"showTitle": True}, "valueAxis": {"showTitle": True}}), extra=tdist)
    check("título del eje de categorías pegado a sus etiquetas (< 6 px)", r is not None and -2 <= r < 6, str(r))
    # Compare with (Pro): cambio de mezcla
    LB = "() => Array.from(document.querySelectorAll('.tcsc-change')).map(t => t.textContent)"
    async def chg(pg): return await pg.evaluate(LB)
    _, r = await scene(b, "35_compare_percent_pp", dv(V, "Mes", "Marca", ["Litros"], cmp="Litros AA", objects={"chart": {"layout": "percent"}}), extra=chg)
    check("Compare en 100 %: segunda línea con Δ pp", len(r) > 10 and all("pp" in x or x == "new" for x in r), str(r[:6]))
    _, r = await scene(b, "35b_compare_stacked_valor", dv(V, "Mes", "Marca", ["Litros"], cmp="Litros AA"), extra=chg)
    check("Compare en Stacked: Δ valor con signo", len(r) > 5 and all(x[0] in "+-−" or x == "new" for x in r), str(r[:6]))
    async def newtip(pg):
        await pg.evaluate("() => { const g = Array.from(document.querySelectorAll('g[data-pt]')).find(g => /Caf/.test(g.getAttribute('aria-label')) && /2026-03/.test(g.getAttribute('aria-label'))); if (g) g.dispatchEvent(new MouseEvent('mousemove', {bubbles:true, clientX:40, clientY:40})); }")
        return await pg.evaluate("() => __tips.length ? __tips[__tips.length-1] : []")
    _, r = await scene(b, "35c_compare_new", dv(V, "Mes", "Marca", ["Litros"], cmp="Litros AA", objects={"series": {"maxSeries": 10}}), extra=newtip)
    check("Compare: Cafè Nord en marzo = «new» en el tooltip", any(i["displayName"] == "Change" and i["value"] == "new" for i in r), str([(i["displayName"], i["value"]) for i in r][-4:]))
    async def endcmp(pg): return await pg.evaluate("() => Array.from(document.querySelectorAll('.tcsc-endlabel text')).map(t => t.textContent)")
    _, r = await scene(b, "35d_compare_etiquetas_final", dv(V, "Mes", "Marca", ["Litros"], cmp="Litros AA", objects={"chart": {"layout": "percent"}, "legend": {"seriesAs": "end"}}), extra=endcmp)
    check("Compare en etiquetas al final: «nombre % · cambio» (texto neutro si cuota y valor van al revés)", r and all("·" in x for x in r) and not any("parad" in x.lower() for x in r), str(r[:4]))
    # Etiquetas al final con Compare en 100 % a 440 / 470 / 520 px: nunca se cortan (forma corta del cambio o vuelve la leyenda)
    async def endw(pg): return await pg.evaluate("() => ({ el: Array.from(document.querySelectorAll('.tcsc-endlabel text')).map(t => t.textContent), leg: document.querySelectorAll('.tcsc-legend g[data-series]').length })")
    for w in (440, 470, 520):
        tt, r = await scene(b, f"35f_compare_final_{w}", dv(V, "Mes", "Marca", ["Litros"], cmp="Litros AA", objects={"chart": {"layout": "percent"}, "legend": {"seriesAs": "end"}}), w, 380, extra=endw)
        out = [x["t"] for x in tt if x["r"]["width"] > 0 and (x["r"]["right"] > w + 0.5 or x["r"]["left"] < -0.5)]
        iso = [x for x in r["el"] if x.startswith("Isonord")]
        check(f"etiquetas al final con Compare a {w} px: ningún texto fuera; cada serie identificada (etiqueta o leyenda)",
              not out and (len(r["el"]) == 9 or r["leg"] >= 9), f"fuera={out} etiquetas={len(r['el'])} leyenda={r['leg']} Isonord={iso}")
    async def order(pg): return await pg.evaluate("() => Array.from(document.querySelectorAll('.tcsc-endlabel text, .tcsc-legend g[data-series] text')).map(t => t.textContent)")
    _, r = await scene(b, "35e_orden_por_cambio", dv(V, "Mes", "Marca", ["Litros"], cmp="Litros AA", objects={"chart": {"stackOrder": "change"}, "legend": {"seriesAs": "legend"}}), extra=order)
    check("Sort by change (Pro): la pila cambia de orden respecto al total", bool(r) and r[:4] != ["Aigua Serena", "Nord Cola", "Nord", "Nord 0,0"], str(r[:4]))
    # Serie a la base (Pro)
    async def base(pg):
        first = await pg.evaluate("() => { const segs = Array.from(document.querySelectorAll('g[data-pt]')).filter(g => g.getAttribute('data-ci') === '0' && g.getAttribute('data-si') === '0'); return segs.map(g => g.getAttribute('data-ser')); }")
        ops = await pg.evaluate("() => Array.from(new Set(Array.from(document.querySelectorAll('g[data-pt] rect.tcsc-hit')).map(r => r.getAttribute('fill-opacity'))))")
        return first, ops
    _, r = await scene(b, "36_serie_base", dv(V, "Mes", "Marca", ["Litros"], objects={"series": {"baseline": "Nord Cola"}, "legend": {"seriesAs": "legend"}}), extra=base)
    check("Baseline series «Nord Cola»: en la base y las demás atenuadas", r[0] == ["s:Nord Cola"] and "0.4" in r[1], str(r))
    async def basehover(pg):
        await pg.evaluate("() => { const it = Array.from(document.querySelectorAll('.tcsc-legend g[data-series]')).find(g => g.getAttribute('data-series') === 's:Fruitia'); it.dispatchEvent(new MouseEvent('mouseenter')); }")
        await pg.wait_for_timeout(150)
        await pg.screenshot(path=os.path.join(OUT, "36b_serie_base_hover_leyenda.png"))
        a = await pg.evaluate("() => ({ first: Array.from(document.querySelectorAll('g[data-pt]')).find(g => g.getAttribute('data-ci') === '0' && g.getAttribute('data-si') === '0').getAttribute('data-ser'), leg0: document.querySelector('.tcsc-legend g[data-series]').getAttribute('data-series'), ev: __ev.join('') })")
        await pg.evaluate("() => { const it = Array.from(document.querySelectorAll('.tcsc-legend g[data-series]')).find(g => g.getAttribute('data-series') === 's:Fruitia'); it.dispatchEvent(new MouseEvent('mouseleave')); }")
        await pg.wait_for_timeout(150)
        a["after"] = await pg.evaluate("() => Array.from(document.querySelectorAll('g[data-pt]')).find(g => g.getAttribute('data-ci') === '0' && g.getAttribute('data-si') === '0').getAttribute('data-ser')")
        return a
    _, r = await scene(b, "36b_serie_base_hover", dv(V, "Mes", "Marca", ["Litros"], objects={"legend": {"seriesAs": "legend"}}), extra=basehover)
    check("vista previa de la serie base al pasar por la leyenda: baja Fruitia, la leyenda no se mueve, vuelve al salir, sin eventos de render",
          r["first"] == "s:Fruitia" and r["leg0"] == "s:Aigua Serena" and r["after"] == "s:Aigua Serena" and r["ev"] == "SF", str(r))
    # Estilos de la colección
    for st in ("boardroom", "ledger", "editorial", "signal", "aurora", "terrace"):
        await scene(b, f"37_estilo_{st}", dv(V, "Mes", "Marca", ["Litros"], objects={"style": {"template": st}, "chart": {"layout": "percent"}}))
    await hito11(b)


async def hito11(b):
    """1.1 (OKviz F13, FT.BAR04, FC.CART07, FC.CART08): ocultar ceros, marcadores, tendencia y copiar formato."""
    meses = sorted(V["Mes"].astype(str).unique())
    marcas = sorted(V["Marca"].unique())
    V0 = V.copy()
    V0.loc[V0["Marca"] == marcas[0], "Litros"] = 0          # una serie entera a cero
    V0.loc[V0["Mes"].astype(str) == meses[-1], "Litros"] = 0  # la última columna entera a cero
    CNT = "() => ({ hit: document.querySelectorAll('rect.tcsc-hit').length, pts: document.querySelectorAll('g[data-pt]').length, cats: Array.from(document.querySelectorAll('.tcsc-catlabels text')).map(t => t.textContent), zeroTxt: Array.from(document.querySelectorAll('svg text')).filter(t => /^0(\\.0+)?$/.test(t.textContent.trim())).length })"
    async def cnt(pg): return await pg.evaluate(CNT)
    _, r0 = await scene(b, "38_ceros_visibles", dv(V0, "Mes", "Marca", ["Litros"]), extra=cnt)
    _, r1 = await scene(b, "38b_ceros_ocultos", dv(V0, "Mes", "Marca", ["Litros"], objects={"chart": {"hideZeros": True}}), extra=cnt)
    nm, nb = len(meses), len(marcas)
    check("Ocultar ceros: quita la columna que es cero entera y no pinta segmentos ni etiquetas a cero",
          len(r1["cats"]) == len(r0["cats"]) - 1 and r1["pts"] <= r0["pts"] and r1["zeroTxt"] == 0,
          f"antes {r0}, después {r1}")
    _, r2 = await scene(b, "38c_ceros_100", dv(V0, "Mes", "Marca", ["Litros"], objects={"chart": {"hideZeros": True, "layout": "percent"}}), extra=cnt)
    _, r3 = await scene(b, "38d_ceros_clustered", dv(V0, "Mes", "Marca", ["Litros"], objects={"chart": {"hideZeros": True, "layout": "clustered"}}), extra=cnt)
    check("Ocultar ceros también en 100 % y Clustered", r2["hit"] == r1["hit"] and r3["hit"] == r1["hit"], f"{r2['hit']} {r3['hit']}")
    MK = """() => { const m = Array.from(document.querySelectorAll('.tcsc-marker')); const t = Array.from(document.querySelectorAll('text.tcsc-total'));
        const ov = m.some(e => { const a = e.getBoundingClientRect(); return t.some(x => { const b = x.getBoundingClientRect(); return a.left < b.right && a.right > b.left && a.top < b.bottom - 1 && a.bottom > b.top + 1; }); });
        return { n: m.length, tag: m.length ? m[0].tagName : '', ov, tot: t.length }; }"""
    async def mk(pg): return await pg.evaluate(MK)
    for shape, tag in (("circle", "circle"), ("square", "rect"), ("diamond", "path")):
        _, r = await scene(b, f"39_marcadores_{shape}", dv(V, "Mes", "Marca", ["Litros"], objects={"totals": {"markers": True, "markerShape": shape, "markerSize": 8}}), extra=mk)
        check(f"Marcadores {shape}: uno por columna, sin pisar el total", r["n"] == nm and r["tag"] == tag and not r["ov"], str(r))
    _, r = await scene(b, "39b_marcadores_barras", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"orientation": "bars"}, "totals": {"markers": True}}), extra=mk)
    check("Marcadores en barras: sin pisar el total", r["n"] == nm and not r["ov"], str(r))
    _, r = await scene(b, "39c_marcadores_percent", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": "percent"}, "totals": {"markers": True}}), extra=mk)
    check("Marcadores solo en Stacked (en 100 % no)", r["n"] == 0, str(r))
    TR = "() => Array.from(document.querySelectorAll('polyline.tcsc-trend')).map(p => p.getAttribute('points').split(' ').length)"
    async def tr(pg): return await pg.evaluate(TR)
    _, r = await scene(b, "40_tendencia_lineal", dv(V, "Mes", "Marca", ["Litros"], objects={"trend": {"show": True}}), extra=tr)
    check("Tendencia lineal: una recta (2 puntos)", r == [2], str(r))
    _, r = await scene(b, "40b_tendencia_movil", dv(V, "Mes", "Marca", ["Litros"], objects={"trend": {"show": True, "type": "moving", "period": 3}}), extra=tr)
    check("Media móvil de 3: n-2 puntos", r == [nm - 2], str(r))
    _, r = await scene(b, "40c_tendencia_sm", dv(V, "Mes", "Marca", ["Litros"], panel="Canal", objects={"trend": {"show": True}, "totals": {"markers": True}}), extra=tr)
    check("Tendencia en small multiples: una por panel", len(r) == V["Canal"].nunique(), str(r))
    _, r = await scene(b, "40d_tendencia_clustered", dv(V, "Mes", "Marca", ["Litros"], objects={"chart": {"layout": "clustered"}, "trend": {"show": True}}), extra=tr)
    check("Tendencia solo en Stacked (en Clustered no)", r == [], str(r))
    # Copiar formato: el panel solo editando y con el interruptor; la lista blanca no lleva lo que cambia la lectura
    PF = "() => { const el = document.querySelector('.tcviz-formato, [class*=formato]'); const g = document.querySelector('.tcsc-guide'); return { on: !!el, guia: !!(g && g.childElementCount), txt: el ? el.textContent.slice(0, 80) : '' }; }"
    async def pf(pg): return await pg.evaluate(PF)
    _, r = await scene(b, "41_copiar_formato_edicion", dv(V, "Mes", "Marca", ["Litros"], objects={"style": {"copyFormat": True}}), view=1, extra=pf)
    check("Copiar formato: panel al editar con el interruptor, sin la guía encima", r["on"] and not r["guia"], str(r))
    _, r = await scene(b, "41b_copiar_formato_lectura", dv(V, "Mes", "Marca", ["Litros"], objects={"style": {"copyFormat": True}}), view=0, extra=pf)
    check("Copiar formato: nunca en lectura", not r["on"], str(r))
    SPEC = "() => JSON.stringify(Object.keys(__v.formatSpec()).sort()) + '|' + JSON.stringify(__v.formatSpec().chart || {}) + '|' + JSON.stringify(__v.formatSpec().labels || {})"
    async def spec(pg): return await pg.evaluate(SPEC)
    _, r = await scene(b, "41c_lista_blanca", dv(V, "Mes", "Marca", ["Litros"]), view=1, extra=spec)
    check("Lista blanca: sin layout, totalShows, unidades, Compare ni accesibilidad; con fuentes y tendencia",
          '"layout"' not in r and "totalShows" not in r and '"units"' not in r and "compare" not in r.split("|")[0] and "accessibility" not in r.split("|")[0]
          and '"fontSize"' in r and "trend" in r.split("|")[0] and "hideZeros" in r, r[:300])


async def run_free(b):
    await scene(b, "20_free_edicion_sm_marca", dv(V, "Mes", "Marca", ["Litros"], panel="Canal"), opts={"license": True}, view=1)
    async def wm(pg): return await pg.evaluate("() => getComputedStyle(document.querySelector('.tcviz-wm')).display")
    _, r = await scene(b, "21_free_lectura", dv(V, "Mes", "Marca", ["Litros"], panel="Canal"), opts={"license": True}, view=0, extra=wm)
    check("Free en lectura: sin marca de agua (resultado gratuito)", r == "none", r)
    async def wmtxt(pg): return await pg.evaluate("() => { const e = document.querySelector('.tcviz-wm'); return [getComputedStyle(e).display, e.textContent, document.querySelectorAll('.tcsc-change').length]; }")
    _, r = await scene(b, "22_free_compare_edicion", dv(V, "Mes", "Marca", ["Litros"], cmp="Litros AA", objects={"chart": {"layout": "percent"}}), opts={"license": True}, view=1, extra=wmtxt)
    check("Free editando con Compare: marca de agua «change in mix» y vista previa del cambio", r[0] == "flex" and "change in mix" in r[1] and r[2] > 0, str(r))
    _, r = await scene(b, "23_free_compare_lectura", dv(V, "Mes", "Marca", ["Litros"], cmp="Litros AA", objects={"chart": {"layout": "percent"}}), opts={"license": True}, view=0, extra=wmtxt)
    check("Free en lectura con Compare: gratis exacto (sin cambio ni marca)", r[0] == "none" and r[2] == 0, str(r))
    async def npan(pg): return await pg.evaluate("() => [document.querySelectorAll('svg > g[transform]').length, document.querySelector('.tcsc-note').textContent]")
    _, r = await scene(b, "24_free_sm_preview_limitada", dv(V, "Mes", "Marca", ["Litros"], panel="Zona"), opts={"license": True}, view=1, extra=npan)
    check("Free editando con SM (9 zonas): vista previa limitada a 4 paneles con nota", r[0] == 4 and "4 of 9" in r[1], str(r))


async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await (run_free(b) if MODE == "free" else run_pro(b))
        await b.close()
    bad = [n for n, ok in results if not ok]
    print(f"\n{len(results) - len(bad)}/{len(results)} OK" + ("" if not bad else "  FALLAN: " + "; ".join(bad)))


asyncio.run(main())
