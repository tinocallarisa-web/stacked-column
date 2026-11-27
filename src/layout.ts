/*
 * Geometría pura del Stacked Column & Bar Chart: sin DOM, sin host. Recibe las columnas de un panel (ya ordenadas, con
 * sus celdas en el orden de la pila) y devuelve rectángulos. Un solo motor para los tres modos y las dos orientaciones
 * (SPEC §1: modelo cells[panel][col][serie] + layout(mode)).
 *
 *  - stacked:   positivos hacia arriba (o a la derecha) desde el cero; negativos hacia abajo (o a la izquierda).
 *  - percent:   cada columna suma 100 % con sus valores POSITIVOS; los negativos no se dibujan y se cuentan en
 *               excluded (nota al pie). Nunca un % sobre un neto con negativos.
 *  - clustered: una barra por serie dentro del grupo, en una ranura fija por serie (la misma en todas las columnas),
 *               desde el cero; las barras del grupo van juntas (1 px) y entre grupos queda el hueco.
 */

export type Mode = "stacked" | "percent" | "clustered";

export interface LCell {
    key: string;
    value: number;
    /** Parte resaltada desde otro visual (null = sin resaltado en esta celda). */
    hl: number | null;
    /** Ranura de la serie en Clustered (posición estable de la serie en el orden global). */
    slot: number;
    /** «Otros» con miembros de los dos signos: parte positiva y negativa (se apilan por separado, no se compensan). */
    pos?: number;
    neg?: number;
}

/** Partes de una celda que se apilan: una, o dos si junta positivos y negativos. */
export function parts(x: LCell): number[] {
    return x.pos !== undefined && x.neg !== undefined && x.pos > 0 && x.neg < 0 ? [x.pos, x.neg] : [x.value];
}

export interface LCol {
    col: string;
    cells: LCell[];
}

export interface Rect { x: number; y: number; w: number; h: number; }

export interface Seg {
    key: string;
    x: number; y: number; w: number; h: number;
    value: number;
    /** Parte de la columna: sobre los positivos en percent; en stacked solo si la columna no tiene negativos. */
    share: number | null;
    /** |valor| / (positivos + |negativos|): para el umbral "Hide below %". */
    weight: number;
    neg: boolean;
    /** Fracción resaltada (0-1) o null si no hay resaltado. */
    hlFrac: number | null;
}

export interface ColGeom {
    col: string;
    index: number;
    /** Banda en el eje de categorías (px): inicio y ancho. */
    b0: number;
    bw: number;
    /** Paso entre columnas (banda + hueco), para saber si un texto cabe. */
    step: number;
    pos: number;
    neg: number;
    net: number;
    /** Valores negativos que no se dibujan (solo percent). */
    excluded: number;
    excludedSum: number;
    /** Coordenadas (px) en el eje de valores: final de los positivos, final de los negativos, cero y neto. */
    posEnd: number;
    negEnd: number;
    zero: number;
    netAt: number;
    /** Clustered: extremo de la barra más alta y de la más baja. */
    maxEnd: number;
    minEnd: number;
    segs: Seg[];
}

/** Dominio de datos de un conjunto de columnas (todas las de todos los paneles: escala común). */
export function dataExtent(mode: Mode, cols: LCol[]): [number, number] {
    if (mode === "percent") return [0, 1];
    let lo = 0, hi = 0;
    for (const c of cols) {
        if (mode === "stacked") {
            let p = 0, n = 0;
            for (const x of c.cells) for (const v of parts(x)) { if (v > 0) p += v; else if (v < 0) n += v; }
            hi = Math.max(hi, p); lo = Math.min(lo, n);
        } else {
            for (const x of c.cells) { hi = Math.max(hi, x.value); lo = Math.min(lo, x.value); }
        }
    }
    return [lo, hi];
}

/** Escala "bonita": extremos redondeados y marcas a pasos de 1, 2, 2,5 o 5 × 10^k. */
export function niceScale(lo: number, hi: number, maxTicks: number): { lo: number; hi: number; ticks: number[] } {
    if (!(hi > lo)) { hi = lo + 1; }
    const n = Math.max(2, Math.floor(maxTicks));
    const raw = (hi - lo) / n;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const steps = [1, 2, 2.5, 5, 10];
    let step = mag * 10;
    for (const s of steps) { if (s * mag >= raw) { step = s * mag; break; } }
    const nlo = Math.floor(lo / step + 1e-9) * step;
    const nhi = Math.ceil(hi / step - 1e-9) * step;
    const ticks: number[] = [];
    for (let v = nlo, k = 0; v <= nhi + step * 1e-6 && k < 100; v += step, k++) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return { lo: nlo, hi: nhi, ticks };
}

/** Mapea un valor a px en el eje de valores. */
export function valueToPx(v: number, dom: [number, number], rect: Rect, vertical: boolean): number {
    const span = dom[1] - dom[0] || 1;
    const f = (v - dom[0]) / span;
    return vertical ? rect.y + rect.h * (1 - f) : rect.x + rect.w * f;
}

/**
 * Rectángulos de un panel.
 * @param gapFrac  hueco entre grupos como fracción del paso (0-0,9)
 * @param slots    número de ranuras por grupo en Clustered (series del modelo)
 */
export function layout(mode: Mode, vertical: boolean, cols: LCol[], rect: Rect, dom: [number, number], gapFrac: number, slots: number): ColGeom[] {
    const out: ColGeom[] = [];
    const n = cols.length;
    if (!n) return out;
    const along = vertical ? rect.w : rect.h;
    const start = vertical ? rect.x : rect.y;
    const step = along / n;
    const gf = Math.max(0, Math.min(0.9, gapFrac));
    const bw = Math.max(0.5, step * (1 - gf));
    const px = (v: number) => valueToPx(v, dom, rect, vertical);
    const zero = px(Math.max(dom[0], Math.min(dom[1], 0)));
    const nSlots = Math.max(1, slots);

    cols.forEach((c, i) => {
        const b0 = start + step * i + (step - bw) / 2;
        let pos = 0, neg = 0, excluded = 0, excludedSum = 0;
        for (const x of c.cells) {
            if (mode === "clustered") { if (x.value > 0) pos += x.value; else if (x.value < 0) neg += x.value; }
            else for (const v of parts(x)) { if (v > 0) pos += v; else if (v < 0) neg += v; }
        }
        const absTot = pos - neg;
        const segs: Seg[] = [];
        /** Rectángulo entre dos valores a < b dentro de la banda [o0, o0 + ow]. */
        const box = (a: number, b: number, o0: number, ow: number) => {
            const pa = px(a), pb = px(b);
            return vertical
                ? { x: o0, y: Math.min(pa, pb), w: ow, h: Math.abs(pa - pb) }
                : { x: Math.min(pa, pb), y: o0, w: Math.abs(pb - pa), h: ow };
        };
        const hlFrac = (x: LCell) => x.hl === null || !x.value ? null : Math.max(0, Math.min(1, x.hl / x.value));
        let maxV = 0, minV = 0;
        if (mode === "stacked") {
            let accP = 0, accN = 0;
            for (const x of c.cells) for (const v of parts(x)) {
                if (!v) continue;
                const neg_ = v < 0;
                const a = neg_ ? accN + v : accP, b = neg_ ? accN : accP + v;
                if (neg_) accN += v; else accP += v;
                segs.push({ key: x.key, ...box(a, b, b0, bw), value: v, share: neg < 0 ? null : (pos ? v / pos : null),
                    weight: absTot ? Math.abs(v) / absTot : 0, neg: neg_, hlFrac: hlFrac(x) });
            }
        } else if (mode === "percent") {
            let acc = 0;
            for (const x of c.cells) for (const v of parts(x)) {
                if (v < 0) { excluded++; excludedSum += v; continue; }
                if (!v || !pos) continue;
                const sh = v / pos;
                segs.push({ key: x.key, ...box(acc, acc + sh, b0, bw), value: v, share: sh, weight: sh, neg: false, hlFrac: hlFrac(x) });
                acc += sh;
            }
        } else {
            const sw = bw / nSlots;
            for (const x of c.cells) {
                if (!x.value) continue;
                const o0 = b0 + Math.max(0, Math.min(nSlots - 1, x.slot)) * sw + (sw > 3 ? 0.5 : 0);
                const ow = Math.max(0.5, sw - (sw > 3 ? 1 : 0));
                const neg_ = x.value < 0;
                maxV = Math.max(maxV, x.value); minV = Math.min(minV, x.value);
                segs.push({ key: x.key, ...box(neg_ ? x.value : 0, neg_ ? 0 : x.value, o0, ow), value: x.value,
                    share: neg < 0 ? null : (pos ? x.value / pos : null), weight: absTot ? Math.abs(x.value) / absTot : 0, neg: neg_, hlFrac: hlFrac(x) });
            }
        }
        const net = pos + neg;
        out.push({
            col: c.col, index: i, b0, bw, step,
            pos, neg, net, excluded, excludedSum,
            posEnd: mode === "percent" ? (pos > 0 ? px(1) : zero) : px(pos),
            negEnd: mode === "percent" ? zero : px(neg),
            zero,
            netAt: mode === "percent" ? px(pos > 0 ? 1 : 0) : px(net),
            maxEnd: px(maxV), minEnd: px(minV),
            segs,
        });
    });
    return out;
}

/** Parte resaltada de un segmento, pegada a su base (el lado del cero). */
export function highlightRect(s: Seg, vertical: boolean): { x: number; y: number; w: number; h: number } | null {
    if (s.hlFrac === null) return null;
    const f = s.hlFrac;
    if (vertical) {
        const h = s.h * f;
        return s.neg ? { x: s.x, y: s.y, w: s.w, h } : { x: s.x, y: s.y + s.h - h, w: s.w, h };
    }
    const w = s.w * f;
    return s.neg ? { x: s.x + s.w - w, y: s.y, w, h: s.h } : { x: s.x, y: s.y, w, h: s.h };
}
