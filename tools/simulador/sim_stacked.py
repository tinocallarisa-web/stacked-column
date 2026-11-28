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


def dv(df, axis, legend, measures, roles=None, objects=None, hl=None, panel=None, cmp=None):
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


TEXTS = """() => Array.from(document.querySelectorAll('svg text')).map(t => ({ t: t.textContent, r: t.getBoundingClientRect().toJSON(),
    cls: (t.closest('g[class]') || {}).getAttribute ? t.closest('g[class]').getAttribute('class') : '' }))"""


async def scene(b, name, d, W=900, H=520, opts=None, view=0, extra=None):
    pg, errs = await page(b, W, H, opts or {})
    await update(pg, d, W, H, view)
    await pg.screenshot(path=os.path.join(OUT, name + ".png"))
    tt = await pg.evaluate(TEXTS)
    out = [x["t"] for x in tt if x["r"]["width"] > 0 and (x["r"]["left"] < -1 or x["r"]["top"] < -1 or x["r"]["right"] > W + 1 or x["r"]["bottom"] > H + 1)]
    ell = [x["t"] for x in tt if "…" in (x["t"] or "") and x["cls"] in ("tcsc-labels", "tcsc-totals")]
    ev = await pg.evaluate("() => __ev.join('')")
    check(f"{name}: render 1:1, sin errores, textos dentro, sin «…» en etiquetas/totales", ev == "SF" and not errs and not out and not ell,
          f"ev={ev} fuera={out[:3]} elipsis={ell[:3]} {errs[:2]}")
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
    check("Otros con 8 series + Others (10 marcas, Show at most 8)", "Others" in leg and len([x for x in leg if x]) == 9, str(leg))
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
    check("SM: título con la fuente, el tamaño (14 pt = 18,7 px) y sin negrita del panel", bool(t) and t[0] == "Courier New" and abs(float(t[1]) - 18.67) < 0.1 and t[2] == "400", str(t))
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
          vt and ct and vt[0][1] == "Courier New" and vt[0][2] == "#C0392B" and ct[0][1] == "Georgia" and ct[0][2] == "#1F7A4D" and abs(float(vt[0][4]) - 13.33) < 0.05, str(r))
    _, r = await scene(b, "18b_titulos_eje_barras", dv(V, "Mes", "Marca", ["Litros"], objects=dict(ax, chart={"orientation": "bars"})), extra=tit)
    vt = [x for x in r if not x[3]]; ct = [x for x in r if x[3]]
    check("títulos de eje (barras): el de valores abajo y el de categorías girado, cada uno con lo de su eje",
          vt and ct and vt[0][1] == "Courier New" and vt[0][2] == "#C0392B" and ct[0][1] == "Georgia" and ct[0][2] == "#1F7A4D", str(r))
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


async def run_free(b):
    await scene(b, "20_free_edicion_sm_marca", dv(V, "Mes", "Marca", ["Litros"], panel="Canal"), opts={"license": True}, view=1)
    async def wm(pg): return await pg.evaluate("() => getComputedStyle(document.querySelector('.tcviz-wm')).display")
    _, r = await scene(b, "21_free_lectura", dv(V, "Mes", "Marca", ["Litros"], panel="Canal"), opts={"license": True}, view=0, extra=wm)
    check("Free en lectura: sin marca de agua (resultado gratuito)", r == "none", r)


async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await (run_free(b) if MODE == "free" else run_pro(b))
        await b.close()
    bad = [n for n, ok in results if not ok]
    print(f"\n{len(results) - len(bad)}/{len(results)} OK" + ("" if not bad else "  FALLAN: " + "; ".join(bad)))


asyncio.run(main())
