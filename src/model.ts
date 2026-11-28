/*
 * Modelo del Stacked Column & Bar Chart: cells[panel][col][serie] con «Otros» ya calculado. Puro (sin host ni DOM), para
 * poder probarlo con el dataset en Node.
 *
 * Reglas validadas en Desktop el 27-11-2026 (utillaje/notas/stacked-column-prueba-mapeo.md, «Resultados»):
 *  - Las medidas se leen de categorical.values[i].values, NUNCA de grouped(): tras un Append de fetchMoreData grouped()
 *    se queda con el primer segmento (54.662 filas directas frente a 30.000).
 *  - La Legend llega como categoría (values.source = ninguno): una fila por columna × serie × panel.
 *  - Sin Legend, cada medida de Values es una serie.
 *  - Compare with: una serie nueva llega con 0 (no ∅): compare 0 con valor > 0 = «new».
 *
 * «Otros» es GLOBAL y estable: el ranking de series se hace con el total absoluto de todo el visual (todas las columnas
 * y todos los paneles), así que el conjunto es el mismo en cada columna, panel y modo (tope por defecto 8 en los tres modos: decisión de Tino 28-11).
 */

export const OTHERS = "\u0000others";
const SEP = "\u0001";

export interface MeasureIn {
    name: string;
    queryName: string;
    values: unknown[];
    highlights: unknown[] | null;
    /** Formato estático de la columna (undefined = llega sin formato: columna sumada). */
    format: string | undefined;
    /** Formato dinámico de la fila i, si la medida lo tiene. */
    rowFormat: (i: number) => string | undefined;
}

export interface ModelIn {
    n: number;
    colKey: (i: number) => string;
    colLabel: (i: number) => string;
    /** Legend: nombre de la serie de la fila i (null = sin Legend: una serie por medida). */
    serName: ((i: number) => string) | null;
    panelName: ((i: number) => string) | null;
    measures: MeasureIn[];
    cmp: unknown[] | null;
    maxSeries: number;
    /** Umbral de «Otros» como fracción del total absoluto (0,02 = 2 %). */
    groupBelow: number;
    stackOrder: string;
    categoryOrder: string;
    othersLabel: string;
}

export interface MSeries {
    key: string;
    name: string;
    others: boolean;
    /** Suma de |valor| en todo el visual (ranking de «Otros» y color). */
    abs: number;
    /** Puesto por total absoluto entre TODAS las series originales (0 = la mayor): fija el color. */
    rank: number;
    /** Índice de la medida (sin Legend) o -1. */
    measure: number;
    /** Primera fila de la serie (selector del color por serie). */
    firstRow: number;
    /** «Otros»: nombres de las series que junta, de mayor a menor. */
    members: string[];
    /** Ranura fija en Clustered. */
    slot: number;
}

export interface MCell {
    key: string;
    panel: string | null;
    col: string;
    ser: string;
    value: number;
    /** Parte positiva y negativa: en «Otros», la suma de los miembros positivos y la de los negativos (no se compensan). */
    pos: number;
    neg: number;
    cmp: number | null;
    hl: number | null;
    rows: number[];
    /** «Otros»: valor de cada serie que junta (para el tooltip con las 5 mayores). */
    members: Map<string, number> | null;
    /** Formato de sus filas; null si junta filas con formatos distintos. */
    fmt: string | null | undefined;
    measure: number;
}

export interface Model {
    /** Claves de columna en el orden elegido. */
    columns: string[];
    colLabel: Map<string, string>;
    /** Total neto global de cada columna. */
    colTotal: Map<string, number>;
    /** Series en el orden de la pila; «Otros» la última. */
    series: MSeries[];
    /** Series originales (antes de agrupar). */
    allSeries: number;
    /** Series dentro de «Otros». */
    hidden: number;
    panels: (string | null)[];
    cells: Map<string, MCell>;
    byMeasure: boolean;
    hasNeg: boolean;
    hasCmp: boolean;
    hasHl: boolean;
    /** Formatos distintos entre las medidas apiladas (sin Legend). */
    mixedFormats: boolean;
}

export function cellKey(panel: string | null, col: string, ser: string): string {
    return (panel ?? "") + SEP + col + SEP + ser;
}

function num(v: unknown): number | null {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
}

const collator = (() => { try { return new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }); } catch { return null; } })();
function byName(a: string, b: string): number { return collator ? collator.compare(a, b) : a < b ? -1 : a > b ? 1 : 0; }

export function buildModel(inp: ModelIn): Model {
    const byMeasure = !inp.serName;
    const ms = byMeasure ? inp.measures : inp.measures.slice(0, 1);
    const n = inp.n;

    // 1. Series: orden de llegada, total absoluto y primera fila
    const serOrder: string[] = [];
    const serAbs = new Map<string, number>();
    const serFirst = new Map<string, number>();
    const serMeasure = new Map<string, number>();
    const colOrder: string[] = [];
    const colLabel = new Map<string, string>();
    const panelOrder: string[] = [];
    const panelSeen = new Set<string>();
    let hasNeg = false;
    const nameOf = (i: number, m: number) => byMeasure ? ms[m].name : inp.serName(i);
    const keyOf = (i: number, m: number) => byMeasure ? "m:" + (ms[m].queryName || ms[m].name) + "#" + m : "s:" + inp.serName(i);
    if (byMeasure) ms.forEach((mm, m) => { const k = keyOf(0, m); serOrder.push(k); serAbs.set(k, 0); serFirst.set(k, 0); serMeasure.set(k, m); });
    const nameByKey = new Map<string, string>();
    if (byMeasure) ms.forEach((mm, m) => nameByKey.set(keyOf(0, m), mm.name));
    for (let i = 0; i < n; i++) {
        const ck = inp.colKey(i);
        if (!colLabel.has(ck)) { colLabel.set(ck, inp.colLabel(i)); colOrder.push(ck); }
        if (inp.panelName) { const p = inp.panelName(i); if (!panelSeen.has(p)) { panelSeen.add(p); panelOrder.push(p); } }
        for (let m = 0; m < ms.length; m++) {
            const k = keyOf(i, m);
            if (!serAbs.has(k)) { serAbs.set(k, 0); serOrder.push(k); serFirst.set(k, i); serMeasure.set(k, byMeasure ? m : -1); nameByKey.set(k, nameOf(i, m)); }
            const v = num(ms[m].values[i]);
            if (v !== null) { serAbs.set(k, serAbs.get(k) + Math.abs(v)); if (v < 0) hasNeg = true; }
        }
    }
    const grandAbs = serOrder.reduce((t, k) => t + serAbs.get(k), 0);
    // Compare with (Pro): total absoluto de cada serie en el periodo de comparación, para ordenar por cambio de mezcla.
    const serCmp = new Map<string, number>();
    if (!byMeasure && inp.cmp) for (let i = 0; i < n; i++) {
        const cv = num(inp.cmp[i]);
        if (cv !== null) { const k = keyOf(i, 0); serCmp.set(k, (serCmp.get(k) ?? 0) + Math.abs(cv)); }
    }
    const grandCmp = Array.from(serCmp.values()).reduce((t, v) => t + v, 0);
    const dShare = (k: string) => (grandAbs ? serAbs.get(k) / grandAbs : 0) - (grandCmp ? (serCmp.get(k) ?? 0) / grandCmp : 0);
    const ranked = serOrder.slice().sort((a, b) => serAbs.get(b) - serAbs.get(a));
    const rankOf = new Map(ranked.map((k, i) => [k, i]));

    // 2. «Otros» global: las N mayores con al menos groupBelow del total; si solo quedaría una fuera, se nombra.
    let named: string[];
    if (byMeasure) named = serOrder.slice();
    else {
        const N = Math.max(1, Math.round(inp.maxSeries));
        const thr = Math.max(0, inp.groupBelow) * grandAbs;
        named = ranked.filter((k, i) => i < N && (i === 0 || serAbs.get(k) >= thr));
        if (ranked.length - named.length === 1) named = ranked.slice();
    }
    const namedSet = new Set(named);
    let ordered: string[];
    if (inp.stackOrder === "model") ordered = serOrder.filter(k => namedSet.has(k));
    else if (inp.stackOrder === "name") ordered = named.slice().sort((a, b) => byName(nameByKey.get(a), nameByKey.get(b)));
    else if (inp.stackOrder === "change" && grandCmp > 0) ordered = named.slice().sort((a, b) => dShare(b) - dShare(a));
    else ordered = ranked.filter(k => namedSet.has(k));
    const hiddenKeys = ranked.filter(k => !namedSet.has(k));
    const series: MSeries[] = ordered.map(k => ({
        key: k, name: nameByKey.get(k), others: false, abs: serAbs.get(k), rank: rankOf.get(k), measure: serMeasure.get(k),
        firstRow: serFirst.get(k), members: [], slot: 0,
    }));
    if (hiddenKeys.length) {
        series.push({ key: OTHERS, name: inp.othersLabel, others: true, abs: hiddenKeys.reduce((t, k) => t + serAbs.get(k), 0),
            rank: named.length, measure: -1, firstRow: -1, members: hiddenKeys.map(k => nameByKey.get(k)), slot: 0 });
    }
    series.forEach((s, i) => { s.slot = i; });

    // 3. Celdas
    const cells = new Map<string, MCell>();
    const colTotal = new Map<string, number>();
    let hasCmp = false, hasHl = false;
    for (const mm of ms) if (mm.highlights) hasHl = true;
    for (let i = 0; i < n; i++) {
        const ck = inp.colKey(i);
        const panel = inp.panelName ? inp.panelName(i) : null;
        for (let m = 0; m < ms.length; m++) {
            const v = num(ms[m].values[i]);
            const cv = !byMeasure && inp.cmp ? num(inp.cmp[i]) : null;
            if (v === null && cv === null) continue;
            const sk0 = keyOf(i, m);
            const sk = namedSet.has(sk0) ? sk0 : OTHERS;
            const key = cellKey(panel, ck, sk);
            let c = cells.get(key);
            if (!c) {
                c = { key, panel, col: ck, ser: sk, value: 0, pos: 0, neg: 0, cmp: null, hl: null, rows: [], members: sk === OTHERS ? new Map() : null, fmt: undefined, measure: byMeasure ? m : 0 };
                cells.set(key, c);
            }
            if (v !== null) {
                c.value += v;
                colTotal.set(ck, (colTotal.get(ck) ?? 0) + v);
                if (c.members) { const nm = nameByKey.get(sk0); c.members.set(nm, (c.members.get(nm) ?? 0) + v); }
            }
            if (cv !== null) { c.cmp = (c.cmp ?? 0) + cv; hasCmp = true; }
            const hs = ms[m].highlights;
            if (hs) { const hv = num(hs[i]); c.hl = (c.hl ?? 0) + (hv ?? 0); }
            const rf = ms[m].rowFormat(i) ?? ms[m].format ?? "";
            if (c.fmt === undefined) c.fmt = rf; else if (c.fmt !== null && c.fmt !== rf) c.fmt = null;
            if (c.rows[c.rows.length - 1] !== i) c.rows.push(i);
        }
    }

    // Partes positiva y negativa: una serie con nombre es un solo signo; «Otros», por miembro.
    cells.forEach(c => {
        if (c.members) { c.pos = 0; c.neg = 0; c.members.forEach(v => { if (v > 0) c.pos += v; else c.neg += v; }); }
        else { c.pos = Math.max(0, c.value); c.neg = Math.min(0, c.value); }
    });

    // 4. Orden de las columnas
    let columns = colOrder.slice();
    if (inp.categoryOrder === "total") columns.sort((a, b) => (colTotal.get(b) ?? 0) - (colTotal.get(a) ?? 0));
    else if (inp.categoryOrder === "name") columns.sort((a, b) => byName(colLabel.get(a), colLabel.get(b)));
    columns = columns.filter(c => colLabel.has(c));

    const fmts = new Set(ms.map(mm => mm.format || ""));
    return {
        columns, colLabel, colTotal, series, allSeries: serOrder.length, hidden: hiddenKeys.length,
        panels: panelOrder.length ? panelOrder : [null], cells, byMeasure, hasNeg, hasCmp, hasHl,
        mixedFormats: byMeasure && ms.length > 1 && fmts.size > 1,
    };
}

/** Columnas de un panel en el orden del modelo, con sus celdas en el orden de la pila. */
export function panelColumns(model: Model, panel: string | null, limit?: number): { col: string; cells: MCell[] }[] {
    const cols = limit !== undefined ? model.columns.slice(0, limit) : model.columns;
    return cols.map(col => ({
        col,
        cells: model.series.map(s => model.cells.get(cellKey(panel, col, s.key))).filter((c): c is MCell => !!c),
    }));
}
