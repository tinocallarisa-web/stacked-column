"""Construye StackedColumn_Dataset.xlsx a partir de DonutChart_Dataset.xlsx (Begudes Nord, ficticio).

Ventas: cada fila del Donut (marca x zona x canal x subcanal, ene-sep acumulado) se reparte en 9 meses con
estacionalidad de bebidas y ruido; los totales por fila se conservan. Cafè Nord se lanza en marzo (ene-feb sin fila).
Añade Fecha (1.º de mes), Mes (texto) y Variación stock (litros, con negativos en verano).
Detalle: añade Marca (del prefijo del SKU) y Distribuidor (84 valores, tamaños desiguales).
"""
import datetime as dt
import random
import sys
import unicodedata

import openpyxl

SRC, DST = sys.argv[1], sys.argv[2]
random.seed(20261127)

PESOS = [0.08, 0.08, 0.10, 0.11, 0.12, 0.13, 0.14, 0.13, 0.11]
STOCK_MEDIA = [0.06, 0.05, 0.08, 0.07, 0.03, -0.04, -0.09, -0.07, 0.02]
# Cada marca gestiona su stock a su manera: así hay columnas con segmentos positivos y negativos a la vez.
OFF_MARCA = {"Aigua Serena": -0.03, "Nord Cola": 0.02, "Nord": 0.0, "Nord 0,0": 0.05, "Nord Mixer": -0.06,
             "Isonord": 0.09, "Fruitia": -0.08, "Te Nord": 0.12, "Cafe Nord": 0.14, "Voltnord": 0.04}


def sin_acentos(t):
    return "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn")


MESES = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"]


def reparte(total, pesos, ruido, entero):
    w = [p * (1 + random.uniform(-ruido, ruido)) if p else 0 for p in pesos]
    s = sum(w)
    partes = [total * x / s for x in w]
    if entero:
        partes = [round(x) for x in partes]
    else:
        partes = [round(x, 1) for x in partes]
    # el resto, al último mes con peso, para que la fila sume lo mismo
    ult = max(i for i, x in enumerate(w) if x)
    partes[ult] = partes[ult] + (round(total) - sum(partes)) if entero else round(partes[ult] + (total - sum(partes)), 1)
    return partes


wb = openpyxl.load_workbook(SRC, read_only=True)
ventas = list(wb["Ventas"].iter_rows(values_only=True))
detalle = list(wb["Detalle"].iter_rows(values_only=True))
cab = list(ventas[0])
assert cab == ["Marca", "Familia", "Zona", "Canal", "Subcanal", "Litros", "Ventas netas", "Litros AA",
               "Ventas netas AA", "Plan litros", "Nota"], cab

out = openpyxl.Workbook(write_only=True)
ws = out.create_sheet("Ventas")
ws.append(["Fecha", "Mes", "Marca", "Familia", "Zona", "Canal", "Subcanal", "Litros", "Ventas netas", "Litros AA",
           "Ventas netas AA", "Plan litros", "Variación stock", "Nota"])
n_ventas = 0
for r in ventas[1:]:
    marca, fam, zona, canal, sub, lit, vn, laa, vnaa, plan, nota = r
    pesos = PESOS[:] if marca != "Cafè Nord" else [0, 0] + PESOS[2:]
    l = reparte(lit, pesos, 0.06, False)
    laa_m = reparte(laa, PESOS, 0.06, False) if laa else [0] * 9
    plan_m = reparte(plan, PESOS, 0.0, False) if plan else [0] * 9
    for m in range(9):
        if not pesos[m] and not laa_m[m]:
            continue  # Café Nord ene-feb: no hay fila (celda vacía en el gráfico)
        precio = vn / lit if lit else 0
        precio_aa = vnaa / laa if laa else 0
        stock = round(l[m] * (STOCK_MEDIA[m] + OFF_MARCA[sin_acentos(marca)] + random.gauss(0, 0.04)))
        ws.append([dt.datetime(2026, m + 1, 1), MESES[m], marca, fam, zona, canal, sub, l[m], round(l[m] * precio, 1),
                   laa_m[m], round(laa_m[m] * precio_aa, 1), plan_m[m], stock, nota if (nota and m == 8) else None])
        n_ventas += 1

marcas = sorted({r[0] for r in ventas[1:]}, key=len, reverse=True)
pueblos = ["Badalona", "Terrassa", "Sabadell", "Mataró", "Reus", "Manresa", "Vic", "Granollers", "Figueres", "Olot",
           "Igualada", "Vilanova", "Sitges", "Tortosa", "Valls", "Cambrils", "Salou", "Blanes", "Lloret", "Palamós",
           "Banyoles", "Ripoll", "Berga", "Solsona", "Tàrrega", "Balaguer", "Mollerussa", "Cervera", "Rubí", "Cornellà",
           "Gavà", "Castelldefels", "Martorell", "Molins", "Esplugues", "Mollet", "Cerdanyola", "Montcada", "Calella",
           "Premià", "Vilafranca", "Amposta"]
assert len(pueblos) == 42
distribuidores = ["Distribucions " + p for p in pueblos] + ["Begudes " + p for p in pueblos]
pdvs = sorted({r[0] for r in detalle[1:]})
# tamaños desiguales (Zipf suave): los primeros distribuidores llevan muchos más PDV
pesos_d = [1 / (i + 1) ** 0.8 for i in range(len(distribuidores))]
orden = distribuidores[:]
random.shuffle(orden)
asig = {p: random.choices(orden, weights=pesos_d)[0] for p in pdvs}
faltan = set(distribuidores) - set(asig.values())
for d, p in zip(sorted(faltan), pdvs[::37]):
    asig[p] = d  # que salgan los 84

wd = out.create_sheet("Detalle")
wd.append(["PDV", "SKU", "Marca", "Distribuidor", "Litros"])
n_det = 0
for pdv, sku, lit in detalle[1:]:
    marca = next(m for m in marcas if sku.startswith(m + " "))
    wd.append([pdv, sku, marca, asig[pdv], lit])
    n_det += 1
out.save(DST)
print("Ventas", n_ventas, "Detalle", n_det, "distribuidores", len(set(asig.values())), "PDV", len(pdvs))
