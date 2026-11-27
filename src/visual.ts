/*
 * Stacked Column & Bar Chart by TCViz — ESQUELETO DE DIAGNÓSTICO DEL MAPEO DE DATOS (no es el visual real).
 * Adaptado del diagnóstico del Donut (DonutChart 34389ee), que a su vez venía del de Line Chart.
 *
 * Mapeo: categories [category (Axis), series (Legend), panel (Small multiples)] con window 30000, como Marimekko;
 * values [values (1 con Legend, hasta 10 sin Legend), comparison, tooltips]. La Legend es una CATEGORÍA, no un
 * values.group: así no se aplica el Top 60 de series del modo agrupado y "Otros" puede llevar el resto real.
 *
 * En cada update pinta en el propio visual (y en console.log): categorías con rol, tipo, queryName y jerarquía;
 * filas; medidas con rol y formato, contadas por categorical.values directo y por values.grouped() (tras un Append,
 * grouped() se queda con el primer segmento: memoria fetchmore-grouped); paneles; series distintas por Legend o,
 * sin Legend, una serie por medida; highlights; metadata.segment en rojo y rondas de fetchMoreData; negativos por
 * medida; totales por columna (neto, positivo, negativo) y por panel; compare con 0/∅ en series con valor.
 *
 * Sin licencia todavía. Cuando llegue el visual real:
 *   // const PLAN_IDS = ["stacked-column-pro"];   // ver LECCIONES-2026-09-14.md
 */
"use strict";

import powerbi from "powerbi-visuals-api";
import "./../style/visual.less";

import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;
import IVisual = powerbi.extensibility.visual.IVisual;
import IVisualHost = powerbi.extensibility.visual.IVisualHost;
import IVisualEventService = powerbi.extensibility.IVisualEventService;
import DataView = powerbi.DataView;
import DataViewCategoryColumn = powerbi.DataViewCategoryColumn;
import DataViewValueColumn = powerbi.DataViewValueColumn;
import DataViewMetadataColumn = powerbi.DataViewMetadataColumn;
import PrimitiveValue = powerbi.PrimitiveValue;

// build-test.js la rellena con "test AAAA-MM-DD HH:MM v1.0.0.N"; en producción va vacía y no se pinta.
const TEST_STAMP = ""; // TEST_STAMP_MARKER
const MAX_ROWS = 5;
const MAX_LIST = 12;
const MAX_FETCH_ROUNDS = 20;

interface Acc { net: number; pos: number; neg: number; }

export class Visual implements IVisual {
    private host: IVisualHost;
    private events: IVisualEventService;
    private root: HTMLElement;
    private updateCount = 0;
    private isPro = false; // ISPRO_MARKER
    private fetchRounds = 0;
    private fetchLog: string[] = [];
    private fetchFailed = false;

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.events = options.host.eventService;
        this.root = document.createElement("div");
        this.root.className = "stacked-column-tcviz-diag";
        this.root.style.cssText = "position:absolute;inset:0;overflow:auto;padding:6px 8px;box-sizing:border-box;" +
            "font-size:11px;line-height:1.35;color:#252423;background:#fff;white-space:pre-wrap;" +
            "font-family:Consolas,'Courier New',monospace;";
        this.root.tabIndex = 0;
        options.element.appendChild(this.root);
    }

    public update(options: VisualUpdateOptions): void {
        this.events.renderingStarted(options);
        try {
            this.updateCount++;
            this.maybeFetchMore(options);
            const lines = this.diagnose(options);
            this.paint(lines);
            console.log("[StackedColumn DIAG]\n" + lines.join("\n"));
            this.events.renderingFinished(options);
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            console.log("[StackedColumn DIAG] error: " + msg);
            this.paint(["STACKED COLUMN DIAG — ERROR: " + msg]);
            this.events.renderingFailed(options, msg);
        }
    }

    // ---------------------------------------------------------------- diagnóstico

    private diagnose(options: VisualUpdateOptions): string[] {
        const L: string[] = [];
        const o = options as unknown as Record<string, unknown>;
        L.push((TEST_STAMP ? "[" + TEST_STAMP + "]  " : "[sin marca: build de producción]  ") +
            "STACKED COLUMN & BAR CHART by TCViz — diagnóstico de mapeo · update #" + this.updateCount +
            "  isPro=" + this.isPro);
        L.push("type=" + options.type + "  operationKind=" + this.opKind(o.operationKind) +
            "  viewport=" + Math.round(options.viewport.width) + "x" + Math.round(options.viewport.height) +
            "  isLandingPage=" + String(o.isLandingPage));

        const dv: DataView | undefined = options.dataViews && options.dataViews[0];
        if (!dv) {
            L.push("", "Sin dataView: añade un campo a Axis y una medida a Values.");
            return L;
        }
        const md = dv.metadata || ({} as powerbi.DataViewMetadata);
        const seg = (md as unknown as Record<string, unknown>).segment;
        L.push("metadata.segment=" + (seg === undefined ? "(no llega: datos completos)" : "LLEGA → hay más filas " + this.json(seg)) +
            "  metadata.columns=" + (md.columns ? md.columns.length : 0));
        L.push("fetchMoreData: rondas=" + this.fetchRounds + (this.fetchLog.length ? "  " + this.fetchLog.slice(-5).join(" · ") : "") +
            (this.fetchFailed ? "  RECHAZADO" : ""));
        const extraMd = Object.keys(md).filter(k => k !== "columns" && k !== "objects" && k !== "segment");
        if (extraMd.length) L.push("otras claves de metadata: " + extraMd.join(", "));

        const cat = dv.categorical;
        if (!cat) {
            L.push("", "No llega dataView.categorical.");
            return L;
        }

        // ---- Categorías
        const cats: DataViewCategoryColumn[] = cat.categories || [];
        L.push("", "CATEGORÍAS: " + cats.length);
        cats.forEach((c, i) => {
            const s = c.source;
            L.push("  [" + i + "] \"" + s.displayName + "\" rol=" + this.roles(s) + " filas=" + (c.values ? c.values.length : 0) +
                " tipo=" + this.typeOf(s));
            L.push("      queryName=" + (s.queryName || "-") + "  jerarquía=" + this.hierarchyInfo(s));
            if (c.values && c.values.length) {
                L.push("      primero=" + this.fmt(c.values[0]) + "  último=" + this.fmt(c.values[c.values.length - 1]) +
                    "  distintos=" + new Set(c.values.map(v => this.key(v))).size +
                    "  nulos=" + c.values.filter(v => v === null || v === undefined).length);
                const fechas = c.values.filter(v => v instanceof Date) as Date[];
                if (fechas.length) {
                    const t = fechas.map(d => d.getTime());
                    L.push("      mín=" + this.fmt(new Date(Math.min(...t))) + "  máx=" + this.fmt(new Date(Math.max(...t))));
                }
            }
        });
        const axisCat = cats.find(c => this.hasRole(c.source, "category"));
        const serCat = cats.find(c => this.hasRole(c.source, "series"));
        const panCat = cats.find(c => this.hasRole(c.source, "panel"));
        if (!axisCat) L.push("  (no hay categoría con rol category / Axis)");
        const totalRows = cats.length && cats[0].values ? cats[0].values.length : 0;
        L.push("", "FILAS TOTALES (combinaciones Axis × Legend × Small multiples): " + totalRows);

        // ---- Medidas: directo frente a grouped()
        const vals = cat.values;
        if (!vals) {
            L.push("VALUES: no llega categorical.values (¿sin medidas?).");
            return L;
        }
        const direct = vals as unknown as DataViewValueColumn[];
        const groups = vals.grouped();
        const legendSrc = vals.source;
        L.push("MEDIDAS (categorical.values directo): " + direct.length +
            "  values.source=" + (legendSrc ? "\"" + legendSrc.displayName + "\" rol=" + this.roles(legendSrc) : "(ninguno: sin agrupar por leyenda)") +
            "  grupos vía grouped()=" + groups.length);
        let anyHighlight = false;
        direct.forEach((col, ci) => {
            const s = col.source;
            const nums = col.values.filter(v => v !== null && v !== undefined).map(v => Number(v));
            const neg = nums.filter(n => n < 0);
            const hl = col.highlights;
            if (hl) anyHighlight = true;
            const gcol = groups.length ? groups[0].values.find(g => g.source.queryName === s.queryName && this.roles(g.source) === this.roles(s)) : undefined;
            L.push("  [" + ci + "] \"" + s.displayName + "\" rol=" + this.roles(s) + " format=" + (s.format || "-") + " tipo=" + this.typeOf(s) +
                "  queryName=" + (s.queryName || "-"));
            L.push("      valores directos=" + col.values.length + "  vía grouped()=" + (gcol ? gcol.values.length : "-") +
                "  nulos=" + (col.values.length - nums.length) +
                "  suma=" + this.fmt(nums.reduce((a, b) => a + b, 0)) +
                "  mín=" + (nums.length ? this.fmt(Math.min(...nums)) : "-") + "  máx=" + (nums.length ? this.fmt(Math.max(...nums)) : "-"));
            L.push("      NEGATIVOS=" + neg.length + (neg.length ? " (suma " + this.fmt(neg.reduce((a, b) => a + b, 0)) + ")" : "") +
                (hl ? "  highlights=" + hl.filter(v => v !== null && v !== undefined).length + "/" + hl.length +
                    " (suma resaltada " + this.fmt(hl.reduce((a: number, v) => a + (v === null || v === undefined ? 0 : Number(v)), 0)) + ")" : ""));
        });
        L.push("HIGHLIGHTS: " + (anyHighlight ? "SÍ llegan" : "no"));

        const valueCols = direct.filter(c => this.hasRole(c.source, "values"));
        const cmpCol = direct.find(c => this.hasRole(c.source, "comparison"));

        // ---- Series
        // Con Legend: una serie por valor distinto de la categoría series. Sin Legend: una serie por medida en Values.
        type SerieKey = { name: string; col: DataViewValueColumn };
        const seriesOf = (r: number): SerieKey[] => {
            if (serCat) return valueCols.slice(0, 1).map(col => ({ name: this.fmt(serCat.values[r]), col }));
            return valueCols.map(col => ({ name: col.source.displayName, col }));
        };
        const porSerie = new Map<string, Acc>();
        const porCol = new Map<string, Acc>();
        const porPanel = new Map<string, Acc>();
        const seriesPorPanel = new Map<string, Set<string>>();
        const colsVistas: string[] = [];
        let total: Acc = { net: 0, pos: 0, neg: 0 };
        for (let r = 0; r < totalRows; r++) {
            const ck = axisCat ? this.fmt(axisCat.values[r]) : "(sin eje)";
            const pk = panCat ? this.fmt(panCat.values[r]) : "(un panel)";
            if (!porCol.has(ck)) colsVistas.push(ck);
            for (const s of seriesOf(r)) {
                const v = s.col.values[r];
                if (v === null || v === undefined) continue;
                const n = Number(v);
                this.add(porSerie, s.name, n);
                this.add(porCol, ck, n);
                this.add(porPanel, pk, n);
                total = this.acc(total, n);
                if (!seriesPorPanel.has(pk)) seriesPorPanel.set(pk, new Set());
                seriesPorPanel.get(pk).add(s.name);
            }
            if (!porCol.has(ck)) porCol.set(ck, { net: 0, pos: 0, neg: 0 });
        }

        L.push("", "SERIES: " + porSerie.size + (serCat
            ? "  (por Legend \"" + serCat.source.displayName + "\")"
            : valueCols.length > 1 ? "  (SIN Legend: " + valueCols.length + " medidas llegan como columnas de values → una serie por medida)"
                : "  (sin Legend, una medida → una sola serie)"));
        const serOrden = Array.from(porSerie.entries()).sort((a, b) => b[1].net - a[1].net);
        serOrden.slice(0, MAX_LIST).forEach(([k, a]) => L.push("  " + k + " = " + this.fmt(a.net) +
            "  (" + (total.net ? (100 * a.net / total.net).toFixed(1) : "-") + " %)" + (a.neg ? "  neg=" + this.fmt(a.neg) : "")));
        if (serOrden.length > MAX_LIST) L.push("  … y " + (serOrden.length - MAX_LIST) + " series más");

        // ---- Totales por columna (orden de llegada = orden del eje)
        L.push("", "TOTALES POR COLUMNA (Axis): " + colsVistas.length + "  total=" + this.fmt(total.net) +
            "  positivos=" + this.fmt(total.pos) + "  negativos=" + this.fmt(total.neg));
        colsVistas.slice(0, MAX_LIST).forEach(k => {
            const a = porCol.get(k);
            L.push("  " + k + "  neto=" + this.fmt(a.net) + (a.neg ? "  +" + this.fmt(a.pos) + " / " + this.fmt(a.neg) : ""));
        });
        if (colsVistas.length > MAX_LIST) L.push("  … y " + (colsVistas.length - MAX_LIST) + " columnas más (última: " + colsVistas[colsVistas.length - 1] + ")");

        // ---- Paneles
        if (panCat) {
            const sizes = Array.from(seriesPorPanel.values()).map(s => s.size);
            L.push("", "PANELES: " + porPanel.size + "  series por panel: mín=" + (sizes.length ? Math.min(...sizes) : 0) +
                " máx=" + (sizes.length ? Math.max(...sizes) : 0) + " (series totales " + porSerie.size + ")");
            Array.from(porPanel.entries()).slice(0, MAX_LIST).forEach(([k, a]) =>
                L.push("  " + k + "  neto=" + this.fmt(a.net) + (a.neg ? "  +" + this.fmt(a.pos) + " / " + this.fmt(a.neg) : "") +
                    "  series=" + (seriesPorPanel.get(k) ? seriesPorPanel.get(k).size : 0)));
            if (porPanel.size > MAX_LIST) L.push("  … y " + (porPanel.size - MAX_LIST) + " paneles más");
        } else {
            L.push("", "PANELES: (sin Small multiples)");
        }

        // ---- Compare with
        if (cmpCol) {
            const vcol = valueCols[0];
            const cmpSerie = new Map<string, number>();
            const valSerie = new Map<string, number>();
            let ceros = 0, nulos = 0;
            for (let r = 0; r < totalRows; r++) {
                const name = serCat ? this.fmt(serCat.values[r]) : (vcol ? vcol.source.displayName : "-");
                const c = cmpCol.values[r];
                if (c === null || c === undefined) nulos++; else if (Number(c) === 0) ceros++;
                cmpSerie.set(name, (cmpSerie.get(name) || 0) + (c === null || c === undefined ? 0 : Number(c)));
                const v = vcol ? vcol.values[r] : null;
                valSerie.set(name, (valSerie.get(name) || 0) + (v === null || v === undefined ? 0 : Number(v)));
            }
            const nuevas = Array.from(valSerie.entries()).filter(([k, v]) => v !== 0 && !cmpSerie.get(k)).map(([k]) => k);
            const idas = Array.from(cmpSerie.entries()).filter(([k, c]) => c !== 0 && !valSerie.get(k)).map(([k]) => k);
            L.push("", "COMPARE WITH: \"" + cmpCol.source.displayName + "\" rol=" + this.roles(cmpCol.source) +
                "  filas con 0=" + ceros + "  filas con ∅=" + nulos);
            L.push("  series con valor y compare 0/∅ (\"new\"): " + nuevas.length + (nuevas.length ? " → " + nuevas.slice(0, 8).join(", ") : ""));
            L.push("  series con compare y valor 0/∅ (\"gone\"): " + idas.length + (idas.length ? " → " + idas.slice(0, 8).join(", ") : ""));
        }

        // ---- Primeras filas
        L.push("", "PRIMERAS " + Math.min(MAX_ROWS, totalRows) + " FILAS:");
        for (let r = 0; r < Math.min(MAX_ROWS, totalRows); r++) {
            const parts: string[] = [];
            parts.push("eje=" + (axisCat ? this.fmt(axisCat.values[r]) : "-"));
            if (serCat) parts.push("serie=" + this.fmt(serCat.values[r]));
            if (panCat) parts.push("panel=" + this.fmt(panCat.values[r]));
            const vs = direct.map(col => this.roleName(col.source) + "(" + col.source.displayName + ")=" + this.fmt(col.values[r]) +
                (col.highlights ? "/hl " + this.fmt(col.highlights[r]) : ""));
            L.push("  " + r + ": " + parts.join("  ") + "  |  " + vs.join("  "));
        }
        return L;
    }

    /** Si Power BI recortó (metadata.segment), pide el resto: segmentos agregados (true). */
    private maybeFetchMore(options: VisualUpdateOptions): void {
        const dv = options.dataViews && options.dataViews[0];
        const seg = dv && dv.metadata ? (dv.metadata as unknown as Record<string, unknown>).segment : undefined;
        const rows = dv && dv.categorical && dv.categorical.categories && dv.categorical.categories[0]
            ? dv.categorical.categories[0].values.length : 0;
        const op = (options as unknown as Record<string, unknown>).operationKind;
        if (op === 0 || op === undefined) { this.fetchRounds = 0; this.fetchLog = []; this.fetchFailed = false; }
        if (seg === undefined) {
            if (this.fetchRounds) this.fetchLog.push("fin con filas=" + rows);
            return;
        }
        if (this.fetchRounds >= MAX_FETCH_ROUNDS) { this.fetchLog.push("tope de " + MAX_FETCH_ROUNDS + " rondas con filas=" + rows); return; }
        const ok = this.host.fetchMoreData(true);
        this.fetchRounds++;
        if (!ok) this.fetchFailed = true;
        this.fetchLog.push("#" + this.fetchRounds + " filas=" + rows + (ok ? " pedido" : " RECHAZADO"));
    }

    // ---------------------------------------------------------------- utilidades

    private acc(a: Acc, n: number): Acc {
        return { net: a.net + n, pos: a.pos + (n > 0 ? n : 0), neg: a.neg + (n < 0 ? n : 0) };
    }

    private add(m: Map<string, Acc>, k: string, n: number): void {
        m.set(k, this.acc(m.get(k) || { net: 0, pos: 0, neg: 0 }, n));
    }

    private opKind(k: unknown): string {
        const names: Record<number, string> = { 0: "Create", 1: "Append", 2: "Segment" };
        return k === undefined ? "(undefined)" : String(k) + (names[k as number] ? " " + names[k as number] : "");
    }

    private roles(s: DataViewMetadataColumn): string {
        return s.roles ? Object.keys(s.roles).filter(k => s.roles[k]).join("+") : "-";
    }

    private roleName(s: DataViewMetadataColumn): string {
        const r = this.roles(s);
        return r === "-" ? s.displayName : r;
    }

    private hasRole(s: DataViewMetadataColumn, role: string): boolean {
        return !!(s.roles && s.roles[role]);
    }

    private typeOf(s: DataViewMetadataColumn): string {
        const t = s.type;
        if (!t) return "?";
        const f: string[] = [];
        if (t.dateTime) f.push("dateTime");
        if (t.numeric) f.push("numeric");
        if (t.integer) f.push("integer");
        if (t.text) f.push("text");
        if (t.bool) f.push("bool");
        if (t.duration) f.push("duration");
        return f.length ? f.join("/") : "otro";
    }

    private hierarchyInfo(s: DataViewMetadataColumn): string {
        const e = s.expr as unknown as Record<string, unknown> | undefined;
        if (!e) return "sin expr";
        if (e.level !== undefined) {
            return "SÍ nivel=\"" + String(e.level) + "\"" + (e.hierarchy !== undefined ? " jerarquía=\"" + String(e.hierarchy) + "\"" : "");
        }
        const kind = e.kind !== undefined ? String(e.kind) : (e._kind !== undefined ? String(e._kind) : "?");
        return "no (expr kind=" + kind + ")";
    }

    private key(v: PrimitiveValue): string {
        return v instanceof Date ? "d" + v.getTime() : typeof v + ":" + String(v);
    }

    private fmt(v: PrimitiveValue): string {
        if (v === null || v === undefined) return "∅";
        if (v instanceof Date) return v.toISOString().slice(0, 10);
        if (typeof v === "number") return String(Number(v.toPrecision(7)));
        return String(v);
    }

    private json(v: unknown): string {
        try { return JSON.stringify(v).slice(0, 200); } catch { return String(v); }
    }

    private paint(lines: string[]): void {
        while (this.root.firstChild) this.root.removeChild(this.root.firstChild);
        lines.forEach((t, i) => {
            const d = document.createElement("div");
            d.textContent = t === "" ? " " : t;
            if (i === 0) { d.style.fontWeight = "bold"; d.style.color = "#1F4E79"; }
            else if (/^[A-ZÁÉÍÓÚ ]+[:(]/.test(t)) d.style.fontWeight = "bold";
            if (t.indexOf("LLEGA →") >= 0 || t.indexOf("RECHAZADO") >= 0) { d.style.color = "#C00000"; d.style.fontWeight = "bold"; }
            this.root.appendChild(d);
        });
    }
}
