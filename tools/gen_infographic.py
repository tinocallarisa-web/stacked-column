# -*- coding: utf-8 -*-
"""Infografías y capturas de la ficha de Stacked Column & Bar Chart (1366x768, assets/) con la plantilla común de la web.

El contenido sale de docs/WEBSITE-PRODUCT-PAGE.md (la entrada de data.jsx): se corrige la ficha, no la imagen.
Las imágenes del visual son del simulador (tools/simulador/imagenes.py), que pinta el bundle real de la build de
capturas con StackedColumn_Dataset.xlsx (Begudes Nord); ninguna lleva la marca de agua "Pro preview".

    node build-test.js --capturas && python tools/simulador/imagenes.py && python tools/gen_infographic.py
Salida: assets/infographic.png, infographic-pro.png, Screenshot_1..6.png. Los HTML intermedios y las copias 2x van a
una carpeta temporal (no se escribe nada en C:\\tcviz\\web ni en datos/).

Rechazo Treemap 25-11 (100.3.2.2): ninguna imagen con texto del visual por debajo de ~12 px a 1366x768 y nunca
rejillas de miniaturas. Las capturas son de 440-760 px lógicos y se colocan a escala >= 1.
"""
import html, json, os, re, shutil, subprocess, sys, tempfile
sys.path.insert(0, r"C:\tcviz\datos\demo_rtm")
import infografias as I
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAP = os.path.join(ROOT, "tools", "simulador", "capturas")
ASSETS = os.path.join(ROOT, "assets")
md = open(os.path.join(ROOT, "docs", "WEBSITE-PRODUCT-PAGE.md"), encoding="utf-8").read()
js = re.search(r"```js\n(.*?)\n```", md, re.S).group(1).strip().rstrip(",")
r = subprocess.run(["node", "-e", "process.stdout.write(JSON.stringify(eval('(' + require('fs').readFileSync(0,'utf8') + ')')))"],
                   input=js, capture_output=True, text=True, encoding="utf-8", check=True)
P = json.loads(r.stdout)
e = html.escape
CSS = I.CSS % {"pop": I.uri(os.path.join(I.BASE, "tema", "Poppins"))}
LOGO = I.uri(os.path.join(I.WEB, "logos", "tcviz-logo-light.svg"))
cap = lambda n: I.uri(os.path.join(CAP, n + ".png"))
TMP = tempfile.mkdtemp()
I.OUT = TMP


def render(h_html, png1x):
    png2x = os.path.join(TMP, os.path.basename(png1x).replace(".png", "@2x.png"))
    subprocess.run([I.EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2",
                    "--allow-file-access-from-files", f"--screenshot={png2x}", "--window-size=1366,768", I.uri(h_html)],
                   capture_output=True, timeout=90)
    Image.open(png2x).convert("RGB").resize((1366, 768), Image.LANCZOS).save(png1x, optimize=True)
    # Partner Center pide 1280x720 desde el 29-11-2026: misma imagen reducida desde la 2x (proporción casi idéntica)
    d1280 = os.path.join(ASSETS, "1280x720"); os.makedirs(d1280, exist_ok=True)
    Image.open(png2x).convert("RGB").resize((1280, 720), Image.LANCZOS).save(os.path.join(d1280, os.path.basename(png1x)), optimize=True)
    print("  ", os.path.relpath(png1x, ROOT))


def cabecera(titulo, sub, tier='<span class="pill free">Free</span><span class="pill pro">Pro</span>'):
    return (f'<div class="cab"><img class="logo" src="{LOGO}"><div class="sep"></div>'
            f'<div><h1>{e(titulo)}</h1><p>{e(sub)}</p></div><div class="tier">{tier}</div></div><div class="raya"></div>')


PIE = (f'<div class="fin"><span>tcviz.com · Power BI custom visual · {e(P["name"])}</span>'
       f'<span>Sample data: Begudes Nord, a fictitious drinks company</span></div>')
FREE = '<span class="pill free">Free</span>'
PRO = '<span class="pill pro">Pro</span>'


def pagina(nombre, cuerpo, extra_css=""):
    h = os.path.join(TMP, nombre + ".html")
    open(h, "w", encoding="utf-8").write(f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}{extra_css}</style></head><body>{cuerpo}</body></html>')
    return h


try:
    # 1. Plantilla común de la web, con el 100 % y sus totales como imagen central
    shutil.copy(os.path.join(CAP, "ficha_central.png"), os.path.join(TMP, "central_99.png"))
    exp, I.EXP = I.EXP, TMP
    ficha = I.ficha(P, 99, "What is each total made of, and how does the mix change?")
    # 6 campos: la plantilla común reserva 31 px por campo y la fila Tooltips quedaba cortada → filas más juntas solo aquí
    ficha = ficha.replace("</style>", ".rol{margin-bottom:1px}.izq .campos{padding:10px 16px}.izq .campos h2{margin-bottom:4px}</style>", 1)
    I.EXP = exp
    assert "Power BI Desktop, TCViz theme" in ficha   # la imagen es del simulador, no de Desktop
    h1 = os.path.join(TMP, "stacked-column-infographic.html")
    open(h1, "w", encoding="utf-8").write(ficha.replace("Power BI Desktop, TCViz theme", "drawn by the visual, TCViz theme colours"))
    render(h1, os.path.join(ASSETS, "infographic.png"))

    # 2. Free frente a Pro con el mismo dato
    DOS = """.dos{position:absolute;left:24px;right:24px;top:115px;bottom:40px;display:grid;grid-template-columns:0.85fr 1.15fr;gap:16px}
.dos .card{padding:14px 16px;display:flex;flex-direction:column}
.dos img{width:100%;max-height:455px;object-fit:contain;object-position:left top;border-radius:4px;display:block}
.dos h2{font-size:16px} .dos .f h2{color:#3E9C5B} .dos .p h2{color:#2B6CB0}
.dos ul{list-style:none;margin-top:auto;padding-top:10px;columns:2;column-gap:18px}
.dos li{font-size:12.5px;line-height:1.35;padding-left:16px;position:relative;margin-bottom:6px;break-inside:avoid}
.dos .f li:before{content:'✓';color:#3E9C5B;position:absolute;left:0;font-weight:700}
.dos .p li:before{content:'+';color:#2B6CB0;position:absolute;left:0;font-weight:700}
.sub{font-size:12.5px;color:#666;margin:-4px 0 8px}"""
    free_items = ["Stacked, 100% and Clustered, columns or bars", "Totals always, also above 100% columns", "Net totals with negative values",
                  "One stable Others for the smallest series", "Series lines and labels that fit", "Reference lines, fx, filtering, bookmarks"]
    li = lambda xs: "".join(f"<li>{e(x)}</li>" for x in xs)
    h2 = pagina("stacked-column-infographic-pro", cabecera("Free shows the mix. Pro shows how it changed.", f'{P["name"]} — the same data, without and with a licence.') + f"""
<div class="dos">
<div class="card f"><h2>Free — a complete stacked chart</h2><div class="sub">Litres by month and brand, with the total on every column.</div>
<img src="{cap('ficha_free')}"><ul>{li(free_items)}</ul></div>
<div class="card p"><h2>Pro — the change in mix</h2><div class="sub">The same columns at 100%, each brand against last year, in points of share.</div>
<img src="{cap('ficha_pro')}"><ul>{li(P["freemium"]["pro"][:6])}</ul></div>
</div>
<div class="fin"><span>tcviz.com · Power BI custom visual · {e(P["name"])}</span><span>Without a licence, Pro features are drawn working under a "Pro preview" watermark while you edit.</span></div>""", DOS)
    render(h2, os.path.join(ASSETS, "infographic-pro.png"))

    # 3. Capturas de la ficha: una idea por imagen
    UNA = """.una{position:absolute;left:24px;right:24px;top:112px;bottom:40px;display:flex;gap:16px}
.una .card{padding:14px;display:flex;align-items:center;justify-content:center;flex:1;min-width:0}
.una img{max-width:100%;max-height:100%;display:block}
.una .lado{flex:0 0 290px;flex-direction:column;align-items:flex-start;justify-content:flex-start}
.una .lado h2{font-size:17px;margin-bottom:8px} .una .lado p{font-size:13.5px;line-height:1.45;color:#444;margin-bottom:10px}
.par{position:absolute;left:24px;right:24px;top:112px;bottom:40px;display:grid;grid-template-columns:1fr 1fr;gap:16px}
.par .card{padding:12px;display:flex;flex-direction:column;min-height:0}
.par img{width:100%;display:block} .par b{font-size:14px;color:#444;margin-bottom:4px} .par p{font-size:13px;color:#555;margin-top:8px;line-height:1.4}
.tres{position:absolute;left:24px;right:24px;top:112px;bottom:40px;display:grid;grid-template-columns:1.55fr 1fr;grid-template-rows:1fr 1fr;gap:14px}
.tres .card{padding:10px;display:flex;flex-direction:column;align-items:flex-start;min-height:0;overflow:hidden}
.tres .l{grid-row:1 / span 2}
.tres b{font-size:12.5px;margin-bottom:6px;color:#555}"""

    def una(n, titulo, sub, img, lado_h, lado_p, tier=None):
        ps = "".join(f"<p>{e(x)}</p>" for x in lado_p)
        h = pagina(f"stacked-column-shot-{n}", cabecera(titulo, sub, *( [tier] if tier else [])) + f"""<div class="una"><div class="card"><img src="{cap(img)}"></div>
<div class="card lado"><h2>{e(lado_h)}</h2>{ps}</div></div>""" + PIE, UNA)
        render(h, os.path.join(ASSETS, f"Screenshot_{n}.png"))

    una(1, "What is each total made of?", "100% stacked with the real total above every column, series lines and the series named at the end.",
        "ficha_percent", "Both readings, in one chart",
        ["Every column is 100%, so the shares compare — and the dimmed total on top still says how big each month was.",
         "Series lines join the stacks; hover a series and its band fills between the columns.",
         "The series are named at the end of the last column with their share, or a legend at the top (the default).",
         "Labels are written only where they fit, never cut with \"…\"."], FREE)
    h2s = pagina("stacked-column-shot-2", cabecera("Totals you can trust", "Negative values give a net total marked \"net\"; dozens of series are added up in one stable Others.", FREE) + f"""
<div class="par"><div class="card"><b>Stock change by month: positives up, negatives down, the net total marked</b><img src="{cap('ficha_negativos')}">
<p>In 100% stacked, negative values cannot be a share: they are left out and counted in a note under the chart.</p></div>
<div class="card"><b>84 distributors: 8 named, the rest in one Others</b><img src="{cap('ficha_otros')}">
<p>Others is the same set in every bar, layout and panel; its tooltip lists its five largest members.</p></div></div>""" + PIE, UNA)
    render(h2s, os.path.join(ASSETS, "Screenshot_2.png"))
    una(3, "How did the mix change?", "Compare with (Pro): every series against last year, in points of share at 100% or in value when stacked.",
        "ficha_mezcla", "Gained share, or just grew?",
        ["Add last year's measure to Compare with: each series says how many points of share it gained or lost.",
         "When share and value move in opposite directions, the label says both, as plain text.",
         "Series that are new or gone are named, not dropped.",
         "Order the stack by the change in mix to put the winners together."], PRO)
    una(4, "One chart per channel, totals in every panel", "Small multiples (Pro) on a shared scale, the same Others and colours — shown in the Boardroom style.",
        "ficha_sm", "Compare the mix across channels",
        ["Each panel keeps its totals, the same Others, the same order and the same colours.",
         "The scale is shared, so the panels compare; the value axis is drawn once.",
         "Six collection styles (Pro): Boardroom, Ledger, Editorial, Signal, Aurora and Terrace. Report theme and Classic are free.",
         "Without a licence, the first 4 panels show under a Pro preview watermark while you edit."], PRO)
    una(6, "Where is the total heading?", "A trend line of the totals and markers on every stack — free, new in 1.1.",
        "ficha_tendencia", "Trend line and markers",
        ["Format → Trend line: a moving average of the last 3 months (2 to 24) or a linear trend over the whole period.",
         "It follows the total of every stack; in small multiples each panel gets its own line.",
         "Markers on the totals — circle, square or diamond — make the line easy to read.",
         "Hide zero values leaves out segments and months with nothing in them."], FREE)
    # Grande y mediana a 1,2x (la mediana cabe en media altura); la pequeña a 1,8x para que su texto se lea (rechazo 100.3.2.2, 25-11)
    h5 = pagina("stacked-column-shot-5", cabecera("Readable at any size", "The same visual in a large, medium and small slot, the small one enlarged to read it: detail steps aside, the totals stay.", FREE) + f"""
<div class="tres"><div class="card l"><b>Large · 560 × 330</b><img src="{cap('ficha_size_l')}" style="width:672px;display:block"></div>
<div class="card"><b>Medium · 360 × 215</b><img src="{cap('ficha_size_m')}" style="width:432px;display:block"></div>
<div class="card"><b>Small · 240 × 140</b><img src="{cap('ficha_size_s')}" style="width:432px;display:block"></div></div>""" + PIE, UNA)
    render(h5, os.path.join(ASSETS, "Screenshot_5.png"))
finally:
    shutil.rmtree(TMP, ignore_errors=True)
print("ok")
