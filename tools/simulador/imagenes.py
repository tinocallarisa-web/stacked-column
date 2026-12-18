# -*- coding: utf-8 -*-
"""Capturas del visual para las imágenes de la ficha (AppSource y web), con el bundle real de la build de prueba.

Necesita la build de capturas (Pro forzado, sin sello):   node build-test.js --capturas
Luego:   python tools/simulador/imagenes.py   →   tools/simulador/capturas/ficha_*.png
y        python tools/gen_infographic.py      →   assets/infographic*.png, assets/Screenshot_1..5.png

Datos: StackedColumn_Dataset.xlsx (Begudes Nord, empresa ficticia), agregados como los entrega Power BI (dv() de
sim_stacked.py). Paleta: dataColors del tema TCViz (datos/demo_rtm/tema/TCViz.json), como en el resto de capturas.
Rechazo Treemap 25-11 (100.3.2.2, imágenes ilegibles): el visual se captura a tamaño de informe con dpr 3 y se coloca
en la plantilla de 1366x768 ampliado, para que su texto quede por encima de ~12 px.
"""
import asyncio, io, os, re
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
# Lo común de sim_stacked.py (dv, STUB, DROP, GUID, datos) sin ejecutar sus casos.
_src = io.open(os.path.join(HERE, "sim_stacked.py"), encoding="utf-8").read()
NS = {"__file__": os.path.join(HERE, "sim_stacked.py"), "__name__": "sim_stacked_lib"}
exec(compile(_src[:_src.index("results = []")], "sim_stacked.py", "exec"), NS)
dv, V, DT, VS, STUB, DROP, GUID = (NS[k] for k in ("dv", "V", "DT", "VS", "STUB", "DROP", "GUID"))
OUT = os.path.join(HERE, "capturas")
PAL = ['#2B6CB0', '#3E9C5B', '#D9A21B', '#C0392B', '#7A5FA8', '#5B9BD5', '#8BBF6A', '#E3B85A', '#6B6A63', '#A9C4E2', '#B5DABE', '#F0D9A0']


async def shot(b, name, d, W, H, opts=None, view=0, hover=None, dpr=3):
    pg = await b.new_page(viewport={"width": W, "height": H}, device_scale_factor=dpr)
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.set_content(f"<html><body style='margin:0;background:#FFFFFF'><div id='host' style='position:relative;width:{W}px;height:{H}px;overflow:hidden'></div></body></html>")
    await pg.add_style_tag(path=os.path.join(DROP, "visual.css"))
    await pg.add_script_tag(content=STUB)
    await pg.add_script_tag(path=os.path.join(DROP, "visual.js"))
    o = dict({"pal": PAL}, **(opts or {}))
    await pg.evaluate("([g, o]) => { window.__v = powerbi.visuals.plugins[g].create({ element: document.getElementById('host'), host: __mkHost(o) }); }", [GUID, o])
    await pg.evaluate("([dv, W, H, vm]) => __v.update({ dataViews: [dv], viewport: {width: W, height: H}, type: 2, operationKind: 0, viewMode: vm })", [d, W, H, view])
    await pg.wait_for_timeout(400)
    if hover:
        await pg.evaluate("(s) => { const g = document.querySelector(`g[data-pt][data-ser=\"${s}\"]`); if (g) g.dispatchEvent(new MouseEvent('mouseenter')); }", hover)
        await pg.wait_for_timeout(150)
    await pg.screenshot(path=os.path.join(OUT, name + ".png"))
    wm = await pg.evaluate("() => { const e = document.querySelector('.tcviz-wm'); return e ? getComputedStyle(e).display : 'none'; }")
    await pg.close()
    print(f"  {name}.png {W}x{H}" + (f"  ERRORES {errs[:2]}" if errs else "") + ("  (marca de agua visible)" if wm != "none" else ""))


def mes(d):
    """El eje Mes con el formato que Power BI da a una columna de mes («Jan 2026»); el simulador lo pasa como texto ISO."""
    import pandas as pd
    c = d["categorical"]["categories"][0]
    c["values"] = [pd.to_datetime(v).strftime("%b %Y") for v in c["values"]]
    return d


async def main():
    os.makedirs(OUT, exist_ok=True)
    A = lambda **k: mes(dv(V, "Mes", "Marca", ["Litros"], **k))
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # Infografía principal (imagen central, se amplía a ~852x300)
        await shot(b, "ficha_central", A(objects={"chart": {"layout": "percent"}, "legend": {"seriesAs": "end"}}), 640, 225)
        # 1. 100 %: total real atenuado, conectores con la banda de una serie y etiquetas al final
        await shot(b, "ficha_percent", A(objects={"chart": {"layout": "percent"}, "legend": {"seriesAs": "end"}}), 660, 400, hover="s:Nord Cola")
        # 2. Totales honestos: negativos con neto, y «Otros» con 84 distribuidores
        await shot(b, "ficha_negativos", mes(dv(V, "Mes", "Marca", [VS])), 440, 330)
        await shot(b, "ficha_otros", dv(DT, "Marca", "Distribuidor", ["Litros"]), 440, 330)
        # 3. Pro: cambio de mezcla contra el año anterior
        await shot(b, "ficha_mezcla", A(cmp="Litros AA", objects={"chart": {"layout": "percent"}, "legend": {"seriesAs": "end"}}), 660, 400)
        # 4. Pro: small multiples por canal con un estilo de la colección
        await shot(b, "ficha_sm", A(panel="Canal", objects={"style": {"template": "boardroom"}}), 760, 380)
        # 5. Tamaños: el mismo visual grande, mediano y pequeño
        for nm, (w, h) in {"l": (560, 330), "m": (360, 215), "s": (240, 140)}.items():
            await shot(b, "ficha_size_" + nm, A(), w, h)
        # 6. 1.1: tendencia (media móvil de 3 meses) y marcadores en los totales, gratis
        await shot(b, "ficha_tendencia", A(objects={"trend": {"show": True, "type": "moving", "period": 3}, "totals": {"markers": True, "markerShape": "circle", "markerSize": 7}, "labels": {"show": False}, "legend": {"seriesAs": "end"}}), 660, 400)
        await shot(b, "ficha_tendencia_lineal", A(objects={"trend": {"show": True, "type": "linear"}, "totals": {"markers": True, "markerShape": "diamond"}, "labels": {"show": False}}), 440, 300)
        # Infografía Free / Pro
        await shot(b, "ficha_free", A(), 440, 320)
        await shot(b, "ficha_pro", A(cmp="Litros AA", objects={"chart": {"layout": "percent"}, "legend": {"seriesAs": "end", "endPercent": False}, }), 520, 360)
        await b.close()


asyncio.run(main())
