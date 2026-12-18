"use strict";

/*
 * Stacked Column & Bar Chart by TCViz — hito 1 (Free completo + andamiaje Pro).
 * Especificación: C:\tcviz\utillaje\notas\stacked-column-SPEC.md. Base: fork de Marimekko 1.0.1.
 *
 * Piezas: src/model.ts (cells[panel][col][serie] con «Otros» global), src/layout.ts (layout(mode) → rectángulos),
 * src/comun/* (tipografía, marca de agua y paleta comunes: no se editan aquí).
 *
 * Reglas de certificación que este fichero respeta (memorias de la cartera):
 *  - Un renderingStarted y un renderingFinished/Failed por update(). Los repintados internos (licencia, selección,
 *    teclado) llaman a draw()/paint(), NUNCA a this.update().
 *  - Selección con TODAS las identidades de cada marca, con tope MAX_IDS; por encima, selección solo dentro del visual.
 *  - Sin persistProperties en el callback de selección; sin general.filter; allowInteractions de hostCapabilities.
 *  - Medidas leídas de categorical.values[i], nunca grouped().
 */

import powerbi from "powerbi-visuals-api";
import "./../style/visual.less";
import {
    HtmlSubSelectableClass, HtmlSubSelectionHelper, SubSelectableDisplayNameAttribute,
    SubSelectableObjectNameAttribute, SubSelectableTypeAttribute,
} from "powerbi-visuals-utils-onobjectutils";
import { dataViewWildcard } from "powerbi-visuals-utils-dataviewutils";
import { STRINGS } from "./strings";
import { LANDING_ICON } from "./landingIcon";
import { createProWatermark, renderProWatermark } from "./comun/watermark";
import { styleSeriesColor } from "./comun/paleta";
import { FONT_STACK, fontStack, ptToPx, TEXT_DEFAULTS, formatterFor, formatPercent } from "./comun/tipografia";
import { EspecificacionFormato, PanelFormato, PropiedadFormato, cambiosFormato, crearPanelFormato } from "./comun/plantilla";
import { buildModel, panelColumns, Model, MCell, MSeries, MeasureIn, OTHERS } from "./model";
import { Mode, LCol, ColGeom, Seg, Rect, dataExtent, niceScale, layout, highlightRect, valueToPx } from "./layout";

import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;
import IVisual = powerbi.extensibility.visual.IVisual;
import IVisualHost = powerbi.extensibility.visual.IVisualHost;
import ISelectionId = powerbi.visuals.ISelectionId;
import ISelectionManager = powerbi.extensibility.ISelectionManager;
import DataView = powerbi.DataView;
import DataViewValueColumn = powerbi.DataViewValueColumn;
import DataViewCategoryColumn = powerbi.DataViewCategoryColumn;

// build-test.js la rellena con "test AAAA-MM-DD HH:MM v1.0.0.N"; en producción va vacía y no se pinta.
const TEST_STAMP = ""; // TEST_STAMP_MARKER

const SVG = "http://www.w3.org/2000/svg";

// ─── Licencia (igual que Marimekko) ───────────────────────────────────────────

/** Plan de pago. El Service ID que llega es editor.oferta.plan; se acepta también el Plan ID solo. */
const PLAN_IDS = ["stacked-column-pro"];
/** Y cualquier otro plan de pago de esta oferta (tramos, anual, privados) sin sacar versión. */
const OFFER_PREFIX = "tino_callarisa.stacked-column-tcviz.";
const STATE_ACTIVE = 1;
const STATE_WARNING = 2;
/** LicenseNotificationType.General: const enum, en runtime hace falta el número. */
const NOTIFY_GENERAL = 0;

function matchesPlan(sp: string, planId: string): boolean {
    return sp === planId || sp.endsWith("." + planId);
}
function isOurPaidPlan(spIdentifier: unknown): boolean {
    const sp = String(spIdentifier ?? "");
    if (PLAN_IDS.some(id => matchesPlan(sp, id))) return true;
    return sp.startsWith(OFFER_PREFIX) && !/free/i.test(sp.slice(OFFER_PREFIX.length));
}

/**
 * Tope duro de identidades por select(): Desktop convierte la lista en ORs anidados y con miles revienta su pila
 * (RangeError en SelectRefFinder.visitOr, Donut 25-11). Por encima, la selección se ve solo dentro del visual, con aviso.
 */
const MAX_IDS = 1000;
/** Vista previa Pro sin licencia: small multiples limitados a los primeros paneles. */
const PREVIEW_PANELS = 4;
const MAX_FETCH_ROUNDS = 20;
/** Tramas por serie: rayas a 135°, verticales, horizontales, puntos, aspa y cuadrícula. Others: rayas a 45°. */
const PATTERNS = 6;
/** Ancho mínimo de banda (px) antes de recortar columnas con aviso. */
const MIN_BAND = 2;

/** Enlaces de la pantalla de inicio. Solo los que existen: un enlace a 404 es causa de rechazo. */
const URL_GUIDE = "https://tinocallarisa-web.github.io/stacked-column/support.html";
const URL_PRODUCT = "https://tcviz.com/product/stacked-column/?ref=visual-stacked";
const URL_VIDEO = "https://www.youtube.com/watch?v=Yvk0Zpzy7hc";

// ─── Ajustes ──────────────────────────────────────────────────────────────────

interface Settings {
    template: string; guide: boolean;
    layout: string; orientation: string; gap: number; stackOrder: string; categoryOrder: string; totalShows: string; hideZeros: boolean;
    maxSeries: number; groupBelow: number; othersLabel: string; othersColor: string; borderColor: string; borderWidth: number;
    labels: boolean; labelContent: string; labelFontFamily: string; labelFontSize: number; labelBold: boolean; labelColor: string;
    labelUnits: string; labelPctDecimals: number; labelHideBelow: number;
    cellColor: string; baseline: string; baselineHover: boolean;
    slPos: string; slPercent: boolean;
    connShow: string; connColor: string; cmpShow: boolean; cmpShown: string;
    refConstShow: boolean; refConstValue: number; refConstLabel: string; refMeanShow: boolean; refColor: string;
    totals: boolean; totalsFontFamily: string; totalsFontSize: number; totalsBold: boolean; totalsColor: string; totalsClustered: boolean;
    markers: boolean; markerShape: string; markerSize: number;
    trendShow: boolean; trendType: string; trendPeriod: number; trendColor: string;
    valueAxis: boolean; valueAxisFontFamily: string; valueAxisFontSize: number; valueAxisBold: boolean; valueAxisColor: string; gridlines: boolean;
    valueAxisTitle: boolean; valueAxisTitleText: string;
    catAxis: boolean; catAxisFontFamily: string; catAxisFontSize: number; catAxisBold: boolean; catAxisColor: string; catAxisTitle: boolean; catAxisTitleText: string;
    legend: boolean; legendPos: string; legendFontFamily: string; legendFontSize: number; legendBold: boolean; legendColor: string;
    smCols: number; smGap: number; smTitleFontFamily: string; smTitleSize: number; smTitleColor: string; smTitleBold: boolean; smTitleAlign: string;
    smBackground: string; smBorder: boolean; smBorderColor: string;
    hcMode: string; patterns: boolean; dataPatterns: boolean; a11yFocusColor: string; a11yFocusWidth: number; minTextSize: number;
    background: string;
}

/** Tamaños de letra en pt (tabla común de la colección, src/comun/tipografia.ts). El total = cifra de etiqueta. */
const DEFAULTS: Settings = {
    template: "report", guide: true,
    layout: "stacked", orientation: "auto", gap: 30, stackOrder: "total", categoryOrder: "axis", totalShows: "net", hideZeros: false,
    maxSeries: 8, groupBelow: 2, othersLabel: "", othersColor: "#B3B0AD", borderColor: "#FFFFFF", borderWidth: 1,
    labels: true, labelContent: "auto", labelFontFamily: FONT_STACK, labelFontSize: TEXT_DEFAULTS.dataLabel, labelBold: false, labelColor: "",
    labelUnits: "auto", labelPctDecimals: 0, labelHideBelow: 3,
    cellColor: "", baseline: "", baselineHover: true,
    // Leyenda arriba por defecto (decisión de Tino, 28-11); las etiquetas al final son una opción del autor.
    slPos: "legend", slPercent: true,
    connShow: "auto", connColor: "", cmpShow: true, cmpShown: "auto",
    refConstShow: false, refConstValue: 0, refConstLabel: "", refMeanShow: false, refColor: "",
    totals: true, totalsFontFamily: FONT_STACK, totalsFontSize: TEXT_DEFAULTS.dataLabel, totalsBold: true, totalsColor: "", totalsClustered: false,
    markers: false, markerShape: "circle", markerSize: 6,
    trendShow: false, trendType: "linear", trendPeriod: 3, trendColor: "",
    valueAxis: true, valueAxisFontFamily: FONT_STACK, valueAxisFontSize: TEXT_DEFAULTS.axis, valueAxisBold: false, valueAxisColor: "#605E5C", gridlines: true,
    valueAxisTitle: false, valueAxisTitleText: "",
    catAxis: true, catAxisFontFamily: FONT_STACK, catAxisFontSize: TEXT_DEFAULTS.axis, catAxisBold: false, catAxisColor: "#605E5C", catAxisTitle: false, catAxisTitleText: "",
    legend: true, legendPos: "top", legendFontFamily: FONT_STACK, legendFontSize: TEXT_DEFAULTS.legend, legendBold: false, legendColor: "#605E5C",
    smCols: 0, smGap: 8, smTitleFontFamily: FONT_STACK, smTitleSize: TEXT_DEFAULTS.smTitle, smTitleColor: "#252423", smTitleBold: true, smTitleAlign: "left",
    smBackground: "", smBorder: false, smBorderColor: "#E1DFDD",
    hcMode: "auto", patterns: true, dataPatterns: false, a11yFocusColor: "#1F4E80", a11yFocusWidth: 2, minTextSize: TEXT_DEFAULTS.minText,
    background: "",
};

/** Clave de ajuste → [objeto, propiedad] de capabilities.json (tools/gen_capabilities.py). */
const PROPS: Record<keyof Settings, [string, string]> = {
    template: ["style", "template"], guide: ["style", "guide"],
    layout: ["chart", "layout"], orientation: ["chart", "orientation"], gap: ["chart", "gap"], stackOrder: ["chart", "stackOrder"],
    categoryOrder: ["chart", "categoryOrder"], totalShows: ["chart", "totalShows"], hideZeros: ["chart", "hideZeros"],
    maxSeries: ["series", "maxSeries"], groupBelow: ["series", "groupBelow"], othersLabel: ["series", "othersLabel"],
    othersColor: ["series", "othersColor"], borderColor: ["series", "borderColor"], borderWidth: ["series", "borderWidth"],
    labels: ["labels", "show"], labelContent: ["labels", "content"], labelFontFamily: ["labels", "fontFamily"], labelFontSize: ["labels", "fontSize"],
    labelBold: ["labels", "bold"], labelColor: ["labels", "color"], labelUnits: ["labels", "units"], labelPctDecimals: ["labels", "pctDecimals"],
    labelHideBelow: ["labels", "hideBelow"],
    cellColor: ["series", "cellColor"], baseline: ["series", "baseline"], baselineHover: ["series", "baselineHover"],
    slPos: ["legend", "seriesAs"], slPercent: ["legend", "endPercent"],
    connShow: ["connectors", "show"], connColor: ["connectors", "color"], cmpShow: ["compare", "show"], cmpShown: ["compare", "changeShown"],
    refConstShow: ["referenceLines", "constShow"], refConstValue: ["referenceLines", "constValue"], refConstLabel: ["referenceLines", "constLabel"],
    refMeanShow: ["referenceLines", "meanShow"], refColor: ["referenceLines", "color"],
    totals: ["totals", "show"], totalsFontFamily: ["totals", "fontFamily"], totalsFontSize: ["totals", "fontSize"], totalsBold: ["totals", "bold"],
    totalsColor: ["totals", "color"], totalsClustered: ["totals", "clustered"],
    markers: ["totals", "markers"], markerShape: ["totals", "markerShape"], markerSize: ["totals", "markerSize"],
    trendShow: ["trend", "show"], trendType: ["trend", "type"], trendPeriod: ["trend", "period"], trendColor: ["trend", "color"],
    valueAxis: ["valueAxis", "show"], valueAxisFontFamily: ["valueAxis", "fontFamily"], valueAxisFontSize: ["valueAxis", "fontSize"], valueAxisBold: ["valueAxis", "bold"],
    valueAxisColor: ["valueAxis", "color"], gridlines: ["valueAxis", "gridlines"], valueAxisTitle: ["valueAxis", "showTitle"],
    valueAxisTitleText: ["valueAxis", "titleText"],
    catAxis: ["categoryAxis", "show"], catAxisFontFamily: ["categoryAxis", "fontFamily"], catAxisFontSize: ["categoryAxis", "fontSize"], catAxisBold: ["categoryAxis", "bold"],
    catAxisColor: ["categoryAxis", "color"], catAxisTitle: ["categoryAxis", "showTitle"], catAxisTitleText: ["categoryAxis", "titleText"],
    legend: ["legend", "show"], legendPos: ["legend", "position"], legendFontFamily: ["legend", "fontFamily"], legendFontSize: ["legend", "fontSize"], legendBold: ["legend", "bold"],
    legendColor: ["legend", "color"],
    smCols: ["smallMultiples", "columns"], smGap: ["smallMultiples", "gap"], smTitleFontFamily: ["smallMultiples", "titleFontFamily"], smTitleSize: ["smallMultiples", "titleSize"],
    smTitleColor: ["smallMultiples", "titleColor"], smTitleBold: ["smallMultiples", "titleBold"], smTitleAlign: ["smallMultiples", "titleAlign"],
    smBackground: ["smallMultiples", "background"], smBorder: ["smallMultiples", "border"], smBorderColor: ["smallMultiples", "borderColor"],
    hcMode: ["accessibility", "highContrast"], patterns: ["accessibility", "patterns"], dataPatterns: ["accessibility", "dataPatterns"],
    a11yFocusColor: ["accessibility", "focusColor"], a11yFocusWidth: ["accessibility", "focusWidth"], minTextSize: ["accessibility", "minTextSize"],
    background: ["background", "color"],
};

/**
 * Estilos de la colección (mismos tokens que KPI Card, Line Chart, Treemap y Marimekko): una página se lee como un solo
 * informe. Report theme y Classic gratis; los seis, Pro con vista previa. Una plantilla solo rellena lo que el usuario
 * no ha tocado. Alto contraste manda sobre el estilo.
 */
const PRO_STYLES = ["boardroom", "ledger", "editorial", "signal", "aurora", "terrace"];
interface StyleTokens { bg: string; text: string; axis: string; grid: string; plan: string; up: string; down: string; series: string[]; font?: string; grad?: string; }
const STYLE_TOKENS: Record<string, StyleTokens> = {
    boardroom: { bg: "#16263D", text: "#F2F0E8", axis: "#9FB0C6", grid: "#2A3E5C", plan: "#6FCF97", up: "#6FCF97", down: "#EB8A7B", series: ["#C9A45C", "#8FB8E8", "#EB8A7B", "#6FCF97", "#C5D3E3"] },
    ledger: { bg: "#FBF8EF", text: "#231F16", axis: "#6E6652", grid: "#D9D2BE", plan: "#946A10", up: "#2F6B3B", down: "#A32A2A", series: ["#7A1F1F", "#3A3528", "#2F6B3B", "#946A10", "#B7AD92"], font: "Georgia, serif" },
    editorial: { bg: "#FFFFFF", text: "#111111", axis: "#5F5F5F", grid: "#E2E2E2", plan: "#111111", up: "#111111", down: "#D7263D", series: ["#D7263D", "#111111", "#5F5F5F", "#BDBDBD", "#8C1C2B"], font: "Georgia, serif" },
    signal: { bg: "#FFFFFF", text: "#14202B", axis: "#566472", grid: "#D9DEE4", plan: "#B7791F", up: "#1F7A4D", down: "#C0392B", series: ["#1F7A4D", "#14202B", "#B7791F", "#C0392B", "#9AA5B1"] },
    aurora: { bg: "#10395E", text: "#FFFFFF", axis: "#C5D3E3", grid: "#3A5C7E", plan: "#FFD27D", up: "#7CE7D0", down: "#FF9DB0", series: ["#7CE7D0", "#FFD27D", "#FF9DB0", "#9DB7FF", "#C5D3E3"], grad: "linear-gradient(135deg, #1B1147, #10395E 50%, #0B5A5E)" },
    terrace: { bg: "#FBF5EC", text: "#3A2A1E", axis: "#7A6450", grid: "#E5D6C2", plan: "#5E7128", up: "#5E7128", down: "#B5372A", series: ["#B5532A", "#5E7128", "#B5782A", "#B5372A", "#C9A77E"] },
};
/** Paleta Classic (la de Line Chart): los colores por defecto de Power BI, fijos aunque cambie el tema. */
const CLASSIC = ["#118DFF", "#12239E", "#E66C37", "#6B007B", "#E044A7", "#744EC2", "#D9B300", "#D64550", "#197278", "#1AAB40"];
const TEMPLATES: Record<string, Partial<Settings>> = {
    report: {},
    classic: { valueAxisColor: "#605E5C", catAxisColor: "#605E5C", legendColor: "#605E5C", smTitleColor: "#252423", smBorderColor: "#E1DFDD" },
};
for (const k of PRO_STYLES) {
    const t = STYLE_TOKENS[k];
    TEMPLATES[k] = { borderColor: t.bg, othersColor: t.grid, valueAxisColor: t.axis, catAxisColor: t.axis, legendColor: t.axis,
        smTitleColor: t.text, smBorderColor: t.grid };
}

function templateName(raw: unknown): string {
    const v = String(raw ?? "") || DEFAULTS.template;
    return TEMPLATES[v] ? v : DEFAULTS.template;
}

type Objects = powerbi.DataViewObjects | undefined;

function readSettings(objects: Objects): Settings {
    const tplName = templateName(objects?.["style"]?.["template"]);
    const tpl = TEMPLATES[tplName];
    const out: any = {};
    for (const key of Object.keys(PROPS) as (keyof Settings)[]) {
        const [obj, prop] = PROPS[key];
        const raw = objects?.[obj]?.[prop];
        if (raw !== undefined && raw !== null) {
            out[key] = typeof raw === "object" && (raw as any).solid ? (raw as any).solid.color : raw;
        } else {
            out[key] = tpl[key] !== undefined ? tpl[key] : DEFAULTS[key];
        }
    }
    out.template = tplName;
    return out as Settings;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Number.isFinite(Number(v)) ? Number(v) : lo));

// ─── Color: contraste ─────────────────────────────────────────────────────────

function hexToRgb(hex: string): [number, number, number] | null {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((hex || "").trim());
    if (!m) return null;
    let h = m[1];
    if (h.length === 3) h = h.split("").map(c => c + c).join("");
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgbToHex(r: number, g: number, b: number): string {
    return "#" + [r, g, b].map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");
}
function lerpColor(a: string, b: string, t: number): string {
    const x = hexToRgb(a), y = hexToRgb(b);
    if (!x || !y) return t < 0.5 ? a : b;
    return rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}
/** Luminancia relativa WCAG. */
function luminance(hex: string): number {
    const c = hexToRgb(hex);
    if (!c) return 1;
    const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
function contrastRatio(a: string, b: string): number {
    const la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
/** Blanco o casi negro con contraste ≥ 4,5:1 sobre el fondo; si el casi negro no llega, negro puro. */
function ink45(bg: string): string {
    const w = contrastRatio("#FFFFFF", bg), d = contrastRatio("#252423", bg);
    if (w >= d) return w >= 4.5 || contrastRatio("#000000", bg) <= w ? "#FFFFFF" : "#000000";
    return d >= 4.5 ? "#252423" : "#000000";
}
/** El color elegido si se lee (≥ 4,5:1); si no, blanco o negro. Vacío = automático. */
function readableInk(chosen: string, bg: string): string {
    if (!hexToRgb(bg)) return chosen || "#252423";
    if (chosen && hexToRgb(chosen) && contrastRatio(chosen, bg) >= 4.5) return chosen;
    return ink45(bg);
}

// ─── Tipos de dibujo ──────────────────────────────────────────────────────────

interface Series extends MSeries { color: string; selector: powerbi.data.Selector | undefined; }
interface Cell extends MCell { ids: ISelectionId[]; tips: { name: string; value: string }[]; /** Color de la regla fx de su fila. */ rule: string | null; }
interface PanelOpt { small: boolean; vaHere: boolean; endLabels: boolean; /** x del panel en el visual (límite izquierdo real de las etiquetas giradas). */ x0: number; }
interface ProFeature { id: string; label: string; }
interface HC { on: boolean; fg: string; bg: string; sel: string; }
interface Fonts { lab: number; tot: number; va: number; ca: number; leg: number; sm: number; note: number; sl: number; fSl: string;
    fLab: string; fTot: string; fVa: string; fCa: string; fLeg: string; fSm: string; }

// ─── Visual ───────────────────────────────────────────────────────────────────

export class Visual implements IVisual {
    private host: IVisualHost;
    private root: HTMLDivElement;
    private svg: SVGSVGElement;
    private landingEl: HTMLDivElement;
    private watermarkEl: HTMLDivElement;
    private noteEl: HTMLDivElement;
    private guideEl: HTMLDivElement;
    private liveEl: HTMLDivElement;
    private stampEl: HTMLDivElement;
    private selectionManager: ISelectionManager;
    private events: powerbi.extensibility.IVisualEventService;
    private loc: powerbi.extensibility.ILocalizationManager;
    private measureCtx: CanvasRenderingContext2D | null = null;
    private s: Settings = DEFAULTS;
    private model: Model | null = null;
    private series: Series[] = [];
    private seriesByKey = new Map<string, Series>();
    private cells = new Map<string, Cell>();
    private rowIds: ISelectionId[] = [];
    /** Clave de identidad de fila → celdas (varias si cada medida es una serie). */
    private idToCells = new Map<string, string[]>();
    private emptyReason = "";
    private timeAxis = false;
    private valueFormat: string | undefined;
    private measureName = "";
    private axisName = "";
    private legendName = "";
    private lastOptions: VisualUpdateOptions | null = null;
    private lastDv: DataView | undefined;
    private hasData = false;
    private restoredIds: ISelectionId[] = [];
    /** Selección por encima de MAX_IDS: solo dentro del visual, con aviso. */
    private localKeys: Set<string> | null = null;
    private localRows = 0;
    private keySeq = 0;
    private keyboardNav = false;
    private focusKey = "";
    private sc = 1;
    private curLook: StyleTokens | null = null;
    /** Notas que salen del dibujo (columnas recortadas, negativos excluidos). */
    private drawNotes: string[] = [];
    /** Serie bajo el ratón (conectores en banda); repintado sin rehacer el SVG. */
    private hoverSer: string | null = null;
    /** Serie a la base (Pro) y su vista previa transitoria al pasar por la leyenda (no se guarda). */
    private baselineKey = "";
    private previewBaseline = "";
    private baselineMissing = "";
    /** Orden de la leyenda antes de bajar una serie a la base. */
    private legendOrder: Series[] = [];
    public visualOnObjectFormatting: powerbi.extensibility.visual.VisualOnObjectFormatting;
    private subSelectionHelper: HtmlSubSelectionHelper;
    private formatMode = false;
    private guideStep = 2;
    private lastFetchCount = 0;
    private fetchRounds = 0;
    private truncatedAt = 0;

    // Licencia
    private isPro = false; // ISPRO_MARKER
    private licenseRequested = false;
    private licenseResolved = false;
    private licenseEnvUnsupported = false;
    private lastBlockedNotice = "";
    private licenseIconShown = false;
    private licenseIconTimer: number | null = null;
    private destroyed = false;
    /** 1.1: panel de copiar/pegar formato (pieza común plantilla.ts). */
    private panelFormato: PanelFormato | null = null;

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.events = options.host.eventService;
        this.loc = options.host.createLocalizationManager();
        this.selectionManager = options.host.createSelectionManager();

        this.root = document.createElement("div");
        this.root.className = "tcsc";
        options.element.appendChild(this.root);
        this.svg = document.createElementNS(SVG, "svg") as SVGSVGElement;
        this.svg.setAttribute("role", "listbox");
        this.svg.setAttribute("aria-multiselectable", "true");
        this.root.appendChild(this.svg);
        this.landingEl = document.createElement("div");
        this.landingEl.className = "tcsc-landing";
        this.root.appendChild(this.landingEl);
        this.noteEl = document.createElement("div");
        this.noteEl.className = "tcsc-note";
        this.root.appendChild(this.noteEl);
        this.liveEl = document.createElement("div");
        this.liveEl.className = "tcsc-live";
        this.liveEl.setAttribute("aria-live", "polite");
        this.root.appendChild(this.liveEl);
        this.stampEl = document.createElement("div");
        this.stampEl.className = "tcsc-stamp";
        this.root.appendChild(this.stampEl);
        this.watermarkEl = createProWatermark(this.root);
        this.guideEl = document.createElement("div");
        this.guideEl.className = "tcsc-guide";
        this.root.appendChild(this.guideEl);
        try { this.measureCtx = document.createElement("canvas").getContext("2d"); } catch { this.measureCtx = null; }

        this.subSelectionHelper = HtmlSubSelectionHelper.createHtmlSubselectionHelper({
            hostElement: options.element,
            subSelectionService: options.host.subSelectionService,
            selectionIdCallback: () => undefined,
        });
        this.visualOnObjectFormatting = {
            getSubSelectionStyles: (subs) => this.getSubSelectionStyles(subs),
            getSubSelectionShortcuts: (subs) => this.getSubSelectionShortcuts(subs),
            getSubSelectables: (filter) => this.subSelectionHelper.getAllSubSelectables(filter),
        };

        this.svg.addEventListener("click", (e) => {
            if ((e.target as Element).closest?.("[data-pt],[data-col],[data-series]")) return;
            if (!this.canInteract || this.formatMode) return;
            this.localKeys = null;
            this.restoredIds = [];
            this.selectionManager.clear().then(() => this.paint());
        });
        this.svg.addEventListener("contextmenu", (e) => {
            if ((e.target as Element).closest?.("[data-pt]")) return;
            e.preventDefault();
            if (!this.canInteract) return;
            this.selectionManager.showContextMenu({} as ISelectionId, { x: e.clientX, y: e.clientY });
        });
        // Marcadores y selección hecha desde fuera: solo repintar. Nunca persistProperties aquí.
        this.selectionManager.registerOnSelectCallback((ids: ISelectionId[]) => {
            this.restoredIds = ids || [];
            this.localKeys = null;
            this.paint();
        });
    }

    public destroy(): void {
        this.destroyed = true;
        this.cancelLicenseIcon();
    }

    private get canInteract(): boolean {
        const h: any = this.host;
        return (h.hostCapabilities?.allowInteractions ?? h.allowInteractions) !== false;
    }

    // ── Textos ────────────────────────────────────────────────────────────────

    /**
     * Primero la tabla del bundle (src/strings.ts): Power BI Desktop solo traduce con getDisplayName las claves
     * declaradas en capabilities.json, y los textos propios del visual no lo están.
     */
    private t(key: string, fallback: string): string {
        const own = this.stringsFor()?.[key];
        if (own) return own;
        try { const v = this.loc.getDisplayName(key); return v && v !== key ? v : fallback; } catch { return fallback; }
    }

    private stringsFor(): Record<string, string> | undefined {
        const loc = String(this.host?.locale || "");
        if (!loc || /^en/i.test(loc)) return undefined;
        if (STRINGS[loc]) return STRINGS[loc];
        const lang = loc.split("-")[0].toLowerCase();
        const k = Object.keys(STRINGS).sort().find(x => x.toLowerCase().startsWith(lang + "-"));
        return k ? STRINGS[k] : undefined;
    }

    private get culture(): string { return this.host.locale; }

    // ── Update ────────────────────────────────────────────────────────────────

    public update(options: VisualUpdateOptions): void {
        this.events.renderingStarted(options);
        try {
            this.lastOptions = options;
            const dv = options.dataViews?.[0];
            this.lastDv = dv;
            this.s = readSettings(dv?.metadata?.objects);
            this.formatMode = !!(options as any).formatMode;
            this.subSelectionHelper.setFormatMode(this.formatMode);
            if (dv && this.streamSegments(options, dv)) {
                // Se ha pedido el siguiente bloque: Power BI volverá a llamar a update() con todo junto.
                this.events.renderingFinished(options);
                return;
            }
            this.readData();
            if (this.hasData) this.requestLicense();
            this.draw();
            this.updateOutlines(options);
            this.events.renderingFinished(options);
        } catch (e) {
            this.events.renderingFailed(options, String(e));
            console.error("[StackedColumn]", e);
        }
    }

    private get isDesktop(): boolean {
        const env = Number((this.host as any)?.hostEnv);
        return isFinite(env) && env > 0 ? (env & 4) !== 0 : false;
    }

    /** Filas por bloques (window 30000): pide el siguiente mientras Power BI diga que hay más (metadata.segment). */
    private streamSegments(options: VisualUpdateOptions, dv: DataView): boolean {
        const op = (options as any).operationKind;
        if (op !== 1 && op !== 2) { this.lastFetchCount = 0; this.fetchRounds = 0; }
        this.truncatedAt = 0;
        if (!(dv.metadata as any)?.segment) return false;
        const loaded = dv.categorical?.categories?.[0]?.values?.length ?? 0;
        if (loaded > this.lastFetchCount && this.fetchRounds < MAX_FETCH_ROUNDS) {
            this.lastFetchCount = loaded;
            this.fetchRounds++;
            if (this.host.fetchMoreData(true)) return true;
        }
        this.truncatedAt = loaded;
        return false;
    }

    // ── Pro: qué se pide y qué se dibuja ──────────────────────────────────────

    private isEditing(): boolean {
        const vm = (this.lastOptions as any)?.viewMode;
        return typeof vm === "number" && vm !== 0;
    }

    /** Vista previa: sin licencia, editando y con la licencia ya leída. En lectura, siempre el resultado gratuito. */
    private isPreview(): boolean {
        return !this.isPro && this.isEditing() && this.licenseResolved && !this.licenseEnvUnsupported;
    }

    private get proActive(): boolean { return this.isPro || this.isPreview(); }

    private roleBound(role: string): boolean {
        return !!this.lastDv?.metadata?.columns?.some(c => c.roles?.[role]);
    }

    /**
     * Funciones de pago que el informe está pidiendo (hito 1: andamiaje; Compare with, small multiples completos y
     * Baseline series llegan en el hito 2). El gráfico de los tres modos, «Otros», totales y etiquetas son gratis.
     */
    private attemptedPro(): ProFeature[] {
        const out: ProFeature[] = [];
        const add = (on: boolean, id: string, key: string, fb: string) => { if (on) out.push({ id, label: this.t(key, fb) }); };
        add(this.roleBound("panel"), "panel", "Feat_panel", "small multiples");
        add(this.roleBound("comparison"), "comparison", "Feat_comparison", "change in mix");
        add(PRO_STYLES.indexOf(this.s.template) >= 0, "style", "Feat_style", "style templates");
        add(!!String(this.s.baseline || "").trim(), "baseline", "Feat_baseline", "baseline series");
        add(this.s.stackOrder === "change", "sortchange", "Feat_sortChange", "sort by change in mix");
        return out;
    }

    /** Ajustes que se dibujan: sin Pro activo, cada función de pago vuelve a su valor gratuito. */
    private effective(): Settings {
        if (this.proActive) return this.s;
        let s = { ...this.s };
        if (PRO_STYLES.indexOf(s.template) >= 0) {
            // El estilo Pro no se aplica: los colores que puso la plantilla vuelven a los de Report theme.
            const raw = readSettings({ ...(this.lastDv?.metadata?.objects || {}), style: { ...(this.lastDv?.metadata?.objects?.["style"] || {}), template: "report" } });
            s = { ...raw, template: "report" };
        }
        if (s.stackOrder === "change") s.stackOrder = "total";
        s.baseline = "";
        return s;
    }

    private get mode(): Mode {
        const m = this.s.layout;
        return m === "percent" || m === "clustered" ? m : "stacked";
    }

    private vertical(): boolean {
        const o = this.s.orientation;
        if (o === "columns") return true;
        if (o === "bars") return false;
        return this.timeAxis;
    }

    /** Tokens del estilo que se dibuja (null con Report theme, Classic o alto contraste). */
    private look(): StyleTokens | null { return this.curLook; }
    private computeLook(): StyleTokens | null {
        const t = this.effective().template;
        return !this.hc().on && PRO_STYLES.indexOf(t) >= 0 ? STYLE_TOKENS[t] : null;
    }
    private inkMain(): string {
        const p: any = this.host.colorPalette;
        return this.look()?.text ?? p?.foreground?.value ?? "#252423";
    }
    private inkDim(): string {
        const p: any = this.host.colorPalette;
        return this.look()?.axis ?? p?.foregroundNeutralSecondary?.value ?? "#605E5C";
    }
    /** Fondo sobre el que se leen los textos de fuera de las barras. */
    private pageBg(): string {
        const hc = this.hc();
        if (hc.on) return hc.bg;
        const lk = this.look();
        if (lk) return lk.bg;
        return hexToRgb(this.s.background || "") ? this.s.background : "#FFFFFF";
    }

    // ── Datos ─────────────────────────────────────────────────────────────────

    private num(v: any): number | null {
        if (v === null || v === undefined || v === "") return null;
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
    }

    /** Clave estable de un valor de categoría (fecha por instante, no por su texto). */
    private keyVal(v: unknown): string {
        if (v instanceof Date) return "d" + v.getTime();
        return v === null || v === undefined ? "\u0000" : typeof v + ":" + String(v);
    }

    /**
     * Texto de un valor de categoría. Fechas en HORA LOCAL (nunca toISOString: 2026-01-01 a medianoche local salía
     * 2025-12-31 en UTC, caso h del 27-11) con el formato de la columna o, sin formato, mes y año si es día 1.
     */
    private label(col: DataViewCategoryColumn, v: unknown): string {
        if (v === null || v === undefined || v === "") return this.t("UI_Blank", "(Blank)");
        if (v instanceof Date) {
            const f = col.source.format;
            if (f) { try { return formatterFor(this.host, f).format(v); } catch { /* sigue */ } }
            try {
                if (v.getDate() === 1 && v.getHours() === 0) return new Intl.DateTimeFormat(this.culture, { month: "short", year: "numeric" }).format(v);
                return new Intl.DateTimeFormat(this.culture, { year: "numeric", month: "2-digit", day: "2-digit" }).format(v);
            } catch { return v.toDateString(); }
        }
        if (typeof v === "number" && col.source.format) {
            try { return formatterFor(this.host, col.source.format).format(v); } catch { /* sigue */ }
        }
        return String(v);
    }

    /** Eje de tiempo (Auto → columnas): fecha, número, jerarquía de fechas o texto con forma de periodo. */
    private isTimeAxis(cols: DataViewCategoryColumn[]): boolean {
        const src = cols[0].source;
        if (src.type?.dateTime || src.type?.numeric || src.type?.integer) return true;
        if (/Date Hierarchy|\.Variation\./i.test(src.queryName || "")) return true;
        const vals = cols[0].values.slice(0, 12).filter(v => v !== null && v !== undefined).map(v => String(v).trim());
        if (!vals.length) return false;
        const period = /^(\d{4}([-/. ]?(0?[1-9]|1[0-2]|Q[1-4]|T[1-4]|W\d{1,2}))?|(Q|T|Qtr |Trim(estre)? ?)[1-4]( \d{4})?|\d{1,2}[-/]\d{4}|[A-Za-zÀ-ÿ]{3,10}\.? \d{2,4})$/i;
        return vals.every(v => period.test(v));
    }

    private formatOf(col: DataViewValueColumn): string | undefined {
        return col.source.format || undefined;
    }

    private rowFormat(col: { objects?: powerbi.DataViewObjects[] } | undefined, i: number): string | undefined {
        const f = (col?.objects?.[i] as any)?.general?.formatString;
        return typeof f === "string" && f ? f : undefined;
    }

    /** Color de la regla fx de la fila i: según el host llega en la columna de valor o en una de categoría. */
    private ruleOf(cols: { objects?: powerbi.DataViewObjects[] }[], i: number): string | null {
        for (const c of cols) {
            const col = (c?.objects?.[i] as any)?.series?.cellColor?.solid?.color;
            if (typeof col === "string" && col) return col;
        }
        return null;
    }

    private keyOf(id: any): string {
        const k = id?.getKey?.();
        if (typeof k === "string") return k;
        const sel = id?.getSelector?.();
        return sel ? JSON.stringify(sel) : "#" + (++this.keySeq);
    }

    /** Construye el modelo, los colores y las identidades. hasData = false → pantalla de inicio o estado vacío. */
    private readData(): void {
        const dv = this.lastDv;
        this.model = null; this.series = []; this.seriesByKey.clear(); this.cells.clear(); this.idToCells.clear(); this.rowIds = [];
        this.hasData = false; this.emptyReason = "";
        const cat = dv?.categorical;
        const cats = cat?.categories || [];
        const vcols: DataViewValueColumn[] = cat?.values ? Array.from(cat.values) : [];
        const catCols = cats.filter(c => c.source.roles?.["category"]);
        const valCols = vcols.filter(c => c.source.roles?.["values"]);
        if (!catCols.length && !valCols.length) { this.emptyReason = "landing"; return; }
        if (!catCols.length) { this.emptyReason = "axis"; return; }
        if (!valCols.length) { this.emptyReason = "values"; return; }
        const pro = this.proActive;
        const s = this.effective();
        const serCol = cats.find(c => c.source.roles?.["series"]);
        const panelCol = pro ? cats.find(c => c.source.roles?.["panel"]) : undefined;
        const cmpCol = pro ? vcols.find(c => c.source.roles?.["comparison"]) : undefined;
        const tipCols = vcols.filter(c => c.source.roles?.["tooltips"]);
        const n = catCols[0].values.length;
        this.timeAxis = this.isTimeAxis(catCols);
        this.axisName = catCols.map(c => c.source.displayName).join(" · ");
        this.legendName = serCol?.source.displayName || "";
        this.measureName = valCols[0].source.displayName;

        const measures: MeasureIn[] = valCols.map(c => ({
            name: c.source.displayName, queryName: c.source.queryName || c.source.displayName,
            values: c.values as unknown[], highlights: (c.highlights as unknown[]) || null,
            format: this.formatOf(c), rowFormat: (i: number) => this.rowFormat(c, i),
        }));
        // «Otros» igual en los tres modos (Tino, 28-11): 8 por defecto también en Clustered; quien quiera menos lo baja.
        const model = buildModel({
            n,
            colKey: catCols.length === 1 ? (i => this.keyVal(catCols[0].values[i])) : (i => catCols.map(c => this.keyVal(c.values[i])).join("\u0002")),
            colLabel: i => catCols.map(c => this.label(c, c.values[i])).join(" "),
            serName: serCol ? (i => this.label(serCol, serCol.values[i])) : null,
            panelName: panelCol ? (i => this.label(panelCol, panelCol.values[i])) : null,
            measures,
            cmp: cmpCol ? (cmpCol.values as unknown[]) : null,
            maxSeries: s.maxSeries > 0 ? clamp(Math.round(s.maxSeries), 1, 60) : 8,
            groupBelow: clamp(s.groupBelow, 0, 50) / 100,
            stackOrder: s.stackOrder, categoryOrder: s.categoryOrder,
            othersLabel: String(s.othersLabel || "").trim() || this.t("UI_Others", "Others"),
        });
        this.model = model;
        // Formato de la medida para ejes y totales: el de la columna, o el dinámico si todas las filas traen el mismo.
        this.valueFormat = measures[0].format;
        if (model.byMeasure && model.mixedFormats) this.valueFormat = undefined;

        // Identidades por fila: todas las columnas de categoría de la fila (Axis + Legend + Small multiples).
        const allCats = [...catCols, ...(serCol ? [serCol] : []), ...(panelCol ? [panelCol] : [])];
        for (let i = 0; i < n; i++) {
            let b = this.host.createSelectionIdBuilder();
            for (const c of allCats) b = b.withCategory(c, i);
            this.rowIds.push(b.createSelectionId());
        }

        // Colores ligados a la CLAVE de la serie, por su puesto en el total (no por la posición en la pila): cambiar de
        // modo u orden no recolorea. Report theme: colorPalette.getColor pedido siempre en el mismo orden.
        const look = this.computeLook();
        const classic = s.template === "classic";
        const byRank = model.series.filter(x => !x.others).slice().sort((a, b) => a.rank - b.rank);
        const colorOf = new Map<string, string>();
        for (const ms of byRank) {
            const own = serCol ? (serCol.objects?.[ms.firstRow]?.["series"]?.["fill"] as any)?.solid?.color
                : (valCols[ms.measure]?.source?.objects?.["series"]?.["fill"] as any)?.solid?.color;
            colorOf.set(ms.key, own || (look ? styleSeriesColor(look.series, ms.rank) : classic ? CLASSIC[ms.rank % CLASSIC.length]
                : this.host.colorPalette.getColor(ms.name).value));
        }
        this.series = model.series.map(ms => {
            let selector: powerbi.data.Selector | undefined;
            if (!ms.others) {
                selector = serCol
                    ? (this.host.createSelectionIdBuilder().withCategory(serCol, ms.firstRow).createSelectionId() as any).getSelector?.()
                    : { metadata: valCols[ms.measure]?.source.queryName } as any;
            }
            return { ...ms, color: ms.others ? (s.othersColor || "#B3B0AD") : colorOf.get(ms.key), selector };
        });
        this.series.forEach(se => this.seriesByKey.set(se.key, se));
        // Serie a la base (Pro): la elegida en el panel, o la de la vista previa al pasar por la leyenda, baja al eje.
        this.legendOrder = this.series.slice();
        this.baselineMissing = "";
        const bName = String(s.baseline || "").trim();
        let bk = this.previewBaseline && this.proActive ? this.previewBaseline : "";
        if (!bk && bName) {
            bk = this.series.find(x => !x.others && x.name.toLowerCase() === bName.toLowerCase())?.key ?? "";
            if (!bk) this.baselineMissing = bName;
        }
        this.baselineKey = bk && this.seriesByKey.has(bk) && !this.seriesByKey.get(bk).others ? bk : "";
        if (this.baselineKey) {
            const first = this.seriesByKey.get(this.baselineKey);
            this.series = [first, ...this.series.filter(x => x !== first)];
            this.series.forEach((x, k) => { x.slot = k; });
            model.series = this.series.map(x => model.series.find(m => m.key === x.key));
        }

        model.cells.forEach((mc, key) => {
            const ids: ISelectionId[] = [];
            const seen = new Set<string>();
            for (const r of mc.rows) {
                const id = this.rowIds[r];
                const k = this.keyOf(id);
                const list = this.idToCells.get(k);
                if (list) { if (list.indexOf(key) < 0) list.push(key); } else this.idToCells.set(k, [key]);
                if (!seen.has(k)) { seen.add(k); ids.push(id); }
            }
            let tips: { name: string; value: string }[] = [];
            if (mc.ser !== OTHERS && tipCols.length && mc.rows.length) {
                const i = mc.rows[0];
                tips = tipCols.map(tc => {
                    const raw = tc.values[i];
                    const nv = this.num(raw);
                    return { name: tc.source.displayName, value: nv !== null ? this.fmtFull(nv, this.rowFormat(tc, i) ?? this.formatOf(tc)) : (raw === null || raw === undefined ? "" : String(raw)) };
                });
            }
            // fx: color de la regla de su primera fila (series.cellColor); «Otros» conserva el suyo (junta series distintas).
            const vc = model.byMeasure ? valCols[mc.measure] : valCols[0];
            const rule = mc.ser !== OTHERS && mc.rows.length ? this.ruleOf([vc, ...allCats], mc.rows[0]) : null;
            this.cells.set(key, { ...mc, ids, tips, rule });
        });
        this.hasData = this.cells.size > 0;
        if (!this.hasData) this.emptyReason = "nodata";
    }

    // ── Números ───────────────────────────────────────────────────────────────

    private static isPct(fmt: string | undefined): boolean {
        return !!fmt && /%/.test(fmt.replace(/"[^"]*"|\\./g, ""));
    }

    /** Formato por defecto propio si la medida llega sin formato (columna sumada, caso 2 del 27-11). */
    private static defaultFmt(v: number): string {
        return Math.abs(v) >= 100 ? "#,0" : "#,0.##";
    }

    /** Valor completo (tooltip, lector de pantalla). */
    private fmtFull(v: number, fmt: string | undefined): string {
        if (v === null || v === undefined || !isFinite(v)) return this.t("UI_Blank", "(Blank)");
        try { return formatterFor(this.host, fmt || Visual.defaultFmt(v)).format(v); } catch { return String(v); }
    }

    /**
     * Valor corto para etiquetas, totales y eje: el formato de la medida + host.locale, con Display units
     * (Auto / None / Thousands / Millions / Billions). Auto: tres cifras significativas (490 K, 2,06 M).
     */
    private fmtShort(v: number, fmt: string | undefined, units: string = this.s.labelUnits, ref?: number): string {
        if (v === null || v === undefined || !isFinite(v)) return "";
        const f = fmt || Visual.defaultFmt(v);
        const fixed: Record<string, number> = { thousands: 1e3, millions: 1e6, billions: 1e9 };
        try {
            if (Visual.isPct(f) || units === "none") return formatterFor(this.host, f).format(v);
            if (fixed[units]) return formatterFor(this.host, f, fixed[units], { precision: 1 }).format(v);
            const a = Math.abs(ref ?? v);
            if (a < 1000) return formatterFor(this.host, f).format(v);
            const unit = a >= 1e12 ? 1e12 : a >= 1e9 ? 1e9 : a >= 1e6 ? 1e6 : 1e3;
            const precision = Math.max(0, Math.min(2, 3 - (Math.floor(Math.log10(Math.max(a / unit, 1))) + 1)));
            return formatterFor(this.host, f, a, { precision }).format(v);
        } catch { return formatterFor(this.host, undefined).format(v); }
    }

    /** Marca del eje: la unidad del mayor extremo y solo los decimales que pide el paso (0, 0,5 M, 1 M; nunca 0.00M). */
    private fmtTick(v: number, dom: [number, number], step: number): string {
        const f = this.valueFormat || "#,0.##";
        if (Visual.isPct(f)) return this.fmtFull(v, f);
        const ref = Math.max(Math.abs(dom[0]), Math.abs(dom[1]));
        const unit = this.s.labelUnits === "thousands" ? 1e3 : this.s.labelUnits === "millions" ? 1e6 : this.s.labelUnits === "billions" ? 1e9
            : this.s.labelUnits === "none" ? 1 : ref >= 1e9 ? 1e9 : ref >= 1e6 ? 1e6 : ref >= 1e3 ? 1e3 : 1;
        const q = step / unit;
        let dec = 0;
        while (dec < 2 && Math.abs(Math.round(q * Math.pow(10, dec)) - q * Math.pow(10, dec)) > 1e-6) dec++;
        try {
            if (unit === 1) return formatterFor(this.host, f, undefined, { precision: dec }).format(v);
            return formatterFor(this.host, f, unit, { precision: dec }).format(v);
        } catch { return String(v); }
    }

    private pct(v: number, d = 0): string {
        return formatPercent(this.host, v, clamp(Math.round(d), 0, 3));
    }

    private cellFmt(c: MCell): string | undefined {
        return c.fmt || this.valueFormat;
    }

    // ── Texto: medida y tamaño ────────────────────────────────────────────────

    /** Tamaño de letra en px: el del panel (pt → px) por la escala del visual, nunca bajo 8 px ni el mínimo de Accesibilidad. */
    private fz(pt: number): number {
        const minPx = Math.max(8, ptToPx(clamp(this.s.minTextSize, 5, 24)));
        return Math.max(minPx, ptToPx(clamp(pt, 5, 60)) * this.sc);
    }

    /**
     * Cadena de fuente de un ajuste. Un valor que no sea texto se trata como el de por defecto; y si la fuente elegida no
     * trae familia genérica, se le añade la cadena de la colección detrás: si el navegador no la tiene, sale Segoe UI y no
     * el Times por defecto del SVG (visto por Tino en las etiquetas al final, 28-11).
     */
    private fam(raw: unknown): string {
        const v = typeof raw === "string" ? raw : "";
        const lk = this.look();
        if (lk?.font && (!v || v === FONT_STACK)) return lk.font;
        const f = fontStack(v);
        return /(^|,)\s*(serif|sans-serif|monospace|cursive|fantasy|system-ui)\s*$/i.test(f) ? f : f + ", " + FONT_STACK;
    }

    /** Ancho real de un texto (canvas measureText): las etiquetas se colocan midiendo, no estimando. */
    private tw(txt: string, px: number, family: string = FONT_STACK, bold = false): number {
        const ctx = this.measureCtx;
        if (!ctx) return txt.length * px * (bold ? 0.6 : 0.55);
        // tipografia: px (px ya viene convertido de pt con fz())
        ctx.font = (bold ? "600 " : "400 ") + px + "px " + family;
        return ctx.measureText(txt).width;
    }

    private fit(txt: string, px: number, maxW: number, family?: string, bold = false): string {
        if (this.tw(txt, px, family, bold) <= maxW) return txt;
        let lo = 0, hi = txt.length;
        while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (this.tw(txt.slice(0, m) + "…", px, family, bold) <= maxW) lo = m; else hi = m - 1; }
        return lo < 1 ? "" : txt.slice(0, lo) + "…";
    }

    private fonts(): Fonts {
        const s = this.effective();
        return {
            lab: this.fz(s.labelFontSize), tot: this.fz(s.totalsFontSize), va: this.fz(s.valueAxisFontSize), ca: this.fz(s.catAxisFontSize),
            leg: this.fz(s.legendFontSize), sm: this.fz(s.smTitleSize), note: this.fz(TEXT_DEFAULTS.note),
            // Las etiquetas de serie al final son la leyenda puesta al final: misma fuente, tamaño, negrita y color.
            sl: this.fz(s.legendFontSize), fSl: this.fam(s.legendFontFamily),
            fLab: this.fam(s.labelFontFamily), fTot: this.fam(s.totalsFontFamily), fVa: this.fam(s.valueAxisFontFamily),
            fCa: this.fam(s.catAxisFontFamily), fLeg: this.fam(s.legendFontFamily), fSm: this.fam(s.smTitleFontFamily),
        };
    }

    // ── Dibujo ────────────────────────────────────────────────────────────────

    private clearSvg(): void {
        while (this.svg.firstChild) this.svg.removeChild(this.svg.firstChild);
    }

    private el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element): SVGElementTagNameMap[K] {
        const e = document.createElementNS(SVG, tag) as SVGElementTagNameMap[K];
        for (const k in attrs) e.setAttribute(k, String(attrs[k]));
        parent.appendChild(e);
        return e;
    }

    /** Alto contraste: el del sistema (colores del tema de Windows) o forzado desde Accesibilidad. */
    private hc(): HC {
        const p: any = this.host.colorPalette;
        const sys = !!p?.isHighContrast;
        if (sys) return { on: true, fg: p?.foreground?.value || "#000000", bg: p?.background?.value || "#FFFFFF", sel: p?.foregroundSelected?.value || p?.foreground?.value || "#000000" };
        if (this.s.hcMode === "on") return { on: true, fg: "#000000", bg: "#FFFFFF", sel: "#1F4E80" };
        return { on: false, fg: "#000000", bg: "#FFFFFF", sel: "#000000" };
    }

    private patternDefs(hc: HC): void {
        const defs = this.el("defs", {}, this.svg);
        const make = (id: string, kind: number, color: string, op: number) => {
            const attrs: Record<string, string | number> = { id, width: 6, height: 6, patternUnits: "userSpaceOnUse" };
            if (kind === 0) attrs.patternTransform = "rotate(45)";
            else if (kind === 1) attrs.patternTransform = "rotate(135)";
            else if (kind === 3) attrs.patternTransform = "rotate(90)";
            const p = this.el("pattern", attrs, defs);
            const ln = (x1: number, y1: number, x2: number, y2: number) =>
                this.el("line", { x1, y1, x2, y2, stroke: color, "stroke-width": 1.4, "stroke-opacity": op }, p);
            if (kind === 4) this.el("circle", { cx: 3, cy: 3, r: 1.3, fill: color, "fill-opacity": op }, p);
            else if (kind === 5) { ln(0, 0, 6, 6); ln(6, 0, 0, 6); }
            else if (kind === 6) { ln(1, 0, 1, 6); ln(0, 1, 6, 1); }
            else ln(1, 0, 1, 6);
        };
        make("tcsc-stripe", 0, hc.on ? hc.fg : (this.look()?.axis ?? "#605E5C"), hc.on ? 1 : 0.45);
        for (let i = 0; i < PATTERNS; i++) {
            if (hc.on) make("tcsc-p" + i + "h", i + 1, hc.fg, 1);
            else { make("tcsc-p" + i + "d", i + 1, "#252423", 0.45); make("tcsc-p" + i + "l", i + 1, "#FFFFFF", 0.65); }
        }
    }

    private patternOf(se: Series, fill: string, s: Settings, hc: HC): string | null {
        if (se.others) return s.patterns || hc.on ? "url(#tcsc-stripe)" : null;
        if (!s.dataPatterns && !hc.on) return null;
        const k = Math.max(0, this.series.indexOf(se)) % PATTERNS;
        return `url(#tcsc-p${k}${hc.on ? "h" : ink45(fill) === "#FFFFFF" ? "l" : "d"})`;
    }

    /** Color de un segmento: «Otros» el suyo; si no, la regla fx de su fila, el color fijo fx o el de su serie. */
    private fillOf(se: Series, hc: HC, cell?: Cell | MCell): string {
        if (hc.on) return hc.bg;
        if (se.others) return se.color;
        return (cell as Cell)?.rule || this.s.cellColor || se.color;
    }

    /** Dibuja con el último dataView. Lo usan update() y el repintado tras resolver la licencia (sin eventos). */
    private draw(): void {
        if (this.destroyed || !this.lastOptions) return;
        const vp = this.lastOptions.viewport;
        const hc = this.hc();
        this.curLook = this.hasData ? this.computeLook() : null;
        const look = this.curLook;
        this.root.style.background = hc.on ? hc.bg : (look ? (look.grad ?? look.bg) : (this.s.background || "transparent"));
        this.root.style.fontFamily = look?.font ?? FONT_STACK;
        // Texto que escala con el visual (norma 20-11): por encima de ~760×440, el tamaño elegido.
        this.sc = clamp(Math.min(vp.width / 760, vp.height / 440), 0.6, 1);
        this.subSelectable(this.root, "background", this.t("Obj_background", "Background"), powerbi.visuals.SubSelectionStylesType.Shape);
        this.guideEl.style.display = "none";
        this.renderStamp();
        if (!this.hasData) {
            this.clearSvg(); this.noteEl.style.display = "none";
            renderProWatermark(this.watermarkEl, null);
            if (this.emptyReason === "nodata") this.emptyState(vp.width, vp.height);
            else this.landing(vp.width, vp.height);
            this.warnings();
            return;
        }
        this.landingEl.style.display = "none";
        this.svg.style.display = "";
        const s = this.effective();
        const notes = this.preNotes();
        // Primer dibujo: notas del dibujo (negativos excluidos, columnas recortadas). Si añade una, se recoloca.
        const noteH = (list: string[]) => list.length ? Math.ceil(this.fonts().note + 6) : 0;
        this.render(s, vp.width, Math.max(60, vp.height - noteH(notes)));
        let all = notes.concat(this.drawNotes);
        if (noteH(all) !== noteH(notes)) {
            this.render(s, vp.width, Math.max(60, vp.height - noteH(all)));
            all = notes.concat(this.drawNotes);
        }
        this.setNote(all);
        this.renderWatermark(vp.width, vp.height);
        this.renderGuide();
        this.renderFormatPanel();
        this.warnings();
        this.notifyProFeatureBlocked();
        this.paint();
    }

    private renderStamp(): void {
        const stamp: string = TEST_STAMP;
        this.stampEl.style.display = stamp ? "block" : "none";
        this.stampEl.textContent = stamp ? "[" + stamp + "]" : "";
    }

    /** Leyenda horizontal en hasta maxRows filas; lo que no cabe va en «+n more» al final de la última. */
    private legendRows(W: number, fl: number, fam: string, maxRows: number, nameW: number, list: Series[] = this.series): { filas: { se: Series; x: number }[][]; hidden: Series[]; plusX: number; nameW: number } {
        const filas: { se: Series; x: number; w: number }[][] = [[]];
        let x = 4, placed = 0;
        for (const se of list) {
            const w = fl + 6 + Math.min(nameW, this.tw(se.name, fl, fam, this.s.legendBold));
            if (x + w > W - 4 && filas[filas.length - 1].length) {
                if (filas.length === maxRows) break;
                filas.push([]); x = 4;
            }
            filas[filas.length - 1].push({ se, x, w });
            x += w + 12; placed++;
        }
        const last = filas[filas.length - 1];
        const more = (n: number) => this.t("UI_More", "+{0} more").replace("{0}", String(n));
        const plusW = (n: number) => this.tw(more(n), fl, fam, true) + 6;
        while (placed < list.length && last.length > 1 && last[last.length - 1].x + last[last.length - 1].w + 10 + plusW(list.length - placed) > W - 4) {
            last.pop(); placed--;
        }
        const end = last.length ? last[last.length - 1].x + last[last.length - 1].w + 10 : 4;
        return { filas, hidden: list.slice(placed), plusX: end, nameW };
    }

    private legendMore(lg: SVGGElement, hidden: Series[], x: number, y: number, fl: number, fam: string, color: string): void {
        const t = this.el("text", { x, y: y + fl * 0.35, "font-size": fl, "font-family": fam, "font-weight": 600, fill: color, class: "tcsc-legend-more" }, lg);
        t.textContent = this.t("UI_More", "+{0} more").replace("{0}", String(hidden.length));
        const list = hidden.map(h => h.name);
        this.el("title", {}, t).textContent = list.join(", ");
        t.addEventListener("mousemove", (e) => {
            const items = list.slice(0, 25).map(nm => ({ displayName: nm, value: "" }));
            if (list.length > 25) items.push({ displayName: this.t("UI_More", "+{0} more").replace("{0}", String(list.length - 25)), value: "" });
            this.host.tooltipService.show({ dataItems: items, identities: [], coordinates: [e.clientX, e.clientY], isTouchEvent: false });
        });
        t.addEventListener("mouseleave", () => this.host.tooltipService.hide({ immediately: false, isTouchEvent: false }));
    }

    private legendItem(lg: SVGGElement, se: Series, x: number, y: number, fl: number, fam: string, s: Settings, hc: HC, nameW: number): void {
        const it = this.el("g", { "data-series": se.key, cursor: "pointer" }, lg);
        const fill = this.fillOf(se, hc);
        this.el("rect", { x, y: y - fl / 2, width: fl, height: fl, rx: 2, fill, stroke: hc.on ? hc.fg : "none", "stroke-width": 1 }, it);
        const pat = this.patternOf(se, fill, s, hc);
        if (pat) this.el("rect", { x, y: y - fl / 2, width: fl, height: fl, rx: 2, fill: pat, "pointer-events": "none" }, it);
        const t = this.el("text", { x: x + fl + 5, y: y + fl * 0.35, "font-size": fl, "font-family": fam, "font-weight": s.legendBold ? 600 : 400, fill: hc.on ? hc.fg : s.legendColor }, it);
        t.textContent = this.fit(se.name, fl, nameW, fam, s.legendBold);
        if (t.textContent !== se.name) this.el("title", {}, it).textContent = se.name;
        it.addEventListener("click", (e) => {
            if (this.formatMode) return;
            e.stopPropagation();
            const keys: string[] = [];
            this.cells.forEach(c => { if (c.ser === se.key) keys.push(c.key); });
            this.selectKeys(keys, (e as MouseEvent).ctrlKey || (e as MouseEvent).metaKey);
        });
        it.addEventListener("mouseenter", () => { this.setHover(se.key); this.previewBase(se.others ? "" : se.key); });
        it.addEventListener("mouseleave", () => { this.setHover(null); this.previewBase(""); });
    }

    /**
     * Vista previa transitoria de la serie a la base (Pro): al pasar por la leyenda la serie baja al eje y las demás se
     * atenúan; al salir vuelve. No se guarda nada (nada de persistProperties) y repinta con draw(): sin eventos de render.
     */
    private previewBase(key: string): void {
        if (!this.proActive || !this.s.baselineHover || this.formatMode || this.mode === "clustered") return;
        if (this.previewBaseline === key) return;
        this.previewBaseline = key;
        try { this.readData(); this.draw(); } catch (e) { console.error("[StackedColumn]", e); }
        if (key) this.setHover(key);
    }

    /** Cuántas columnas caben (bandas de al menos MIN_BAND px); el resto se recorta con aviso. */
    private columnLimit(W: number, H: number, vertical: boolean): number {
        return Math.max(1, Math.floor((vertical ? W : H) * 0.9 / MIN_BAND));
    }

    private render(s: Settings, W: number, H: number, forceLegend = false): void {
        this.clearSvg();
        this.drawNotes = [];
        this.svg.setAttribute("width", String(W));
        this.svg.setAttribute("height", String(H));
        const model = this.model;
        const hc = this.hc();
        const F = this.fonts();
        const mode = this.mode;
        const vertical = this.vertical();
        const tiny = W < 200 || H < 140;
        this.patternDefs(hc);
        let top = 2, bottom = 2, right = 2, left = 0;

        // Paneles (Pro): en vista previa sin licencia, solo los primeros.
        let panels = model.panels;
        if (panels.length > 1 && this.isPreview() && panels.length > PREVIEW_PANELS) {
            panels = panels.slice(0, PREVIEW_PANELS);
            this.drawNotes.push(this.t("UI_PreviewPanels", "Pro preview: first {0} of {1} panels.").replace("{0}", String(PREVIEW_PANELS)).replace("{1}", String(model.panels.length)));
        }
        const limit = this.columnLimit(W, H, vertical);
        let all = panels.map(p => panelColumns(model, p));
        // 1.1 Ocultar valores cero: un segmento a cero no se dibuja ni se enfoca, y una columna que es cero en todos los
        // paneles sale del eje (en todos a la vez: los paneles comparten categorías). Antes del límite de columnas, para que
        // la nota «Showing n of m» cuente solo las que quedan y las ocultas no ocupen sitio.
        if (s.hideZeros) {
            const nz = (c: MCell) => c.pos !== 0 || c.neg !== 0 || c.value !== 0;
            all = all.map(pc => pc.map(c => ({ col: c.col, cells: c.cells.filter(nz) })));
            const keep = new Set<string>();
            for (const pc of all) for (const c of pc) if (c.cells.length) keep.add(c.col);
            all = all.map(pc => pc.filter(c => keep.has(c.col)));
        }
        const nCols = all.length ? all[0].length : 0;
        if (nCols > limit) {
            this.drawNotes.push(this.t("UI_ColumnsOf", "Showing {0} of {1} columns.").replace("{0}", String(limit)).replace("{1}", String(nCols)));
            all = all.map(pc => pc.slice(0, limit));
        }

        // Etiquetas de serie al final (SPEC §2): en Auto sustituyen a la leyenda cuando hay ≤ 8 series con nombre y sitio;
        // si no caben (o en small multiples y Clustered), leyenda. Nunca se pierde una serie: si alguna se retira, vuelve la leyenda.
        const pos = s.slPos;
        const named = this.series.filter(x => !x.others).length;
        const endWanted = !forceLegend && pos !== "legend" && this.series.length > 1 && panels.length === 1 && mode !== "clustered" && !tiny
            && W >= 300 && (pos !== "auto" || (named <= 8 && W >= 380 && H >= 220));

        // ── Presupuesto de alto: el gráfico conserva al menos el 55 %. Ceden, por orden: leyenda en dos filas → una fila
        // con «+n more» → sin leyenda; títulos de eje. Las etiquetas de segmento se retiran antes (por tamaño del panel) y
        // el total es lo último (SPEC §3).
        const minChart = H * 0.55;
        const legOn = s.legend && this.series.length > 1 && !tiny && (!endWanted || pos === "both");
        const fl = F.leg, rowH = fl + 7;
        const legRight = legOn && s.legendPos === "right" && W > 420;
        const legSeries = this.previewBaseline ? this.legendOrder : this.series;
        const legFull = legOn && !legRight ? this.legendRows(W, fl, F.fLeg, 2, 160, legSeries) : null;
        const legCompact = legOn && !legRight ? this.legendRows(W, fl, F.fLeg, 1, Math.max(40, Math.min(160, (W - 12) / 3 - fl - 18)), legSeries) : null;
        const legHeight = (L: { filas: unknown[] } | null) => L ? L.filas.length * rowH + 2 : 0;
        const titleOn = (s.valueAxisTitle && s.valueAxis) || (s.catAxisTitle && s.catAxis);
        const titleH = this.fz(TEXT_DEFAULTS.axisTitle) + 4;
        let leg = legFull, titles = !!titleOn && !tiny;
        const chrome = () => (vertical ? 24 + F.ca * 2.2 : 24) + legHeight(leg) + (titles ? titleH : 0);
        const steps: (() => void)[] = [() => { leg = legCompact; }, () => { titles = false; }, () => { leg = null; }];
        for (const step of steps) { if (H - chrome() >= minChart) break; step(); }

        // Leyenda (en el orden de la pila; con la vista previa de la serie base, el orden de antes, para que no se mueva)
        let legShown = false;
        if (legOn && (leg || legRight)) {
            legShown = true;
            const lg = this.el("g", { class: "tcsc-legend" }, this.svg);
            this.subSelectable(lg, "legend", this.t("Obj_legend", "Legend"), powerbi.visuals.SubSelectionStylesType.Text);
            const lcol = hc.on ? hc.fg : s.legendColor;
            if (legRight) {
                const colW = Math.min(170, Math.max(...legSeries.map(x => this.tw(x.name, fl, F.fLeg))) + fl + 14);
                const fit = Math.max(1, Math.floor((H - top - 4) / rowH));
                const shown = legSeries.length > fit ? legSeries.slice(0, Math.max(1, fit - 1)) : legSeries;
                let y = top + rowH / 2;
                for (const se of shown) { this.legendItem(lg, se, W - colW, y, fl, F.fLeg, s, hc, 160); y += rowH; }
                if (shown.length < legSeries.length) this.legendMore(lg, legSeries.slice(shown.length), W - colW, y, fl, F.fLeg, lcol);
                right += colW + 6;
            } else if (leg) {
                const alto = leg.filas.length * rowH;
                const y0 = s.legendPos === "bottom" ? H - alto - 1 + rowH / 2 : top + rowH / 2;
                const L = leg;
                L.filas.forEach((f, k) => f.forEach(it => this.legendItem(lg, it.se, it.x, y0 + k * rowH, fl, F.fLeg, s, hc, L.nameW)));
                if (L.hidden.length) this.legendMore(lg, L.hidden, L.plusX, y0 + (L.filas.length - 1) * rowH, fl, F.fLeg, lcol);
                if (s.legendPos === "bottom") bottom += alto + 3; else top += alto + 3;
            }
        }

        // Títulos de eje, una vez para todos los paneles. Se crean aquí (reservan su sitio) y, dibujados los paneles, se
        // pegan a las etiquetas de su eje (mejora vista en Desktop el 28-11: el de categorías quedaba lejos).
        let bottomEl: SVGTextElement | null = null, leftEl: SVGTextElement | null = null;
        const ft = this.fz(TEXT_DEFAULTS.axisTitle);
        const bottomLimit = H - bottom - 2;
        if (titles) {
            const tg = this.el("g", { class: "tcsc-axis-titles", "aria-hidden": "true" }, this.svg);
            const vTitle = s.valueAxisTitle && s.valueAxis ? (String(s.valueAxisTitleText || "").trim() || (mode === "percent" ? this.t("UI_ShareTitle", "% of column") : this.measureName)) : "";
            const cTitle = s.catAxisTitle && s.catAxis ? (String(s.catAxisTitleText || "").trim() || this.axisName) : "";
            const bottomT = vertical ? cTitle : vTitle, leftT = vertical ? vTitle : cTitle;
            // Cada título sigue la fuente, el color y la negrita de su eje (Tino, 28-11): sin control propio en el panel.
            const vStyle = { fam: F.fVa, color: hc.on ? hc.fg : s.valueAxisColor, bold: s.valueAxisBold }, cStyle = { fam: F.fCa, color: hc.on ? hc.fg : s.catAxisColor, bold: s.catAxisBold };
            const bS = vertical ? cStyle : vStyle, lS = vertical ? vStyle : cStyle;
            if (bottomT) {
                bottomEl = this.el("text", { x: (W - right) / 2, y: bottomLimit, "text-anchor": "middle", "font-size": ft, "font-family": bS.fam, "font-weight": bS.bold ? 600 : 400, fill: bS.color }, tg);
                bottomEl.textContent = this.fit(bottomT, ft, W - right - 12, bS.fam, bS.bold);
                this.subSelectable(bottomEl, vertical ? "categoryAxis" : "valueAxis", this.t(vertical ? "Obj_categoryAxis" : "Obj_valueAxis", vertical ? "Category axis" : "Value axis"), powerbi.visuals.SubSelectionStylesType.Text);
                bottom += ft + 5;
            }
            if (leftT) {
                const cy = top + (H - top - bottom) / 2, bx = ft + 2;
                leftEl = this.el("text", { x: bx, y: cy, "text-anchor": "middle", "font-size": ft, "font-family": lS.fam, "font-weight": lS.bold ? 600 : 400,
                    transform: `rotate(-90 ${bx} ${cy.toFixed(1)})`, fill: lS.color }, tg);
                leftEl.textContent = this.fit(leftT, ft, H - top - bottom - 8, lS.fam, lS.bold);
                this.subSelectable(leftEl, vertical ? "valueAxis" : "categoryAxis", this.t(vertical ? "Obj_valueAxis" : "Obj_categoryAxis", vertical ? "Value axis" : "Category axis"), powerbi.visuals.SubSelectionStylesType.Text);
                left = ft + 7;
            }
        }

        // Escala común a todos los paneles (incluye la línea de referencia constante).
        const lcolsAll: LCol[] = [];
        all.forEach(cs => cs.forEach(c => lcolsAll.push(this.toLCol(c.cells, c.col))));
        const ext = dataExtent(mode, lcolsAll);
        const cv = Number(s.refConstValue);
        if (s.refConstShow && mode !== "percent" && isFinite(cv)) { ext[0] = Math.min(ext[0], cv); ext[1] = Math.max(ext[1], cv); }

        // Rejilla de paneles
        const gap = panels.length > 1 ? clamp(s.smGap, 0, 60) : 0;
        const plotW = W - right - left, plotH = H - top - bottom;
        const autoCols = Math.max(1, Math.round(Math.sqrt(panels.length * (plotW / Math.max(1, plotH)))));
        const cols = panels.length === 1 ? 1 : Math.min(panels.length, s.smCols > 0 ? Math.round(s.smCols) : autoCols);
        const rows = Math.ceil(panels.length / cols);
        const cellW = (plotW - gap * (cols - 1)) / cols, cellH = (plotH - gap * (rows - 1)) / rows;
        const along = vertical ? cellH : cellW;
        const nice = mode === "percent" ? { lo: 0, hi: 1, ticks: [0, 0.25, 0.5, 0.75, 1] } : niceScale(ext[0], ext[1], clamp(Math.floor(along / 55), 2, 8));
        const dom: [number, number] = [nice.lo, nice.hi];
        const excluded = { n: 0, sum: 0 };
        let endDropped = false;
        panels.forEach((panel, pi) => {
            const x0 = left + (pi % cols) * (cellW + gap), y0 = top + Math.floor(pi / cols) * (cellH + gap);
            const g = this.el("g", { transform: `translate(${x0.toFixed(1)},${y0.toFixed(1)})` }, this.svg);
            let tH = 0;
            if (panel !== null) {
                if ((s.smBackground && !hc.on) || s.smBorder) {
                    this.el("rect", { x: 0.5, y: 0.5, width: Math.max(0, cellW - 1), height: Math.max(0, cellH - 1), rx: 2,
                        fill: s.smBackground && !hc.on ? s.smBackground : "none", stroke: s.smBorder ? (hc.on ? hc.fg : s.smBorderColor) : "none" }, g);
                }
                const center = s.smTitleAlign === "center";
                const t = this.el("text", { x: center ? cellW / 2 : 6, y: F.sm + 3, "text-anchor": center ? "middle" : "start", "font-size": F.sm, "font-family": F.fSm,
                    "font-weight": s.smTitleBold ? 600 : 400, fill: hc.on ? hc.fg : s.smTitleColor }, g);
                t.textContent = this.fit(panel, F.sm, cellW - 12, F.fSm);
                tH = F.sm + 7;
            }
            const pg = this.el("g", { transform: `translate(0,${tH})` }, g);
            // Con escala común, el eje de valores solo en la primera columna de paneles (barras: en la última fila), como el nativo.
            const vaHere = panels.length === 1 || (vertical ? pi % cols === 0 : (Math.floor(pi / cols) === rows - 1 || pi + cols >= panels.length));
            const r = this.drawPanel(pg, pi, all[pi], s, F, cellW, cellH - tH, dom, nice.ticks, hc,
                { small: tiny || cellW < 200 || cellH - tH < 140, vaHere, endLabels: endWanted, x0 });
            excluded.n += r.excluded; excluded.sum += r.excludedSum;
            if (r.endDropped) endDropped = true;
        });
        // Alguna serie sin etiqueta al final: vuelve la leyenda para que ninguna se pierda.
        if (endWanted && endDropped && !legShown && s.legend && !forceLegend) { this.render(s, W, H, true); return; }
        if (mode === "percent" && excluded.n)
            this.drawNotes.push(this.t("UI_Excluded", "Excluded: {0} negative values ({1})").replace("{0}", String(excluded.n)).replace("{1}", this.fmtShort(excluded.sum, this.valueFormat)));
        this.placeTitles(bottomEl, leftEl, vertical, ft, left, plotW, top, plotH, bottomLimit, W);
    }

    /** Pega cada título de eje a las etiquetas de su eje (medidas reales); si no se puede medir, se queda donde está. */
    private placeTitles(bottomEl: SVGTextElement | null, leftEl: SVGTextElement | null, vertical: boolean, ft: number,
        left: number, plotW: number, top: number, plotH: number, bottomLimit: number, W: number): void {
        if (!bottomEl && !leftEl) return;
        try {
            const sr = this.svg.getBoundingClientRect();
            const k = sr.width > 0 ? sr.width / W : 1;
            const boxes = (sel: string) => Array.from(this.svg.querySelectorAll(sel)).map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
            if (bottomEl) {
                bottomEl.setAttribute("x", (left + plotW / 2).toFixed(1));
                const b = boxes(vertical ? ".tcsc-catlabels text" : ".tcsc-axis text");
                if (b.length) {
                    const yMax = (Math.max(...b.map(r => r.bottom)) - sr.top) / k;
                    bottomEl.setAttribute("y", Math.min(bottomLimit, yMax + ft + 1).toFixed(1));
                }
            }
            if (leftEl) {
                const b = boxes(vertical ? ".tcsc-axis text" : ".tcsc-catlabels text");
                const cy = top + plotH / 2;
                let bx = ft + 2;
                if (b.length) bx = Math.max(ft + 1, (Math.min(...b.map(r => r.left)) - sr.left) / k - 4);
                leftEl.setAttribute("x", bx.toFixed(1));
                leftEl.setAttribute("y", cy.toFixed(1));
                leftEl.setAttribute("transform", `rotate(-90 ${bx.toFixed(1)} ${cy.toFixed(1)})`);
            }
        } catch { /* sin medidas: posición por defecto */ }
    }

    private toLCol(cells: MCell[], col: string): LCol {
        return { col, cells: cells.map(c => ({ key: c.key, value: c.value, pos: c.pos, neg: c.neg, hl: this.model.hasHl ? c.hl : null, slot: this.seriesByKey.get(c.ser)?.slot ?? 0 })) };
    }

    /** Texto del total de una columna (neto con marca «net» si tiene negativos). */
    private totalText(cg: ColGeom, cells: MCell[]): { main: string; pos?: string; neg?: string } {
        const fmt = this.commonFmt(cells);
        const hasNeg = cg.neg < 0;
        if (this.s.totalShows === "posneg" && hasNeg && this.mode !== "clustered")
            return { main: "", pos: cg.pos > 0 ? "+" + this.fmtShort(cg.pos, fmt) : "", neg: this.fmtShort(cg.neg, fmt) };
        const v = this.fmtShort(cg.net, fmt);
        return { main: hasNeg ? this.t("UI_NetTotal", "{0} net").replace("{0}", v) : v };
    }

    private commonFmt(cells: MCell[]): string | undefined {
        let f: string | undefined | null;
        for (const c of cells) {
            const x = this.cellFmt(c) ?? "";
            if (f === undefined) f = x; else if (f !== x) return this.valueFormat;
        }
        return f || this.valueFormat;
    }

    /**
     * Un panel: ejes, segmentos, conectores, líneas de referencia, etiquetas, etiquetas al final y totales. Se reserva
     * primero el área de dibujo. Al encoger se retiran, por orden: etiquetas de segmento → (leyenda, en render) →
     * conectores → etiquetas al final; el total es lo último (SPEC §3).
     */
    private drawPanel(g: SVGGElement, pi: number, pcols: { col: string; cells: MCell[] }[], s: Settings, F: Fonts, W: number, H: number,
        dom: [number, number], ticks: number[], hc: HC, opt: PanelOpt): { excluded: number; excludedSum: number; endDropped: boolean } {
        const res = { excluded: 0, excludedSum: 0, endDropped: false };
        if (!pcols.length || W < 20 || H < 20) return res;
        const model = this.model;
        const mode = this.mode, vertical = this.vertical();
        const small = opt.small;
        // Primer escalón al encoger: sin etiquetas de segmento.
        const lvl1 = small || W < 300 || H < 190;
        const lcols = pcols.map(c => this.toLCol(c.cells, c.col));
        const labelOf = (c: string) => model.colLabel.get(c) ?? c;
        const showVA = s.valueAxis && !small && opt.vaHere;
        const showCA = s.catAxis;
        const totalsOn = s.totals && (mode !== "clustered" || s.totalsClustered);
        const tickTxt = (v: number) => mode === "percent" ? this.pct(v) : this.fmtTick(v, dom, ticks.length > 1 ? ticks[1] - ticks[0] : 1);
        const tickLabels = ticks.map(tickTxt);
        const n = pcols.length;
        const cmpOn = this.proActive && model.hasCmp && s.cmpShow;
        const cmpPosOf = (cells: MCell[]) => cells.reduce((t, c) => t + (c.cmp !== null && c.cmp > 0 ? c.cmp : 0), 0);

        // Totales (texto) antes de los márgenes: miden lo que necesitan.
        const preGeom = layout(mode, vertical, lcols, { x: 0, y: 0, w: 100, h: 100 }, dom, 0.3, Math.max(1, this.series.length));
        const totals = preGeom.map((cg, i) => this.totalText(cg, pcols[i].cells));
        const totW = totalsOn ? Math.max(0, ...totals.map(t => Math.max(this.tw(t.main || "", F.tot, F.fTot, s.totalsBold), this.tw(t.pos || "", F.tot, F.fTot, s.totalsBold), this.tw(t.neg || "", F.tot, F.fTot, s.totalsBold)))) : 0;
        const anyNegEnd = mode === "stacked" && totalsOn && preGeom.some(cg => (cg.net < 0 && s.totalShows !== "posneg") || (s.totalShows === "posneg" && cg.neg < 0));
        const sigma = mode === "clustered" && s.totals && s.totalsClustered && this.series.length > 1;
        const markOn = mode === "stacked" && s.markers && n > 0;
        const markR = clamp(s.markerSize, 2, 16) / 2;
        const trendOn = mode === "stacked" && s.trendShow && n >= 2;

        // Etiquetas de serie al final: última columna (en barras, encima de la primera barra). Texto = nombre + % de la
        // columna (+ cambio de mezcla, Pro). Se miden antes para reservar su margen.
        type EndItem = { se: Series; cell: MCell; text: string; w: number; want: number; at: number };
        let endItems: EndItem[] = [];
        const endIdx = vertical ? n - 1 : 0;
        // Tope del margen de las etiquetas al final: un 42 % del ancho en columnas; en barras, el ancho del panel.
        const endCap = vertical ? W * 0.42 : W - 8;
        if (opt.endLabels) {
            const cg0 = preGeom[endIdx], cells0 = pcols[endIdx].cells, cmp0 = cmpPosOf(cells0);
            for (const se of this.series) {
                const cell = cells0.find(c => c.ser === se.key);
                if (!cell || (!cell.pos && !cell.neg) || (mode === "percent" && !cell.pos)) { res.endDropped = true; continue; }
                const share = (cg0.neg === 0 || mode === "percent") && cg0.pos > 0 && cell.pos > 0 ? cell.pos / cg0.pos : null;
                const base = se.name + (s.slPercent && share !== null ? " " + this.pct(share) : "");
                // Regla de cabida (como las de segmento; nunca «…» ni corte por el borde): texto completo → cambio en su
                // forma corta («−0,1 pp» en vez del texto neutro largo) → se retira la etiqueta (y vuelve la leyenda).
                const ch = cmpOn ? this.changeInfo(cell, cg0.pos, cmp0) : null;
                const cands = [ch?.end ? base + " · " + ch.end : base, ch?.label ? base + " · " + ch.label : base].filter((x, k, a) => a.indexOf(x) === k);
                const wOf = (t: string) => this.tw(t, F.sl, F.fSl, s.legendBold) + F.sl + 6;
                const text = cands.find(t => wOf(t) + 10 <= endCap);
                if (!text) { res.endDropped = true; continue; }
                endItems.push({ se, cell, text, w: wOf(text), want: 0, at: 0 });
            }
        }

        // Márgenes
        let mL = 2, mR = 4, mT = 3, mB = 2;
        const catLabels = pcols.map(c => labelOf(c.col));
        const maxCat = showCA ? Math.max(0, ...catLabels.map(l => this.tw(l, F.ca, F.fCa, s.catAxisBold))) : 0;
        let rotate = false, kStep = 1;
        const endW = endItems.length ? Math.min(endCap, Math.max(...endItems.map(e => e.w)) + 10) : 0;
        // Ancho del eje de valores aunque este panel no lo dibuje: todos los paneles toman la misma decisión de giro y el
        // mismo margen inferior, para que la escala común quede alineada (small multiples).
        const axisW = s.valueAxis && !small ? Math.min(W * 0.25, Math.max(...tickLabels.map(l => this.tw(l, F.va, F.fVa, s.valueAxisBold))) + 6) : 0;
        if (vertical) {
            if (showVA) mL += axisW;
            mR += endW;
            const step = (W - 2 - axisW - mR) / n;
            if (showCA) {
                if (maxCat <= step - 3) mB += F.ca + 6;
                else {
                    rotate = true;
                    kStep = Math.max(1, Math.ceil(F.ca * 1.35 / Math.max(1, step)));
                    mB += Math.min(H * 0.28, maxCat * 0.71 + F.ca) + 4;
                }
            }
            if (sigma) mB += F.tot + 9;
            mT = totalsOn && mode !== "clustered" ? F.tot + 6 + (markOn ? markR + 1 : 0) : (showVA ? F.va * 0.6 + 2 : 3) + (markOn ? markR : 0);
            if (sigma) mT = Math.max(mT, 3);
        } else {
            if (showCA) mL += Math.min(W * 0.3, maxCat + 8);
            if (axisW) mB += F.va + 6;
            if (totalsOn && mode !== "clustered") mR += Math.min(W * 0.25, totW + 6 + (markOn ? markR + 1 : 0));
            else if (markOn) mR += markR + 2;
            if (sigma) mR += Math.min(W * 0.2, totW + this.tw("Σ ", F.tot, F.fTot) + 12);
            mT = (showVA ? 3 : 2) + (endItems.length ? F.sl + 8 : 0);
            const step = (H - mT - mB) / n;
            kStep = Math.max(1, Math.ceil(F.ca * 1.15 / Math.max(1, step)));
        }
        const plot: Rect = { x: mL, y: mT, w: Math.max(10, W - mL - mR), h: Math.max(10, H - mT - mB) };
        // Sitio para el total bajo los negativos (o a su izquierda en barras), dentro del área del gráfico.
        const vr: Rect = { ...plot };
        if (anyNegEnd) {
            if (vertical) vr.h = Math.max(10, vr.h - (F.tot + 5 + (markOn ? markR + 1 : 0)));
            else { const d = Math.min(plot.w * 0.25, totW + 6 + (markOn ? markR + 1 : 0)); vr.x += d; vr.w = Math.max(10, vr.w - d); }
        }
        const gapFrac = mode === "clustered" ? Math.max(0.15, clamp(s.gap, 0, 90) / 100) : clamp(s.gap, 0, 90) / 100;
        const geom = layout(mode, vertical, lcols, vr, dom, gapFrac, Math.max(1, this.series.length));

        // Rejilla, eje de valores y línea del cero
        const ax = this.el("g", { class: "tcsc-axis", "aria-hidden": "true" }, g);
        this.subSelectable(ax, "valueAxis", this.t("Obj_valueAxis", "Value axis"), powerbi.visuals.SubSelectionStylesType.Text);
        const gridCol = hc.on ? hc.fg : (this.look()?.grid ?? "#E6E4E0");
        ticks.forEach((tv, k) => {
            const p = valueToPx(tv, dom, vr, vertical);
            if (s.gridlines && tv !== 0) {
                this.el("line", vertical ? { x1: plot.x, x2: plot.x + plot.w, y1: p, y2: p } : { x1: p, x2: p, y1: plot.y, y2: plot.y + plot.h },
                    ax).setAttribute("style", `stroke:${gridCol};stroke-width:1;${hc.on ? "stroke-dasharray:2 3" : ""}`);
            }
            if (showVA) {
                const t = this.el("text", vertical
                    ? { x: plot.x - 4, y: p + F.va * 0.35, "text-anchor": "end", "font-size": F.va, "font-family": F.fVa, "font-weight": s.valueAxisBold ? 600 : 400, fill: hc.on ? hc.fg : s.valueAxisColor }
                    : { x: p, y: plot.y + plot.h + F.va + 2, "text-anchor": k === 0 && p - vr.x < 20 ? "start" : "middle", "font-size": F.va, "font-family": F.fVa, "font-weight": s.valueAxisBold ? 600 : 400, fill: hc.on ? hc.fg : s.valueAxisColor }, ax);
                t.textContent = tickLabels[k];
            }
        });

        // Capas: segmentos, bandas y conectores, líneas de referencia, etiquetas, totales, categorías y etiquetas al final.
        const cellsG = this.el("g", { class: "tcsc-cells" }, g);
        this.subSelectable(cellsG, "series", this.t("Obj_series", "Series"), powerbi.visuals.SubSelectionStylesType.Shape);
        const connG = this.el("g", { class: "tcsc-conn", "pointer-events": "none" }, g);
        this.subSelectable(connG, "connectors", this.t("Obj_connectors", "Series lines"), powerbi.visuals.SubSelectionStylesType.Shape);
        const refG = this.el("g", { class: "tcsc-refs", "pointer-events": "none" }, g);
        this.subSelectable(refG, "referenceLines", this.t("Obj_referenceLines", "Reference lines"), powerbi.visuals.SubSelectionStylesType.Shape);
        const labelsG = this.el("g", { class: "tcsc-labels", "pointer-events": "none" }, g);
        this.subSelectable(labelsG, "labels", this.t("Obj_labels", "Data labels"), powerbi.visuals.SubSelectionStylesType.Text);
        const totG = this.el("g", { class: "tcsc-totals" }, g);
        this.subSelectable(totG, "totals", this.t("Obj_totals", "Totals"), powerbi.visuals.SubSelectionStylesType.Text);
        const catG = this.el("g", { class: "tcsc-catlabels" }, g);
        this.subSelectable(catG, "categoryAxis", this.t("Obj_categoryAxis", "Category axis"), powerbi.visuals.SubSelectionStylesType.Text);
        const content = s.labelContent === "auto" ? (mode === "percent" ? "percent" : "value") : s.labelContent;
        const labelsOn = s.labels && !lvl1;
        const hideBelow = clamp(s.labelHideBelow, 0, 100) / 100;
        const bw = clamp(s.borderWidth, 0, 6);
        const hlOn = model.hasHl;
        const baseKey = this.baselineKey;

        geom.forEach((cg, ci) => {
            res.excluded += cg.excluded; res.excludedSum += cg.excludedSum;
            const colCells = pcols[ci].cells;
            const colCmp = cmpOn ? cmpPosOf(colCells) : 0;
            if (!cg.segs.length) {
                // Columna en blanco: hueco con «—».
                const t = this.el("text", vertical ? { x: cg.b0 + cg.bw / 2, y: cg.zero - 3, "text-anchor": "middle" } : { x: cg.zero + 3, y: cg.b0 + cg.bw / 2 + F.lab * 0.35 },
                    labelsG);
                t.setAttribute("font-size", String(F.lab)); t.setAttribute("font-family", F.fLab); t.setAttribute("fill", hc.on ? hc.fg : this.inkDim());
                t.textContent = "—";
            }
            cg.segs.forEach((sg, si) => {
                const cell = this.cells.get(sg.key);
                const se = cell ? this.seriesByKey.get(cell.ser) : undefined;
                if (!cell || !se) return;
                const cgEl = this.el("g", { "data-pt": cell.key, "data-pi": pi, "data-ci": ci, "data-si": si, "data-ser": se.key, role: "option", tabindex: "-1", class: "tcsc-pt" }, cellsG);
                const fill = this.fillOf(se, hc, cell);
                const r = { x: sg.x.toFixed(2), y: sg.y.toFixed(2), width: Math.max(0, sg.w).toFixed(2), height: Math.max(0, sg.h).toFixed(2) };
                // Serie a la base (Pro): las demás se atenúan.
                const dimB = !!baseKey && se.key !== baseKey && !hc.on;
                const baseOp = (hlOn ? 0.35 : 1) * (dimB ? 0.4 : 1);
                this.el("rect", { ...r, fill, class: "tcsc-hit", "fill-opacity": hc.on ? 1 : baseOp,
                    stroke: hc.on ? hc.fg : (bw > 0 && mode !== "clustered" ? s.borderColor : "none"), "stroke-width": hc.on ? 1 : bw }, cgEl);
                const pat = this.patternOf(se, fill, s, hc);
                if (pat) this.el("rect", { ...r, fill: pat, "pointer-events": "none" }, cgEl);
                if (hlOn) {
                    const hr = highlightRect(sg, vertical);
                    if (hr && hr.w > 0 && hr.h > 0) this.el("rect", { x: hr.x.toFixed(2), y: hr.y.toFixed(2), width: hr.w.toFixed(2), height: hr.h.toFixed(2),
                        fill, "fill-opacity": dimB ? 0.4 : 1, "pointer-events": "none", stroke: hc.on ? hc.fg : "none" }, cgEl);
                }
                const total = this.totalText(cg, colCells).main || this.fmtShort(cg.net, this.valueFormat);
                const ch = cmpOn ? this.changeInfo(cell, cg.pos, colCmp) : null;
                const aria = `${labelOf(cg.col)}, ${se.name}, ${this.fmtFull(cell.value, this.cellFmt(cell))}` +
                    (sg.share !== null ? `, ${this.t("UI_PctOfColumn", "{0} of column").replace("{0}", this.pct(sg.share, 1))}` : "") +
                    `, ${this.t("UI_Total", "total")} ${total}` + (ch?.full ? ", " + ch.full : "");
                cgEl.setAttribute("aria-label", aria);
                this.wire(cgEl, cell, aria);

                // Etiqueta del segmento: regla de cabida, nunca «…» ni fuera de la pila.
                if (!labelsOn || !sg.value || sg.weight < hideBelow) return;
                const vtxt = this.fmtShort(sg.value, this.cellFmt(cell));
                const ptxt = sg.share !== null ? this.pct(sg.share, s.labelPctDecimals) : "";
                let cands: string[];
                if (content === "percent") cands = ptxt ? [ptxt] : [vtxt];
                else if (content === "both") cands = ptxt ? [vtxt + " · " + ptxt, vtxt.length <= ptxt.length ? vtxt : ptxt] : [vtxt];
                else cands = [vtxt];
                const fl2 = F.lab;
                const under = hc.on ? hc.bg : (hlOn || dimB ? lerpColor(this.pageBg(), fill, baseOp) : fill);
                const ink = hc.on ? hc.fg : readableInk(s.labelColor, under);
                if (mode === "clustered") {
                    // Barra suelta: la etiqueta va en el extremo, por fuera si hay sitio dentro del panel.
                    const txt = cands.find(c => this.tw(c, fl2, F.fLab, s.labelBold) + 2 <= (vertical ? sg.w + 2 : W)) || "";
                    if (!txt) return;
                    const twd = this.tw(txt, fl2, F.fLab, s.labelBold);
                    let x: number, y: number, anchor = "middle";
                    if (vertical) {
                        x = sg.x + sg.w / 2;
                        y = sg.neg ? sg.y + sg.h + fl2 + 1 : sg.y - 3;
                        if (y - fl2 < plot.y - 2 || y > plot.y + plot.h + fl2) return;
                    } else {
                        y = sg.y + sg.h / 2 + fl2 * 0.35;
                        if (sg.h < fl2 * 0.9) return;
                        if (sg.neg) { x = sg.x - 3; anchor = "end"; if (x - twd < plot.x) return; }
                        else { x = sg.x + sg.w + 3; anchor = "start"; if (x + twd > plot.x + plot.w + mR) return; }
                    }
                    const t = this.el("text", { x, y, "text-anchor": anchor, "font-size": fl2, "font-family": F.fLab, "font-weight": s.labelBold ? 600 : 400,
                        fill: hc.on ? hc.fg : readableInk(s.labelColor, this.pageBg()) }, labelsG);
                    t.textContent = txt;
                    return;
                }
                const txt = cands.find(c => this.tw(c, fl2, F.fLab, s.labelBold) + 4 <= sg.w && fl2 + 2 <= sg.h) || "";
                if (!txt) return;
                // Cambio de mezcla (Pro) en una segunda línea, solo si cabe; tinta neutra, sin flechas.
                const chTxt = ch?.label && !sg.neg ? ch.label : "";
                const fl3 = Math.max(this.fz(TEXT_DEFAULTS.note), fl2 - 2);
                const two = !!chTxt && sg.h >= fl2 + fl3 + 6 && this.tw(chTxt, fl3, F.fLab) + 4 <= sg.w;
                const cy = sg.y + sg.h / 2 + (two ? -fl3 / 2 : 0);
                const t = this.el("text", { x: sg.x + sg.w / 2, y: cy + fl2 * 0.35, "text-anchor": "middle", "font-size": fl2, "font-family": F.fLab,
                    "font-weight": s.labelBold ? 600 : 400, fill: ink }, labelsG);
                const halo = (e: SVGTextElement) => { if (pat) { e.setAttribute("stroke", under); e.setAttribute("stroke-width", "3"); e.setAttribute("paint-order", "stroke"); e.setAttribute("stroke-linejoin", "round"); } };
                halo(t);
                t.textContent = txt;
                if (two) {
                    const t2 = this.el("text", { x: sg.x + sg.w / 2, y: cy + fl2 * 0.35 + fl3 + 2, "text-anchor": "middle", "font-size": fl3, "font-family": F.fLab,
                        "font-weight": s.labelBold ? 600 : 400, fill: ink, class: "tcsc-change" }, labelsG);
                    halo(t2);
                    t2.textContent = chTxt;
                }
            });

            // Marca del neto: columna con positivos y negativos (Stacked).
            if (mode === "stacked" && cg.neg < 0 && cg.pos > 0) {
                // Dos muescas por fuera de la barra, a la altura del neto: no tapan las etiquetas de los segmentos.
                const k = Math.max(3, Math.min(7, (cg.step - cg.bw) / 2 - 1));
                const st = `stroke:${hc.on ? hc.fg : this.inkMain()};stroke-width:2;pointer-events:none`;
                for (const [a, b] of [[cg.b0 - k, cg.b0], [cg.b0 + cg.bw, cg.b0 + cg.bw + k]]) {
                    this.el("line", vertical ? { x1: a, x2: b, y1: cg.netAt, y2: cg.netAt } : { x1: cg.netAt, x2: cg.netAt, y1: a, y2: b }, totG).setAttribute("style", st);
                }
            }
        });

        // Conectores entre pilas (series lines, Free): del borde de cada segmento al del mismo segmento en la columna
        // siguiente. Orden global de la pila (el único que hay). Se apagan entre columnas con menos de 4 px de hueco.
        // Se retiran después de las etiquetas (que se van por debajo de 300×190) y antes que el total.
        if (this.connectorsOn(n) && !small && W >= 240 && H >= 150) this.drawConnectors(connG, geom, vertical, hc, s);

        // Líneas de referencia: constante en todos los modos (en 100 %, en porcentaje); media de los totales solo en Stacked.
        this.drawReferences(refG, geom, vertical, vr, plot, dom, F, hc, s);
        // 1.1 Tendencia y marcadores del total (Stacked): sobre el neto de cada columna.
        if (trendOn) this.drawTrend(refG, geom, vertical, vr, plot, dom, hc, s);
        if (markOn) this.drawMarkers(totG, geom, vertical, hc, s, markR);

        // Línea del cero (encima de los segmentos)
        if (dom[0] < 0 || mode !== "percent") {
            const z = valueToPx(0, dom, vr, vertical);
            this.el("line", vertical ? { x1: plot.x, x2: plot.x + plot.w, y1: z, y2: z } : { x1: z, x2: z, y1: plot.y, y2: plot.y + plot.h }, ax)
                .setAttribute("style", `stroke:${hc.on ? hc.fg : (this.look()?.axis ?? "#A19F9D")};stroke-width:1`);
            g.insertBefore(ax.lastChild as Element, connG);
        }

        // Totales: siempre (SPEC §2). Si no caben todos, primero, último y máximo; por debajo de 200×140, solo esos.
        if (totalsOn && mode !== "clustered") {
            const pick = (idx: number[]) => new Set(idx);
            const fitsAll = geom.every((cg, i) => {
                const w = Math.max(this.tw(totals[i].main || "", F.tot, F.fTot, s.totalsBold), this.tw(totals[i].pos || "", F.tot, F.fTot, s.totalsBold), this.tw(totals[i].neg || "", F.tot, F.fTot, s.totalsBold));
                return vertical ? w <= cg.step - 2 : F.tot <= cg.step + 1;
            });
            let show: Set<number>;
            if (fitsAll && !small) show = pick(geom.map((_, i) => i));
            else {
                let mx = 0;
                geom.forEach((cg, i) => { if (Math.abs(cg.net) > Math.abs(geom[mx].net)) mx = i; });
                show = pick([0, geom.length - 1, mx]);
            }
            const tcol = hc.on ? hc.fg : (s.totalsColor || this.inkMain());
            const dim = mode === "percent";
            const mOff = markOn ? markR + 1 : 0;
            const placed: { a: number; b: number; i: number }[] = [];
            geom.forEach((cg, i) => {
                if (!show.has(i)) return;
                const T = totals[i];
                const put = (txt: string, at: number, after: boolean) => {
                    if (!txt) return;
                    const w = this.tw(txt, F.tot, F.fTot, s.totalsBold);
                    let x: number, y: number, anchor: string;
                    if (vertical) { x = cg.b0 + cg.bw / 2; y = after ? at + F.tot + 2 + mOff : at - 4 - mOff; anchor = "middle"; }
                    else { y = cg.b0 + cg.bw / 2 + F.tot * 0.35; x = after ? at - 4 - mOff : at + 4 + mOff; anchor = after ? "end" : "start"; }
                    // Sin pisar otro total (subconjunto en paneles estrechos)
                    const a = vertical ? x - w / 2 : y - F.tot, b = vertical ? x + w / 2 : y;
                    if (placed.some(p => p.i !== i && a < p.b + 2 && b > p.a - 2)) return;
                    placed.push({ a, b, i });
                    const t = this.el("text", { x, y, "text-anchor": anchor, "font-size": F.tot, "font-family": F.fTot, "font-weight": s.totalsBold ? 600 : 400,
                        fill: tcol, "data-col": cg.col, cursor: "pointer", class: "tcsc-total" }, totG);
                    if (dim && !hc.on) t.setAttribute("fill-opacity", "0.7");
                    t.textContent = txt;
                    t.addEventListener("click", (e) => {
                        if (this.formatMode) return;
                        e.stopPropagation();
                        this.selectKeys(pcols[i].cells.map(c => c.key), (e as MouseEvent).ctrlKey || (e as MouseEvent).metaKey);
                    });
                };
                if (mode === "percent") put(T.main, cg.posEnd, false);
                else if (T.pos !== undefined || T.neg !== undefined) { put(T.pos || "", cg.posEnd, false); put(T.neg || "", cg.negEnd, true); }
                else if (cg.net < 0) put(T.main, cg.negEnd, true);
                else put(T.main, cg.posEnd, false);
            });
        }

        // Clustered: total del grupo opcional, corchete fino bajo el eje («Σ 4,2 M»).
        if (sigma) {
            const tcol = hc.on ? hc.fg : (s.totalsColor || this.inkMain());
            geom.forEach((cg, i) => {
                const txt = "Σ " + (totals[i].main || "");
                const w = this.tw(txt, F.tot, F.fTot, s.totalsBold);
                if (vertical) {
                    if (w > cg.step - 2 && geom.length > 1) return;
                    const yb = H - F.tot - 6;
                    this.el("path", { d: `M${cg.b0},${yb - 4}V${yb}H${cg.b0 + cg.bw}V${yb - 4}`, fill: "none", stroke: tcol, "stroke-width": 1, "stroke-opacity": 0.6 }, totG);
                    const t = this.el("text", { x: cg.b0 + cg.bw / 2, y: yb + F.tot + 1, "text-anchor": "middle", "font-size": F.tot, "font-family": F.fTot, "font-weight": s.totalsBold ? 600 : 400, fill: tcol }, totG);
                    t.textContent = txt;
                } else {
                    if (F.tot > cg.step + 1) return;
                    const xb = plot.x + plot.w + 6;
                    this.el("path", { d: `M${xb - 4},${cg.b0}H${xb}V${cg.b0 + cg.bw}H${xb - 4}`, fill: "none", stroke: tcol, "stroke-width": 1, "stroke-opacity": 0.6 }, totG);
                    const t = this.el("text", { x: xb + 4, y: cg.b0 + cg.bw / 2 + F.tot * 0.35, "font-size": F.tot, "font-family": F.fTot, "font-weight": s.totalsBold ? 600 : 400, fill: tcol }, totG);
                    t.textContent = txt;
                }
            });
        }

        // Etiquetas de categoría (clic = la columna entera de este panel)
        if (showCA) {
            const ccol = hc.on ? hc.fg : s.catAxisColor;
            geom.forEach((cg, i) => {
                if (i % kStep !== 0) return;
                const full = catLabels[i];
                let t: SVGTextElement;
                if (vertical) {
                    const yb = plot.y + plot.h + 3;
                    if (!rotate) {
                        t = this.el("text", { x: cg.b0 + cg.bw / 2, y: yb + F.ca * 0.9, "text-anchor": "middle", "font-size": F.ca, "font-family": F.fCa, "font-weight": s.catAxisBold ? 600 : 400, fill: ccol }, catG);
                        t.textContent = full;
                    } else {
                        const cx = cg.b0 + cg.bw / 2;
                        const maxL = Math.min((mB - 6 - (sigma ? F.tot + 9 : 0)) / 0.71, Math.max(0, opt.x0 + cx - F.ca * 0.6) / 0.71);
                        t = this.el("text", { x: cx, y: yb + F.ca * 0.6, "text-anchor": "end", "font-size": F.ca, "font-family": F.fCa, "font-weight": s.catAxisBold ? 600 : 400, fill: ccol,
                            transform: `rotate(-45 ${cx.toFixed(1)} ${(yb + F.ca * 0.6).toFixed(1)})` }, catG);
                        t.textContent = this.fit(full, F.ca, Math.max(10, maxL), F.fCa, s.catAxisBold);
                    }
                } else {
                    t = this.el("text", { x: plot.x - 6, y: cg.b0 + cg.bw / 2 + F.ca * 0.35, "text-anchor": "end", "font-size": F.ca, "font-family": F.fCa, "font-weight": s.catAxisBold ? 600 : 400, fill: ccol }, catG);
                    t.textContent = this.fit(full, F.ca, Math.max(10, mL - 10), F.fCa, s.catAxisBold);
                }
                t.setAttribute("data-col", cg.col);
                t.setAttribute("cursor", "pointer");
                if (t.textContent !== full) this.el("title", {}, t).textContent = full;
                t.addEventListener("click", (e) => {
                    if (this.formatMode) return;
                    e.stopPropagation();
                    this.selectKeys(pcols[i].cells.map(c => c.key), (e as MouseEvent).ctrlKey || (e as MouseEvent).metaKey);
                });
            });
        }

        // Etiquetas de serie al final, con anticolisión (receta de Line Chart: empujar hacia abajo y luego hacia arriba);
        // si aun así no caben, se retiran las de las series más pequeñas (y render vuelve a poner la leyenda).
        if (endItems.length) {
            const cgE = geom[endIdx];
            const segOf = (key: string) => cgE.segs.find(x => x.key === key && !x.neg) || cgE.segs.find(x => x.key === key);
            endItems.forEach(e => {
                const sg = segOf(e.cell.key);
                e.want = sg ? (vertical ? sg.y + sg.h / 2 : sg.x + sg.w / 2) : NaN;
                e.at = sg ? (vertical ? cgE.b0 + cgE.bw : sg.y) : 0;
            });
            endItems = endItems.filter(e => { if (!isFinite(e.want)) { res.endDropped = true; return false; } return true; });
            const placedE = this.placeEndLabels(endItems, vertical, plot, mR, F);
            if (placedE.length < endItems.length) res.endDropped = true;
            const eg = this.el("g", { class: "tcsc-endlabels" }, g);
            this.subSelectable(eg, "legend", this.t("Obj_legend", "Legend"), powerbi.visuals.SubSelectionStylesType.Text);
            const ecol = hc.on ? hc.fg : (s.legendColor || this.inkMain());
            for (const e of placedE) {
                const it = this.el("g", { "data-series": e.se.key, cursor: "pointer", class: "tcsc-endlabel" }, eg);
                const sw = F.sl * 0.8;
                const fill = this.fillOf(e.se, hc);
                let tx: number, ty: number;
                if (vertical) {
                    const x0 = plot.x + plot.w + 6;
                    tx = x0 + sw + 4; ty = e.pos;
                    if (Math.abs(e.pos - e.want) > 1.5) this.el("polyline", { points: `${e.at},${e.want} ${x0 - 2},${e.want} ${x0 + 1},${e.pos}`, fill: "none",
                        stroke: hc.on ? hc.fg : fill, "stroke-width": 0.8, "stroke-opacity": 0.7 }, it);
                    this.el("rect", { x: x0, y: ty - sw / 2, width: sw, height: sw, rx: 1.5, fill, stroke: hc.on ? hc.fg : "none" }, it);
                } else {
                    const y0 = plot.y - 4;
                    tx = e.pos + sw + 4; ty = y0 - F.sl * 0.35;
                    if (Math.abs(e.pos + e.w / 2 - e.want) > 1.5) this.el("polyline", { points: `${e.want},${e.at} ${e.want},${y0 + 1} ${e.pos + e.w / 2},${y0 + 1}`, fill: "none",
                        stroke: hc.on ? hc.fg : fill, "stroke-width": 0.8, "stroke-opacity": 0.7 }, it);
                    this.el("rect", { x: e.pos, y: ty - sw / 2, width: sw, height: sw, rx: 1.5, fill, stroke: hc.on ? hc.fg : "none" }, it);
                }
                const pat = this.patternOf(e.se, fill, s, hc);
                if (pat) this.el("rect", { x: vertical ? plot.x + plot.w + 6 : e.pos, y: ty - sw / 2, width: sw, height: sw, rx: 1.5, fill: pat, "pointer-events": "none" }, it);
                const t = this.el("text", { x: tx, y: ty + F.sl * 0.35, "font-size": F.sl, "font-family": F.fSl, "font-weight": s.legendBold ? 600 : 400, fill: ecol }, it);
                t.textContent = e.text;
                it.addEventListener("click", (ev) => {
                    if (this.formatMode) return;
                    ev.stopPropagation();
                    const keys: string[] = [];
                    this.cells.forEach(c => { if (c.ser === e.se.key) keys.push(c.key); });
                    this.selectKeys(keys, (ev as MouseEvent).ctrlKey || (ev as MouseEvent).metaKey);
                });
                it.addEventListener("mouseenter", () => this.setHover(e.se.key));
                it.addEventListener("mouseleave", () => this.setHover(null));
            }
        }
        return res;
    }

    /** Anticolisión de las etiquetas al final. Devuelve las que caben, con su posición (y en columnas; x izquierda en barras). */
    private placeEndLabels<T extends { se: Series; w: number; want: number }>(items: T[], vertical: boolean, plot: Rect, mR: number, F: Fonts): (T & { pos: number })[] {
        let list = items.slice();
        if (vertical) {
            const gap = F.sl * 1.3;
            const lo = plot.y + F.sl / 2, hi = plot.y + plot.h - F.sl / 2;
            while (list.length > 1 && (list.length - 1) * gap > hi - lo) {
                const smallest = list.reduce((a, b) => (b.se.abs < a.se.abs ? b : a));
                list = list.filter(x => x !== smallest);
            }
            list.sort((a, b) => a.want - b.want);
            const out = list.map(x => ({ ...x, pos: 0 }));
            let prev = -Infinity;
            for (const it of out) { it.pos = Math.max(it.want, prev + gap, lo); prev = it.pos; }
            let next = Infinity;
            for (let i = out.length - 1; i >= 0; i--) { out[i].pos = Math.min(out[i].pos, next - gap, hi); next = out[i].pos; }
            // Si aún se pisan (no debería), se retira la que choca.
            return out.filter((it, i) => i === 0 || it.pos - out[i - 1].pos >= gap - 0.5);
        }
        const lo = plot.x, hi = plot.x + plot.w + mR - 4, sep = 8;
        // Una etiqueta más ancha que todo el hueco no se dibuja (se retira y vuelve la leyenda): nunca se corta.
        list = list.filter(x => x.w <= hi - lo);
        while (list.length > 1 && list.reduce((t, x) => t + x.w + sep, -sep) > hi - lo) {
            const smallest = list.reduce((a, b) => (b.se.abs < a.se.abs ? b : a));
            list = list.filter(x => x !== smallest);
        }
        list.sort((a, b) => a.want - b.want);
        const out = list.map(x => ({ ...x, pos: 0 }));
        let prevEnd = -Infinity;
        for (const it of out) { it.pos = Math.max(it.want - it.w / 2, prevEnd + sep, lo); prevEnd = it.pos + it.w; }
        let nextStart = Infinity;
        for (let i = out.length - 1; i >= 0; i--) { out[i].pos = Math.min(out[i].pos, nextStart - sep - out[i].w, hi - out[i].w); nextStart = out[i].pos; }
        return out.filter((it, i) => it.pos >= lo - 0.5 && (i === 0 || it.pos >= out[i - 1].pos + out[i - 1].w + sep - 0.5));
    }

    /** ¿Conectores en este dibujo? Reglas del debate: Auto = 100 % con eje de fechas u ordenado y ≤ 24 columnas; nunca en Clustered. */
    private connectorsOn(nCols: number): boolean {
        const s = this.s, mode = this.mode;
        if (mode === "clustered" || s.connShow === "off") return false;
        if (s.connShow === "on") return true;
        return mode === "percent" && (this.timeAxis || s.categoryOrder === "total") && nCols <= 24;
    }

    private drawConnectors(cg: SVGGElement, geom: ColGeom[], vertical: boolean, hc: HC, s: Settings): void {
        const base = hc.on ? hc.fg : (s.connColor || this.inkMain());
        const op = hc.on || s.connColor ? 1 : 0.4;
        const edge = (sg: Seg) => vertical
            ? { far: sg.neg ? sg.y + sg.h : sg.y, near: sg.neg ? sg.y : sg.y + sg.h }
            : { far: sg.neg ? sg.x : sg.x + sg.w, near: sg.neg ? sg.x + sg.w : sg.x };
        for (let i = 0; i + 1 < geom.length; i++) {
            const a = geom[i], b = geom[i + 1];
            const x1 = a.b0 + a.bw, x2 = b.b0;
            if (x2 - x1 < 4) continue;
            const mapA = new Map<string, Seg>(), mapB = new Map<string, Seg>();
            const k = (sg: Seg) => (this.cells.get(sg.key)?.ser ?? "") + (sg.neg ? "|-" : "|+");
            a.segs.forEach(sg => mapA.set(k(sg), sg));
            b.segs.forEach(sg => mapB.set(k(sg), sg));
            mapA.forEach((sa, key) => {
                const sb = mapB.get(key);
                if (!sb) return;
                const ser = key.slice(0, key.lastIndexOf("|"));
                const ea = edge(sa), eb = edge(sb);
                const se = this.seriesByKey.get(ser);
                // Banda (invisible hasta pasar por la serie) y conector del borde exterior del segmento.
                const pts = vertical ? `${x1},${ea.far} ${x2},${eb.far} ${x2},${eb.near} ${x1},${ea.near}` : `${ea.far},${x1} ${eb.far},${x2} ${eb.near},${x2} ${ea.near},${x1}`;
                this.el("polygon", { points: pts, fill: se ? this.fillOf(se, hc) : base, "fill-opacity": 0, class: "tcsc-band", "data-ser": ser }, cg);
                this.el("line", vertical ? { x1, y1: ea.far, x2, y2: eb.far } : { x1: ea.far, y1: x1, x2: eb.far, y2: x2 }, cg);
                const ln = cg.lastChild as SVGLineElement;
                ln.setAttribute("class", "tcsc-cl");
                ln.setAttribute("data-ser", ser);
                ln.setAttribute("data-base", base);
                ln.setAttribute("data-op", String(op));
                ln.setAttribute("stroke", base);
                ln.setAttribute("stroke-opacity", String(op));
                ln.setAttribute("stroke-width", "1");
                if (hc.on) ln.setAttribute("stroke-dasharray", "3 2");
            });
        }
    }

    private drawReferences(g: SVGGElement, geom: ColGeom[], vertical: boolean, vr: Rect, plot: Rect, dom: [number, number], F: Fonts, hc: HC, s: Settings): void {
        const mode = this.mode;
        const refs: { v: number; txt: string }[] = [];
        const cv = Number(s.refConstValue);
        if (s.refConstShow && isFinite(cv)) {
            const v = mode === "percent" ? cv / 100 : cv;
            const val = mode === "percent" ? this.pct(v) : this.fmtShort(v, this.valueFormat);
            refs.push({ v, txt: (String(s.refConstLabel || "").trim() ? String(s.refConstLabel).trim() + " " : "") + val });
        }
        if (s.refMeanShow && mode === "stacked" && geom.length) {
            const v = geom.reduce((t, c) => t + c.net, 0) / geom.length;
            refs.push({ v, txt: this.t("UI_Average", "Average {0}").replace("{0}", this.fmtShort(v, this.valueFormat)) });
        }
        const col = hc.on ? hc.fg : (s.refColor || this.inkDim());
        // Etiqueta al principio de la línea (lejos de los totales de la derecha). Si dos líneas están cerca, la de fuera
        // (más alta; en barras, más a la derecha) lleva la etiqueta por fuera y la otra por dentro: no se pisan.
        const inDom = refs.filter(r => r.v >= dom[0] && r.v <= dom[1]).map(r => ({ ...r, p: valueToPx(r.v, dom, vr, vertical) }));
        for (const r of inDom) {
            const p = r.p;
            const other = inDom.find(o => o !== r && Math.abs(o.p - p) < F.va + 4);
            const clash = !!other && (vertical ? p > other.p : p < other.p);
            this.el("line", vertical ? { x1: plot.x, x2: plot.x + plot.w, y1: p, y2: p } : { x1: p, x2: p, y1: plot.y, y2: plot.y + plot.h }, g)
                .setAttribute("style", `stroke:${col};stroke-width:1.2;stroke-dasharray:5 3`);
            const t = this.el("text", vertical
                ? { x: plot.x + 3, y: clash ? p + F.va + 1 : p - 3, "text-anchor": "start" }
                : { x: clash ? p - 3 : p + 3, y: plot.y + plot.h - 3, "text-anchor": clash ? "end" : "start" }, g);
            t.setAttribute("font-size", String(F.va));
            t.setAttribute("font-family", F.fVa);
            t.setAttribute("fill", col);
            t.setAttribute("stroke", this.pageBg()); t.setAttribute("stroke-width", "3"); t.setAttribute("paint-order", "stroke");
            t.textContent = r.txt;
        }
    }

    /**
     * 1.1 Línea de tendencia del total (Stacked, Free): mínimos cuadrados sobre el neto de cada columna, o media móvil
     * de N columnas. Una por panel; se recorta al área del gráfico. Decoración: sin foco ni clic.
     */
    private drawTrend(g: SVGGElement, geom: ColGeom[], vertical: boolean, vr: Rect, plot: Rect, dom: [number, number], hc: HC, s: Settings): void {
        const ys = geom.map(c => c.net), n = ys.length;
        let pts: [number, number][] = [];
        if (s.trendType === "moving") {
            const k = Math.round(clamp(s.trendPeriod, 2, 24));
            for (let i = k - 1; i < n; i++) {
                let t = 0;
                for (let j = i - k + 1; j <= i; j++) t += ys[j];
                pts.push([i, t / k]);
            }
        } else {
            const mx = (n - 1) / 2, my = ys.reduce((a, b) => a + b, 0) / n;
            let num = 0, den = 0;
            ys.forEach((y, i) => { num += (i - mx) * (y - my); den += (i - mx) * (i - mx); });
            const b = den ? num / den : 0;
            pts = [[0, my - b * mx], [n - 1, my + b * (n - 1 - mx)]];
        }
        if (pts.length < 2) return;
        const at = (i: number, v: number) => {
            const cg = geom[i], c = cg.b0 + cg.bw / 2, p = valueToPx(clamp(v, dom[0], dom[1]), dom, vr, vertical);
            return vertical ? `${c.toFixed(1)},${p.toFixed(1)}` : `${p.toFixed(1)},${c.toFixed(1)}`;
        };
        const col = hc.on ? hc.fg : (s.trendColor || this.inkMain());
        const line = this.el("polyline", { points: pts.map(([i, v]) => at(i, v)).join(" "), fill: "none", class: "tcsc-trend" }, g);
        line.setAttribute("style", `stroke:${col};stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;stroke-opacity:0.85;pointer-events:none`);
        void plot;
    }

    /** 1.1 Marcadores del total (Stacked, Free): uno por columna, en el neto. El texto del total se aparta. */
    private drawMarkers(g: SVGGElement, geom: ColGeom[], vertical: boolean, hc: HC, s: Settings, r: number): void {
        const fill = hc.on ? hc.fg : (s.totalsColor || this.inkMain());
        const ring = hc.on ? hc.bg : this.pageBg();
        for (const cg of geom) {
            const c = cg.b0 + cg.bw / 2;
            const x = vertical ? c : cg.netAt, y = vertical ? cg.netAt : c;
            const st = { fill, stroke: ring, "stroke-width": 1.2, "pointer-events": "none", class: "tcsc-marker" };
            if (s.markerShape === "square") this.el("rect", { x: x - r, y: y - r, width: 2 * r, height: 2 * r, ...st }, g);
            else if (s.markerShape === "diamond") this.el("path", { d: `M${x},${y - r * 1.25}L${x + r * 1.25},${y}L${x},${y + r * 1.25}L${x - r * 1.25},${y}Z`, ...st }, g);
            else this.el("circle", { cx: x, cy: y, r, ...st }, g);
        }
    }

    /**
     * Cambio de mezcla de una celda frente a Compare with (Pro). Δ pp en 100 % y Δ valor en Stacked (o lo elegido);
     * «new» si la comparación es 0 y el valor > 0 (Desktop entrega 0, no ∅). Cuando cuota y valor van en sentido
     * contrario, texto neutro «share +2,1 pp · value −3 %» (sin icono ni la palabra «paradoja»).
     */
    private changeInfo(cell: MCell, colPos: number, colCmp: number): { label: string; end: string; full: string } {
        const none = { label: "", end: "", full: "" };
        if (cell.cmp === null) return none;
        const cmp = cell.cmp;
        if (cmp === 0 && cell.pos > 0) { const nw = this.t("UI_New", "new"); return { label: nw, end: nw, full: nw }; }
        if (cell.pos <= 0) return none;
        const dpp = colPos > 0 && colCmp > 0 ? cell.pos / colPos - (cmp > 0 ? cmp : 0) / colCmp : null;
        const dv = cell.pos - cmp;
        const dvPct = cmp > 0 ? cell.pos / cmp - 1 : null;
        const ppTxt = dpp !== null ? this.pp(dpp) : "";
        const vTxt = (dv > 0 ? "+" : "") + this.fmtShort(dv, this.cellFmt(cell));
        const shown = this.s.cmpShown === "auto" ? (this.mode === "percent" ? "pp" : "value") : this.s.cmpShown;
        const label = shown === "pp" ? ppTxt : shown === "value" ? vTxt : [ppTxt, vTxt].filter(Boolean).join(" · ");
        const opposite = dpp !== null && dvPct !== null && Math.abs(dpp) >= 0.0005 && Math.abs(dvPct) >= 0.0005 && Math.sign(dpp) !== Math.sign(dvPct);
        const pctTxt = dvPct !== null ? (dvPct > 0 ? "+" : "") + this.pct(dvPct, 0) : "";
        const neutral = this.t("UI_ShareValue", "share {0} · value {1}").replace("{0}", ppTxt).replace("{1}", pctTxt);
        return { label, end: opposite ? neutral : label, full: ppTxt && pctTxt ? neutral : label };
    }

    /** Puntos porcentuales con signo, en la cultura del informe. */
    private pp(d: number): string {
        const v = d * 100;
        const n = formatterFor(this.host, "0.0").format(Math.abs(v));
        return (v > 0.05 ? "+" : v < -0.05 ? "−" : "±") + n + " pp";
    }

    /** Hover de una serie (segmento, leyenda o etiqueta al final): colorea sus conectores como banda. Sin redibujar. */
    private setHover(key: string | null): void {
        if (this.hoverSer === key) return;
        this.hoverSer = key;
        const h = key;
        this.svg.querySelectorAll<SVGLineElement>("line.tcsc-cl").forEach(l => {
            const on = !!h && l.getAttribute("data-ser") === h;
            const se = on ? this.seriesByKey.get(h) : undefined;
            l.setAttribute("stroke", on && se ? this.fillOf(se, this.hc()) : (l.getAttribute("data-base") || "#252423"));
            l.setAttribute("stroke-opacity", on ? "1" : (l.getAttribute("data-op") || "0.4"));
        });
        this.svg.querySelectorAll<SVGPolygonElement>("polygon.tcsc-band").forEach(p => {
            p.setAttribute("fill-opacity", h && p.getAttribute("data-ser") === h ? "0.22" : "0");
        });
    }

    // ── Notas al pie ──────────────────────────────────────────────────────────

    /** Notas que no dependen del dibujo. */
    private preNotes(): string[] {
        const msgs: string[] = [];
        const m = this.model;
        if (!m) return msgs;
        const mode = this.mode;
        if (this.truncatedAt) {
            msgs.push(m.hidden
                ? this.t("UI_OthersIncomplete", "Showing {0} of {1} series from the first {2} rows; Others is incomplete.").replace("{0}", String(m.series.length - 1)).replace("{1}", String(m.allSeries)).replace("{2}", String(this.truncatedAt))
                : this.t("UI_RowsPartial", "Power BI sent only the first {0} rows.").replace("{0}", String(this.truncatedAt)));
        }
        if (mode === "clustered" && this.series.length <= 1) msgs.push(this.t("UI_ClusteredNeeds", "Clustered needs a Legend or several measures."));
        if (m.mixedFormats && mode !== "clustered") msgs.push(this.t("UI_MixedFormats", "The stacked measures have different formats: Clustered compares them better."));
        if (this.localKeys) msgs.push(this.t("UI_LocalSel", "Too many rows to filter other visuals ({0}): the selection only shows here.").replace("{0}", String(this.localRows)));
        if (this.baselineMissing && this.proActive)
            msgs.push(this.t("UI_BaselineMissing", "No series is called “{0}”. Check Format → Series → Baseline series.").replace("{0}", this.baselineMissing));
        if (mode === "clustered" && this.s.connShow === "on" && this.isEditing()) msgs.push(this.t("UI_ConnClustered", "Series lines are not available in Clustered."));
        const wanted = this.attemptedPro();
        if (!this.proActive && wanted.length && !this.isEditing())
            msgs.push(this.t("UI_ReadingFree", "Pro features not applied in reading view:") + " " + wanted.map(w => w.label).join(", "));
        if (this.isEditing() && !this.formatMode) {
            if (this.series.length <= 1 && !this.roleBound("series")) msgs.push(mode === "percent"
                ? this.t("UI_HintPercent", "Every column is 100%: add a field to Legend to see the mix.")
                : this.t("UI_HintLegend", "Add a field to Legend to see the mix."));
        }
        return msgs;
    }

    private setNote(msgs: string[]): void {
        this.noteEl.style.display = msgs.length ? "block" : "none";
        this.noteEl.textContent = msgs.join(" · ");
        this.noteEl.title = msgs.join("\n");
        this.noteEl.style.fontSize = this.fz(TEXT_DEFAULTS.note) + "px"; // tipografia: px (fz devuelve px desde pt)
        const hc = this.hc();
        this.noteEl.style.color = hc.on ? hc.fg : this.inkDim();
    }

    /** Marca "Pro preview" común a la cartera: solo editando y sin licencia. */
    private renderWatermark(W: number, H: number): void {
        const wanted = this.isPreview() ? this.attemptedPro() : [];
        const hc = this.hc();
        renderProWatermark(this.watermarkEl, wanted.length ? {
            width: W, height: H, title: this.t("UI_ProPreview", "Pro preview"), features: wanted.map(x => x.label),
            highContrast: hc.on ? { foreground: hc.fg, background: hc.bg } : null,
        } : null);
    }

    /** Icono de aviso de la cabecera: filas que Power BI no ha entregado. */
    private warnings(): void {
        const host: any = this.host;
        if (typeof host.displayWarningIcon !== "function") return;
        if (this.truncatedAt) {
            host.displayWarningIcon(this.t("UI_WarnTitle", "Stacked chart"),
                this.t("UI_WarnRows", "Power BI sent only part of the rows: the chart reflects the rows received.") + " (" + this.truncatedAt + ")");
        } else if (typeof host.hideWarningIcon === "function") host.hideWarningIcon();
    }

    // ── Interacción ───────────────────────────────────────────────────────────

    private wire(g: SVGGElement, cell: Cell, aria: string): void {
        g.addEventListener("click", (e) => {
            if (this.formatMode) return;
            e.stopPropagation();
            this.keyboardNav = false;
            this.selectKeys([cell.key], e.ctrlKey || e.metaKey);
        });
        g.addEventListener("contextmenu", (e) => {
            e.preventDefault(); e.stopPropagation();
            if (!this.canInteract) return;
            this.selectionManager.showContextMenu(this.menuId(cell), { x: e.clientX, y: e.clientY });
        });
        g.addEventListener("mousemove", (e) => this.showTooltip(cell, e.clientX, e.clientY));
        g.addEventListener("mouseenter", () => this.setHover(cell.ser));
        g.addEventListener("mouseleave", () => { this.host.tooltipService.hide({ immediately: false, isTouchEvent: false }); this.setHover(null); });
        g.addEventListener("focus", () => {
            const r = g.getBoundingClientRect();
            this.showTooltip(cell, r.left + r.width / 2, r.top);
            this.liveEl.textContent = aria;
        });
        g.addEventListener("blur", () => this.host.tooltipService.hide({ immediately: true, isTouchEvent: false }));
        g.addEventListener("keydown", (e: KeyboardEvent) => this.onKey(e, g, cell));
    }

    /** Teclado: una parada de Tab; ←/→ columnas, ↑/↓ segmentos; Enter selecciona, Ctrl+Enter suma, Shift+F10 menú. */
    private onKey(e: KeyboardEvent, g: SVGGElement, cell: Cell): void {
        this.keyboardNav = true;
        const pi = g.getAttribute("data-pi"), ci = Number(g.getAttribute("data-ci")), si = Number(g.getAttribute("data-si"));
        const inPanel = Array.from(this.svg.querySelectorAll<SVGGElement>(`g[data-pt][data-pi="${pi}"]`));
        const go = (target: SVGGElement | undefined) => {
            if (!target) return;
            this.svg.querySelectorAll<SVGGElement>("g[data-pt]").forEach(x => x.setAttribute("tabindex", x === target ? "0" : "-1"));
            this.focusKey = target.getAttribute("data-pt") || "";
            target.focus();
        };
        const colOf = (c: number) => inPanel.filter(x => Number(x.getAttribute("data-ci")) === c);
        const cols = Array.from(new Set(inPanel.map(x => Number(x.getAttribute("data-ci"))))).sort((a, b) => a - b);
        let handled = true;
        switch (e.key) {
            case "ArrowRight": case "ArrowLeft": {
                const k = cols.indexOf(ci) + (e.key === "ArrowRight" ? 1 : -1);
                const target = colOf(cols[(k + cols.length) % cols.length]);
                go(target[Math.min(si, target.length - 1)]);
                break;
            }
            case "ArrowUp": case "ArrowDown": {
                const here = colOf(ci);
                const k = here.findIndex(x => Number(x.getAttribute("data-si")) === si) + (e.key === "ArrowUp" ? 1 : -1);
                go(here[(k + here.length) % here.length]);
                break;
            }
            case "Home": go(inPanel[0]); break;
            case "End": go(inPanel[inPanel.length - 1]); break;
            case "Enter": case " ": this.selectKeys([cell.key], e.ctrlKey || e.metaKey); break;
            case "Escape": if (this.canInteract) { this.localKeys = null; this.selectionManager.clear().then(() => this.paint()); } break;
            case "F10": case "ContextMenu": {
                if (e.key === "F10" && !e.shiftKey) { handled = false; break; }
                const r = g.getBoundingClientRect();
                if (this.canInteract) this.selectionManager.showContextMenu(this.menuId(cell), { x: r.left + r.width / 2, y: r.top });
                break;
            }
            default: handled = false;
        }
        if (handled) { e.preventDefault(); e.stopPropagation(); }
    }

    /** Celdas seleccionadas: la selección local (por encima del tope), la de Power BI o la de un marcador. */
    private selectedCells(): Set<string> {
        if (this.localKeys) return new Set(this.localKeys);
        const own = this.selectionManager.getSelectionIds() as ISelectionId[];
        const sel = own.length ? own : this.restoredIds;
        const out = new Set<string>();
        for (const id of sel) {
            // Una marca queda seleccionada si CUALQUIERA de sus filas lo está (nunca «Otros» como clave).
            const ks = this.idToCells.get(this.keyOf(id));
            if (ks) { ks.forEach(k => out.add(k)); continue; }
            // Un marcador puede devolver la identidad con otra forma que la del clic: equals/includes en ambos sentidos.
            const igual = (x: any) => !!(x?.equals?.(id) || (id as any)?.equals?.(x) || (id as any)?.includes?.(x, true) || x?.includes?.(id, true));
            this.cells.forEach(c => { if (c.ids.some(igual)) out.add(c.key); });
        }
        return out;
    }

    /** Menú contextual: una celda con varias filas no se reduce a la primera; se abre sin dato. */
    private menuId(cell: { ids: ISelectionId[] }): ISelectionId {
        return cell.ids.length === 1 ? cell.ids[0] : ({} as ISelectionId);
    }

    /**
     * Selección por celdas con TODAS sus identidades («Otros» junta muchas filas). Seleccionar una lista no alterna:
     * la selección completa se calcula aquí y se pasa entera.
     */
    private selectKeys(keys: string[], add: boolean): void {
        if (!this.canInteract || !keys.length) return;
        const actual = this.selectedCells();
        this.restoredIds = [];
        let next: Set<string>;
        if (add) {
            next = new Set(actual);
            const todos = keys.every(k => actual.has(k));
            keys.forEach(k => todos ? next.delete(k) : next.add(k));
        } else {
            const mismo = actual.size === keys.length && keys.every(k => actual.has(k));
            next = mismo ? new Set() : new Set(keys);
        }
        const ids: ISelectionId[] = [];
        const seen = new Set<string>();
        next.forEach(k => this.cells.get(k)?.ids.forEach(id => { const kk = this.keyOf(id); if (!seen.has(kk)) { seen.add(kk); ids.push(id); } }));
        if (ids.length > MAX_IDS) {
            // Por encima del tope no se llama a select(): nada hacia fuera (ni a los marcadores), con aviso.
            this.localKeys = next;
            this.localRows = ids.length;
            this.selectionManager.clear().then(() => { this.setNote(this.preNotes().concat(this.drawNotes)); this.paint(); });
            return;
        }
        const hadLocal = !!this.localKeys;
        this.localKeys = null;
        if (!ids.length) { this.selectionManager.clear().then(() => this.paint()); }
        else {
            // La lista ya es la selección completa: multi = false (con lista, select no alterna).
            const multi = false;
            this.selectionManager.select(ids, multi).then(() => this.paint());
        }
        if (hadLocal) this.setNote(this.preNotes().concat(this.drawNotes));
    }

    private showTooltip(cell: Cell, x: number, y: number): void {
        const se = this.seriesByKey.get(cell.ser);
        const m = this.model;
        if (!se || !m) return;
        const f = (v: number) => this.fmtFull(v, this.cellFmt(cell));
        const items: powerbi.extensibility.VisualTooltipDataItem[] = [];
        if (cell.panel !== null) items.push({ displayName: this.t("UI_Panel", "Panel"), value: cell.panel });
        items.push({ displayName: this.axisName || this.t("Role_category", "Axis"), value: m.colLabel.get(cell.col) ?? cell.col });
        items.push({ displayName: m.byMeasure ? this.t("UI_Measure", "Measure") : (this.legendName || this.t("Role_series", "Legend")), value: se.name, color: se.color } as any);
        items.push({ displayName: m.byMeasure ? se.name : this.measureName, value: f(cell.value) });
        // Columna de este panel: % solo si no tiene negativos (en 100 %, sobre los positivos).
        let pos = 0, neg = 0;
        this.cells.forEach(c => { if (c.panel === cell.panel && c.col === cell.col) { pos += c.pos; neg += c.neg; } });
        if (cell.pos > 0 && (neg === 0 || this.mode === "percent") && pos > 0)
            items.push({ displayName: this.t("UI_ShareOfColumn", "% of column"), value: this.pct(cell.pos / pos, 1) });
        if (cell.neg < 0 && this.mode === "percent")
            items.push({ displayName: this.t("UI_ExcludedOne", "Not drawn in 100%"), value: this.t("UI_NegativeValue", "negative value") });
        items.push({ displayName: neg < 0 ? this.t("UI_ColumnNet", "Column total (net)") : this.t("UI_ColumnTotal", "Column total"), value: this.fmtFull(pos + neg, this.valueFormat) });
        if (cell.members && cell.members.size) {
            const top = Array.from(cell.members.entries()).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
            top.slice(0, 5).forEach(([nm, v]) => items.push({ displayName: "· " + nm, value: f(v) }));
            if (top.length > 5) items.push({ displayName: this.t("UI_More", "+{0} more").replace("{0}", String(top.length - 5)), value: "" });
        }
        if (m.hasHl && cell.hl !== null) items.push({ displayName: this.t("UI_Highlighted", "Highlighted"), value: f(cell.hl) });
        if (this.proActive && m.hasCmp && cell.cmp !== null) {
            const cv = cell.cmp;
            items.push({ displayName: this.t("Role_comparison", "Compare with"), value: f(cv) });
            // Compare 0 con valor > 0 = «new» (Desktop entrega 0, no ∅); al revés, «gone». Si no, texto neutro con la cuota y el valor.
            let cmpPos = 0;
            this.cells.forEach(c => { if (c.panel === cell.panel && c.col === cell.col && c.cmp !== null && c.cmp > 0) cmpPos += c.cmp; });
            const status = cv === 0 && cell.value > 0 ? this.t("UI_New", "new") : cell.value === 0 && cv > 0 ? this.t("UI_Gone", "gone")
                : this.changeInfo(cell, pos, cmpPos).full || ((cell.value - cv >= 0 ? "+" : "") + this.fmtFull(cell.value - cv, this.cellFmt(cell)));
            items.push({ displayName: this.t("UI_Change", "Change"), value: status });
        }
        for (const tp of cell.tips) items.push({ displayName: tp.name, value: tp.value });
        this.host.tooltipService.show({ dataItems: items, identities: cell.ids.length <= MAX_IDS ? cell.ids : [], coordinates: [x, y], isTouchEvent: false });
    }

    /**
     * Repintado ligero de la selección (clic, marcador, teclado): solo atributos, sin rehacer el SVG y sin eventos de
     * render. Nunca this.update().
     */
    private paint(): void {
        const sysHc = !!(this.host.colorPalette as any)?.isHighContrast;
        this.root.style.setProperty("--tcsc-focus", sysHc ? this.hc().sel : (this.s.a11yFocusColor || "#1F4E80"));
        this.root.style.setProperty("--tcsc-focus-w", clamp(this.s.a11yFocusWidth, 1, 6) + "px");
        if (!this.hasData) return;
        const elegidos = this.selectedCells();
        const has = elegidos.size > 0;
        const seriesOn = new Set<string>();
        elegidos.forEach(k => { const c = this.cells.get(k); if (c) seriesOn.add(c.ser); });
        this.svg.querySelectorAll<SVGGElement>("g[data-pt]").forEach(g => {
            const on = !has || elegidos.has(g.getAttribute("data-pt") || "");
            g.setAttribute("opacity", on ? "1" : "0.3");
            g.setAttribute("aria-selected", has && on ? "true" : "false");
        });
        this.svg.querySelectorAll<SVGGElement>("g[data-series]").forEach(g => {
            g.setAttribute("opacity", !has || seriesOn.has(g.getAttribute("data-series") || "") ? "1" : "0.4");
        });
        const all = this.svg.querySelectorAll<SVGGElement>("g[data-pt]");
        if (all.length && !this.svg.querySelector("g[data-pt][tabindex='0']")) {
            const f = Array.from(all).find(g => g.getAttribute("data-pt") === this.focusKey) || all[0];
            f.setAttribute("tabindex", "0");
        }
        if (this.keyboardNav) this.svg.querySelector<SVGGElement>("g[data-pt][tabindex='0']")?.focus();
        const m = this.model;
        this.svg.setAttribute("aria-label", this.t("UI_AriaChart", "Stacked chart") + ": " + (m?.columns.length ?? 0) + " " +
            this.t("UI_AriaColumns", "columns") + ", " + this.series.length + " " + this.t("UI_AriaSeries", "series"));
    }

    // ── Pantalla de inicio y estados vacíos ───────────────────────────────────

    /** Datos puestos pero ningún valor que dibujar. */
    private emptyState(w: number, h: number): void {
        this.svg.style.display = "none";
        const el = this.landingEl;
        while (el.firstChild) el.removeChild(el.firstChild);
        el.className = "tcsc-landing tcsc-landing-s";
        el.style.display = "flex";
        const box = document.createElement("div");
        box.className = "tcsc-l-box";
        const p = document.createElement("p");
        p.className = "tcsc-l-do";
        p.textContent = this.t("UI_NoData", "No values to show with the current filters.");
        if (this.hc().on) p.style.color = this.hc().fg;
        box.appendChild(p);
        el.appendChild(box);
        void w; void h;
    }

    /** Qué es, cómo empezar en tres pasos (Axis, Values, Legend), ayuda y qué añade el Pro. Tres tamaños. */
    private landing(w: number, h: number): void {
        this.svg.style.display = "none";
        const el = this.landingEl;
        while (el.firstChild) el.removeChild(el.firstChild);
        const size = (w >= 600 && h >= 340) ? "l" : (w >= 360 && h >= 220) ? "m" : "s";
        el.className = "tcsc-landing tcsc-landing-" + size;
        el.style.display = "flex";
        const hc = this.hc();
        const fg = hc.on ? hc.fg : "";
        const mk = (tag: string, cls?: string, text?: string): HTMLElement => {
            const n = document.createElement(tag);
            if (cls) n.className = cls;
            if (text !== undefined) n.textContent = text;
            if (fg) n.style.color = fg;
            return n;
        };
        const T = (k: string, d: string) => this.t(k, d);
        const ax = T("Role_category", "Axis"), val = T("Role_values", "Values"), ser = T("Role_series", "Legend");
        const box = mk("div", "tcsc-l-box");
        el.appendChild(box);
        const head = mk("div", "tcsc-l-head");
        const img = document.createElement("img");
        img.src = LANDING_ICON; img.alt = ""; img.className = "tcsc-l-icon";
        head.appendChild(img);
        const titles = mk("div");
        titles.appendChild(mk("div", "tcsc-l-title", "Stacked Column & Bar Chart by TCViz"));
        if (size !== "s") titles.appendChild(mk("div", "tcsc-l-tag", size === "l"
            ? T("Landing_Tagline", "What is each total made of, and how does the mix change? Stacked, 100% and clustered, always with the totals.")
            : T("Landing_TaglineShort", "What each total is made of.")));
        head.appendChild(titles);
        box.appendChild(head);
        // Si ya hay algo puesto, se dice qué falta.
        if (this.emptyReason === "axis" || this.emptyReason === "values") {
            box.appendChild(mk("p", "tcsc-l-do", this.emptyReason === "axis"
                ? T("Landing_NeedAxis", "Add a field to Axis to draw the columns.")
                : T("Landing_NeedValues", "Add a measure to Values.")));
        }
        const link = (txt: string, url: string, cls: string): HTMLElement => {
            const a = mk("a", cls) as HTMLAnchorElement;
            a.tabIndex = 0; a.textContent = txt; a.setAttribute("role", "link");   // sin href: solo se abre con launchUrl
            if (hc.on) { a.style.background = "transparent"; a.style.borderColor = fg; }
            const open = (e: Event) => { e.preventDefault(); e.stopPropagation(); this.host.launchUrl(url); };
            a.addEventListener("click", open);
            a.addEventListener("keydown", (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") open(e); });
            return a;
        };
        const links: [string, string, string][] = [[T("Landing_Guide", "Guide"), T("Landing_GuideSub", "support page"), URL_GUIDE]];
        if (URL_PRODUCT) links.push([T("Landing_Product", "Product page"), "tcviz.com", URL_PRODUCT]);
        if (URL_VIDEO) links.push([T("Landing_Video", "Video"), "YouTube", URL_VIDEO]);
        if (size === "s") {
            box.appendChild(mk("p", "tcsc-l-do", T("Landing_SmallStacked", "Add {ax}, {val} and {ser}.").replace("{ax}", ax).replace("{val}", val).replace("{ser}", ser)));
            const row = mk("div", "tcsc-l-inline");
            row.appendChild(link(links[0][0], links[0][2], "tcsc-l-a"));
            box.appendChild(row);
            return;
        }
        const L = size === "l";
        const steps = mk("ol", "tcsc-l-steps");
        const step = (n: number, well: string, txt: string) => {
            const li = mk("li");
            const num = mk("b", "tcsc-l-n", String(n));
            if (hc.on) { num.style.background = fg; num.style.color = hc.bg; }
            li.appendChild(num);
            const sp = mk("span");
            sp.appendChild(mk("strong", "tcsc-l-well", well));
            sp.appendChild(document.createTextNode(" · " + txt));
            li.appendChild(sp);
            steps.appendChild(li);
        };
        step(1, ax, L ? T("Landing_S1", "the columns: month, region, product") : T("Landing_S1Short", "the columns"));
        step(2, val, L ? T("Landing_S2", "sales, volume or units (several measures without a Legend)") : T("Landing_S2Short", "the measure"));
        step(3, ser, L ? T("Landing_S3", "what each column is made of: channel, brand, segment") : T("Landing_S3Short", "the mix"));
        if (L) {
            const cols = mk("div", "tcsc-l-cols");
            const c1 = mk("div");
            c1.appendChild(mk("div", "tcsc-l-lbl", T("Landing_Start", "Start in 3 steps")));
            c1.appendChild(steps);
            const c2 = mk("div");
            c2.appendChild(mk("div", "tcsc-l-lbl", T("Landing_Help", "Help")));
            const list = mk("div", "tcsc-l-links");
            for (const [txt, sub, url] of links) {
                const a = link(txt, url, "tcsc-l-card");
                a.appendChild(mk("small", "tcsc-l-sub", sub));
                list.appendChild(a);
            }
            c2.appendChild(list);
            cols.appendChild(c1); cols.appendChild(c2);
            box.appendChild(cols);
        } else {
            box.appendChild(steps);
            const row = mk("div", "tcsc-l-inline");
            for (const l of links) row.appendChild(link(l[0], l[2], "tcsc-l-a"));
            box.appendChild(row);
        }
        if (!this.isPro) {
            const pro = mk("div", "tcsc-l-pro");
            const chip = mk("span", "tcsc-l-chip", "Pro");
            if (hc.on) { chip.style.background = "transparent"; chip.style.border = "1px solid " + fg; }
            pro.appendChild(chip);
            pro.appendChild(mk("span", undefined, L
                ? T("Landing_ProStacked", "Small multiples with totals in every panel, the six collection styles and the change in mix against a prior period.")
                : T("Landing_ProStackedShort", "Small multiples, styles and change in mix.")));
            box.appendChild(pro);
        }
    }

    // ── Asistente de configuración ────────────────────────────────────────────

    /**
     * Panel flotante mientras se edita: comprueba qué pozos están puestos y deja elegir estilo. persistProperties sale
     * de un clic, nunca del callback de selección.
     */
    private renderGuide(): void {
        const el = this.guideEl;
        while (el.firstChild) el.removeChild(el.firstChild);
        const vp = this.lastOptions?.viewport;
        if (!this.isEditing() || this.formatMode || !this.s.guide || !this.canInteract || !vp || vp.width < 380 || vp.height < 260) return;
        if ((this.lastDv?.metadata?.objects as any)?.style?.copyFormat === true) return;   // el panel de copiar formato, pedido a propósito, manda
        const hc = this.hc().on;
        const azul = hc ? "#FFFF00" : "#2B6CB0";
        const fg = hc ? "#FFFFFF" : "#252423";
        const muted = hc ? "#FFFFFF" : "#605E5C";
        el.style.display = "block";
        el.style.background = hc ? "#000000" : "#FFFFFF";
        el.style.borderColor = azul;
        el.style.color = fg;
        el.setAttribute("role", "dialog");
        el.setAttribute("aria-label", this.t("Guide_Title", "Setup guide"));
        el.onclick = (e) => e.stopPropagation();
        el.onkeydown = (e) => e.stopPropagation();
        const terminar = () => {
            this.guideStep = 2;
            this.host.persistProperties({ merge: [{ objectName: "style", selector: null as any, properties: { guide: false } }] });
        };
        const boton = (texto: string, principal: boolean, accion: () => void) => {
            const b = document.createElement("button");
            b.type = "button"; b.textContent = texto;
            b.className = principal ? "tcsc-g-btn tcsc-g-main" : "tcsc-g-btn";
            b.style.borderColor = azul;
            b.style.background = principal ? azul : "transparent";
            b.style.color = principal ? (hc ? "#000000" : "#FFFFFF") : azul;
            b.addEventListener("click", accion);
            return b;
        };
        const cab = document.createElement("div"); cab.className = "tcsc-g-head";
        const paso = document.createElement("div");
        paso.textContent = this.t("Guide_Step", "Setup · step {0} of 3").replace("{0}", String(this.guideStep));
        paso.style.color = azul;
        const cerrar = document.createElement("button");
        cerrar.type = "button"; cerrar.textContent = "✕"; cerrar.className = "tcsc-g-close";
        cerrar.title = this.t("Guide_Close", "Close the guide");
        cerrar.setAttribute("aria-label", cerrar.title);
        cerrar.style.color = muted;
        cerrar.addEventListener("click", terminar);
        cab.appendChild(paso); cab.appendChild(cerrar);
        el.appendChild(cab);
        const titulo = document.createElement("div"); titulo.className = "tcsc-g-title";
        el.appendChild(titulo);
        const pie = document.createElement("div"); pie.className = "tcsc-g-foot";
        if (this.guideStep !== 3) {
            titulo.textContent = this.t("Guide_Mix", "Read the mix");
            const items: [boolean, string, string][] = [
                [this.roleBound("series"), this.t("Role_series", "Legend"), this.t("Guide_SeriesWhy", "what each column is made of: channel, brand, segment")],
                [this.roleBound("panel"), this.t("Role_panel", "Small multiples (Pro)"), this.t("Guide_PanelWhy2", "one chart per region or year, same scale and totals")],
                [this.roleBound("comparison"), this.t("Role_comparison", "Compare with (Pro)"), this.t("Guide_CompWhy2", "the same measure for a prior period: the change in mix")],
            ];
            const lista = document.createElement("div"); lista.setAttribute("role", "list");
            for (const [hecho, nombre, porque] of items) {
                const f = document.createElement("div"); f.setAttribute("role", "listitem"); f.className = "tcsc-g-item";
                const marca = document.createElement("span");
                marca.textContent = hecho ? "✓" : "○";
                marca.setAttribute("aria-label", hecho ? this.t("Guide_Done", "added") : this.t("Guide_Todo", "not added"));
                marca.style.color = hecho ? (hc ? "#00FF00" : "#107C10") : muted;
                const txt = document.createElement("span");
                const b = document.createElement("b"); b.textContent = nombre;
                txt.appendChild(b); txt.appendChild(document.createTextNode(" — " + porque));
                txt.style.color = hecho ? muted : fg;
                f.appendChild(marca); f.appendChild(txt);
                lista.appendChild(f);
            }
            el.appendChild(lista);
            const nota = document.createElement("div"); nota.className = "tcsc-g-note"; nota.style.color = muted;
            nota.textContent = this.t("Guide_Wells", "Drag the fields into the field wells; this list updates by itself. All optional.");
            el.appendChild(nota);
            pie.appendChild(boton(this.t("Guide_Next", "Next"), true, () => { this.guideStep = 3; this.renderGuide(); }));
        } else {
            titulo.textContent = this.t("Guide_Style", "Pick a style");
            const rejilla = document.createElement("div"); rejilla.className = "tcsc-g-grid";
            for (const nombre of ["report", "classic", ...PRO_STYLES]) {
                const chip = document.createElement("button");
                chip.type = "button";
                const actual = nombre === this.s.template;
                chip.setAttribute("aria-pressed", String(actual));
                chip.className = "tcsc-g-chip";
                chip.style.borderColor = actual ? azul : "#C8C6C4";
                chip.style.borderWidth = actual ? "2px" : "1px";
                chip.appendChild(this.miniStack(nombre, hc));
                const etq = document.createElement("div");
                etq.textContent = nombre === "report" ? this.t("Enum_tpl_report", "Report theme") : nombre === "classic" ? this.t("Enum_tpl_classic", "Classic")
                    : nombre.charAt(0).toUpperCase() + nombre.slice(1) + " (Pro)";
                chip.appendChild(etq);
                chip.addEventListener("click", () => {
                    this.host.persistProperties({ merge: [{ objectName: "style", selector: null as any, properties: { template: nombre } }] });
                });
                rejilla.appendChild(chip);
            }
            el.appendChild(rejilla);
            pie.appendChild(boton(this.t("Guide_Back", "Back"), false, () => { this.guideStep = 2; this.renderGuide(); }));
            pie.appendChild(boton(this.t("Guide_Finish", "Finish"), true, terminar));
        }
        el.appendChild(pie);
    }

    /** Miniatura de un estilo: tres columnas apiladas con su paleta y su fondo. */
    private miniStack(name: string, hc: boolean): SVGSVGElement {
        const svg = document.createElementNS(SVG, "svg") as SVGSVGElement;
        svg.setAttribute("width", "60"); svg.setAttribute("height", "44"); svg.setAttribute("aria-hidden", "true");
        const tok = STYLE_TOKENS[name];
        if (tok && !hc) svg.style.background = tok.grad ?? tok.bg;
        const colors = hc ? ["#FFFFFF", "#AAAAAA", "#555555"] : tok ? tok.series.slice(0, 3) : name === "classic" ? CLASSIC.slice(0, 3)
            : [0, 1, 2].map(i => this.series[i] && !this.series[i].others ? this.series[i].color : CLASSIC[i]);
        const stacks = [[14, 9, 6], [18, 10, 8], [10, 12, 6], [20, 8, 10]];
        stacks.forEach((st, i) => {
            let y = 42;
            st.forEach((h, k) => {
                y -= h;
                this.el("rect", { x: 4 + i * 14, y, width: 10, height: h, fill: colors[k], stroke: tok && !hc ? tok.bg : "#FFFFFF", "stroke-width": 0.8 }, svg);
            });
        });
        return svg;
    }

    // ── Licencia ──────────────────────────────────────────────────────────────

    /** Se pide una vez, cuando hay datos. Al llegar se repinta sin llamar a update() (eventos 1:1). */
    private requestLicense(): void {
        if (this.licenseRequested) return;
        this.licenseRequested = true;
        if (this.isPro) { this.licenseResolved = true; return; }
        try {
            const lm: any = (this.host as any).licenseManager;
            if (!lm) { this.licenseEnvUnsupported = true; this.licenseResolved = true; return; }
            lm.getAvailableServicePlans().then(
                (r: any) => {
                    if (r?.isLicenseUnsupportedEnv === true || r?.isLicenseInfoAvailable === false) this.licenseEnvUnsupported = true;
                    const plans: any[] = r?.plans ?? [];
                    // Solo Active y Warning (periodo de gracia por un problema de pago) son licencias utilizables.
                    if (plans.some(p => isOurPaidPlan(p.spIdentifier) && (p.state === STATE_ACTIVE || p.state === STATE_WARNING))) this.isPro = true;
                    this.licenseResolved = true;
                    this.refreshAfterLicense();
                },
                () => { this.licenseEnvUnsupported = true; this.licenseResolved = true; this.refreshAfterLicense(); });
        } catch {
            this.licenseEnvUnsupported = true; this.licenseResolved = true;
        }
    }

    private refreshAfterLicense(): void {
        if (this.destroyed || !this.lastOptions) return;
        try {
            // Las funciones Pro cambian qué se lee (paneles, comparación): se recalcula y se repinta, sin eventos de render.
            this.readData();
            this.draw();
        } catch (e) { console.error("[StackedColumn]", e); }
    }

    private cancelLicenseIcon(): void {
        if (this.licenseIconTimer !== null) { window.clearTimeout(this.licenseIconTimer); this.licenseIconTimer = null; }
    }

    private clearLicenseNotice(): void {
        this.lastBlockedNotice = "";
        this.cancelLicenseIcon();
        if (!this.licenseIconShown) return;
        this.licenseIconShown = false;
        try { (this.host as any).licenseManager?.clearLicenseNotification?.(); } catch { /* best-effort */ }
    }

    /** Avisos de Power BI, nunca una interfaz de licencias propia: banner con la función y, ~10 s después, Upgrade. */
    private notifyProFeatureBlocked(): void {
        const lm: any = (this.host as any).licenseManager;
        if (!lm) return;
        if (this.isPro) { this.clearLicenseNotice(); return; }
        const wanted = this.attemptedPro();
        if (!wanted.length) { this.clearLicenseNotice(); return; }
        if (!this.licenseResolved || this.licenseEnvUnsupported) return;
        const signature = wanted.map(w => w.id).join("|") + "|" + JSON.stringify(this.lastDv?.metadata?.objects ?? {});
        if (signature === this.lastBlockedNotice) return;
        this.lastBlockedNotice = signature;
        this.licenseIconShown = true;
        const list = wanted.map(w => w.label).join(", ");
        const msg = (this.isPreview()
            ? this.t("UI_NoticePreview", "Stacked chart: {0} — part of the Pro plan, shown here as a watermarked preview. Reading view shows the free result.")
            : this.t("UI_NoticeBlocked", "Stacked chart: {0} — part of the Pro plan. Get a licence to enable it.")).replace("{0}", list);
        const show = () => {
            try { lm.notifyFeatureBlocked?.(msg.slice(0, 500)); } catch { /* best-effort */ }
            this.cancelLicenseIcon();
            this.licenseIconTimer = window.setTimeout(() => {
                this.licenseIconTimer = null;
                if (this.destroyed || this.isPro || !this.licenseIconShown) return;
                try { lm.notifyLicenseRequired?.(NOTIFY_GENERAL); } catch { /* best-effort */ }
            }, 10500);
        };
        let cleared: any;
        try { cleared = lm.clearLicenseNotification?.(); } catch { /* best-effort */ }
        if (cleared && typeof cleared.then === "function") cleared.then(show, show); else show();
    }

    // ── Formato desde el lienzo (on-object) ───────────────────────────────────

    private subSelectable(el: Element, objectName: string, displayName: string, type: powerbi.visuals.SubSelectionStylesType): void {
        if (!this.formatMode) { el.classList.remove(HtmlSubSelectableClass); return; }
        el.classList.add(HtmlSubSelectableClass);
        el.setAttribute(SubSelectableObjectNameAttribute, objectName);
        el.setAttribute(SubSelectableDisplayNameAttribute, displayName);
        el.setAttribute(SubSelectableTypeAttribute, String(type));
    }

    private updateOutlines(options: VisualUpdateOptions): void {
        if (!this.formatMode) return;
        const subs = (options as any).subSelections as powerbi.visuals.CustomVisualSubSelection[] | undefined;
        this.subSelectionHelper.updateOutlinesFromSubSelections(subs ?? [], true);
    }

    private getSubSelectionStyles(subs: powerbi.visuals.CustomVisualSubSelection[]): powerbi.visuals.SubSelectionStyles | undefined {
        const name = subs[0]?.customVisualObjects[0]?.objectName;
        const ref = (objectName: string, propertyName: string, label: string) => ({ reference: { objectName, propertyName }, label });
        const text = (obj: string, bold: boolean) => ({ type: powerbi.visuals.SubSelectionStylesType.Text,
            fontFamily: ref(obj, "fontFamily", this.t("UI_Font", "Font")),
            fontSize: ref(obj, "fontSize", this.t("Prop_labels_fontSize", "Text size")),
            fontColor: ref(obj, "color", this.t("UI_TextColor", "Text color")),
            ...(bold ? { bold: ref(obj, "bold", this.t("Prop_labels_bold", "Bold")) } : {}) }) as any;
        switch (name) {
            case "series":
                return { type: powerbi.visuals.SubSelectionStylesType.Shape, stroke: ref("series", "borderColor", this.t("Prop_series_borderColor", "Segment border color")) } as any;
            case "labels": return text("labels", true);
            case "totals": return text("totals", true);
            case "valueAxis": return text("valueAxis", false);
            case "categoryAxis": return text("categoryAxis", false);
            case "legend": return text("legend", true);
            case "connectors":
                return { type: powerbi.visuals.SubSelectionStylesType.Shape, stroke: ref("connectors", "color", this.t("Prop_connectors_color", "Line color")) } as any;
            case "referenceLines":
                return { type: powerbi.visuals.SubSelectionStylesType.Shape, stroke: ref("referenceLines", "color", this.t("Prop_referenceLines_color", "Line color")) } as any;
            case "background":
                return { type: powerbi.visuals.SubSelectionStylesType.Shape, fill: ref("background", "color", this.t("Prop_background_color", "Color")) } as any;
        }
        return undefined;
    }

    private getSubSelectionShortcuts(subs: powerbi.visuals.CustomVisualSubSelection[]): powerbi.visuals.VisualSubSelectionShortcuts | undefined {
        const name = subs[0]?.customVisualObjects[0]?.objectName;
        const id = (objectName: string, propertyName: string) => ({ objectName, propertyName });
        const nav = (card: string) => ({ type: powerbi.visuals.VisualShortcutType.Navigate, destinationInfo: { cardUid: "Visual-" + card + "_card" }, label: this.t("Obj_" + card, card) });
        const toggle = (obj: string, prop: string) => ({ type: powerbi.visuals.VisualShortcutType.Toggle, ...id(obj, prop), relatedToggledFormattingIds: [id(obj, prop)],
            disabledLabel: this.t("UI_Hide", "Hide"), enabledLabel: this.t("UI_Show", "Show") });
        switch (name) {
            case "series":
                return [{ type: powerbi.visuals.VisualShortcutType.Picker, ...id("chart", "layout"), label: this.t("Prop_chart_layout", "Layout") },
                    { type: powerbi.visuals.VisualShortcutType.Picker, ...id("style", "template"), label: this.t("Prop_style_template", "Template") },
                    { type: powerbi.visuals.VisualShortcutType.Divider }, nav("series")] as any;
            case "labels": return [toggle("labels", "show"), { type: powerbi.visuals.VisualShortcutType.Divider }, nav("labels")] as any;
            case "totals": return [toggle("totals", "show"), { type: powerbi.visuals.VisualShortcutType.Divider }, nav("totals")] as any;
            case "valueAxis": return [toggle("valueAxis", "gridlines"), { type: powerbi.visuals.VisualShortcutType.Divider }, nav("valueAxis")] as any;
            case "categoryAxis": return [nav("categoryAxis")] as any;
            case "legend":
                return [{ type: powerbi.visuals.VisualShortcutType.Picker, ...id("legend", "position"), label: this.t("Prop_legend_position", "Position") },
                    { type: powerbi.visuals.VisualShortcutType.Divider }, nav("legend")] as any;
            case "background":
                return [{ type: powerbi.visuals.VisualShortcutType.Reset, relatedResetFormattingIds: [id("background", "color")] }, nav("background")] as any;
        }
        return undefined;
    }

    // ── Panel de formato ──────────────────────────────────────────────────────

    /**
     * Lo que no viaja al copiar el formato (1.1): la guía y el propio interruptor; lo que cambia la lectura de la cifra
     * (disposición, qué muestra el total, agrupación en Otros, unidades, valor de la línea constante, Compare with) y la
     * accesibilidad, que es de quien edita. Los textos y las reglas fx (con selector) no viajan nunca.
     */
    private static readonly FORMATO_FUERA = ["style.guide", "style.copyFormat", "chart.layout", "chart.totalShows", "series.maxSeries",
        "series.groupBelow", "labels.units", "referenceLines.constValue", "compare", "accessibility"];

    /** Rangos de los números que viajan: lo que se pega fuera de rango se ignora. */
    private static readonly FORMATO_RANGO: Record<string, [number, number]> = {
        "chart.gap": [0, 90], "series.borderWidth": [0, 6], "labels.pctDecimals": [0, 3], "labels.hideBelow": [0, 100],
        "totals.markerSize": [2, 16], "trend.period": [2, 24], "smallMultiples.columns": [0, 36], "smallMultiples.gap": [0, 60],
    };

    /** Lista blanca sacada del panel de formato (hecho a mano): tipo por control y rango. Fuentes: familia, tamaño y negrita. */
    private formatSpec(): EspecificacionFormato {
        const out: EspecificacionFormato = {};
        const fuera = Visual.FORMATO_FUERA;
        const put = (d: any, p: PropiedadFormato) => {
            if (!d || d.selector || fuera.indexOf(d.objectName) >= 0 || fuera.indexOf(d.objectName + "." + d.propertyName) >= 0) return;
            const r = Visual.FORMATO_RANGO[d.objectName + "." + d.propertyName];
            if (r && p.tipo === "numero") { p.min = r[0]; p.max = r[1]; }
            (out[d.objectName] = out[d.objectName] || {})[d.propertyName] = p;
        };
        for (const c of (this.getFormattingModel() as any).cards || []) for (const g of c.groups || []) for (const sl of g.slices || []) {
            const t = sl.control?.type, pr = sl.control?.properties || {};
            if (t === powerbi.visuals.FormattingComponent.FontControl) {
                if (pr.fontFamily) put(pr.fontFamily.descriptor, { tipo: "fuente" });
                if (pr.fontSize) put(pr.fontSize.descriptor, { tipo: "numero", min: 5, max: 60 });
                if (pr.bold) put(pr.bold.descriptor, { tipo: "si" });
            }
            else if (t === powerbi.visuals.FormattingComponent.ColorPicker) put(pr.descriptor, { tipo: "color" });
            else if (t === powerbi.visuals.FormattingComponent.ToggleSwitch) put(pr.descriptor, { tipo: "si" });
            else if (t === powerbi.visuals.FormattingComponent.NumUpDown) put(pr.descriptor, { tipo: "numero" });
            else if (t === powerbi.visuals.FormattingComponent.Dropdown) put(pr.descriptor, { tipo: "lista", valores: (pr.items || []).map((i: any) => String(i.value)) });
        }
        return out;
    }

    /** Panel de copiar/pegar formato: solo editando, fuera del modo formato y con interacciones. El clic persiste. */
    private renderFormatPanel(): void {
        const objs: any = this.lastDv?.metadata?.objects ?? {};
        const pedido = this.isEditing() && !this.formatMode && this.canInteract && objs?.style?.copyFormat === true;
        if (!pedido) { this.panelFormato?.el.remove(); this.panelFormato = null; return; }   // al cerrarlo se olvida lo pegado
        const objetos = () => this.lastDv?.metadata?.objects as any;
        const spec = () => this.formatSpec();
        this.panelFormato = this.panelFormato || crearPanelFormato({
            visual: "stacked-column", nombre: "Stacked Column & Bar Chart", locale: String(this.host.locale || "en-US"), spec, objetos,
            aplicar: nuevo => this.host.persistProperties(cambiosFormato(nuevo, objetos(), spec(), { style: { copyFormat: false } }) as any),
            cerrar: () => this.host.persistProperties({ merge: [{ objectName: "style", selector: null as any, properties: { copyFormat: false } }] }),
        });
        const hc = this.hc();
        this.panelFormato.colores(hc.on ? { fondo: hc.bg, texto: hc.fg, borde: hc.sel } : null);
        if (this.panelFormato.el.parentNode !== this.root) this.root.appendChild(this.panelFormato.el);
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        const s = this.s;
        const T = (k: string, fb: string) => this.t(k, fb);

        const d = (obj: string, prop: string) => ({ objectName: obj, propertyName: prop });
        const name = (obj: string, prop: string, fb: string) => T(`Prop_${obj}_${prop}`, fb);
        const num = (obj: string, prop: string, fb: string, v: number) => ({ uid: `${obj}_${prop}`, displayName: name(obj, prop, fb), control: { type: powerbi.visuals.FormattingComponent.NumUpDown, properties: { descriptor: d(obj, prop), value: v } } });
        const tog = (obj: string, prop: string, fb: string, v: boolean) => ({ uid: `${obj}_${prop}`, displayName: name(obj, prop, fb), control: { type: powerbi.visuals.FormattingComponent.ToggleSwitch, properties: { descriptor: d(obj, prop), value: v } } });
        const txt = (obj: string, prop: string, fb: string, v: string) => ({ uid: `${obj}_${prop}`, displayName: name(obj, prop, fb), control: { type: powerbi.visuals.FormattingComponent.TextInput, properties: { descriptor: d(obj, prop), value: v, placeholder: "" } } });
        const col = (obj: string, prop: string, fb: string, v: string) => ({ uid: `${obj}_${prop}`, displayName: name(obj, prop, fb),
            control: { type: powerbi.visuals.FormattingComponent.ColorPicker, properties: { descriptor: d(obj, prop), value: { value: v || "" } } } });
        const dd = (obj: string, prop: string, fb: string, v: string, items: [string, string, string][]) => {
            const list = items.map(([value, key, f]) => ({ value, displayName: T(key, f) }));
            return { uid: `${obj}_${prop}`, displayName: name(obj, prop, fb),
                control: { type: powerbi.visuals.FormattingComponent.Dropdown, properties: { descriptor: d(obj, prop), value: list.find(x => x.value === v) ?? list[0], items: list } as any } };
        };
        /** Fuente con el control de Power BI (FontPicker + tamaño en pt + negrita): norma de tipografía de la cartera. */
        const font = (obj: string, family: string, size: number, bold?: boolean,
            names: [string, string, string] = ["fontFamily", "fontSize", "bold"], label: [string, string] = ["UI_Font", "Font"]) => {
            const props: any = { fontFamily: { descriptor: d(obj, names[0]), value: family || FONT_STACK }, fontSize: { descriptor: d(obj, names[1]), value: size } };
            if (bold !== undefined) props.bold = { descriptor: d(obj, names[2]), value: bold };
            return { uid: `${obj}_${names[0]}`, displayName: T(label[0], label[1]), control: { type: powerbi.visuals.FormattingComponent.FontControl, properties: props } };
        };
        const descOf = (sl: any) => sl.control.type === powerbi.visuals.FormattingComponent.FontControl
            ? Object.keys(sl.control.properties).map(k => sl.control.properties[k].descriptor) : [sl.control.properties.descriptor];
        const card = (obj: string, fb: string, slices: any[]) => ({
            uid: `${obj}_card`, displayName: T(`Obj_${obj}`, fb), groups: [{ uid: `${obj}_g`, displayName: "", slices }],
            revertToDefaultDescriptors: ([] as any[]).concat(...slices.map(descOf)),
        });
        const seriesColors = this.series.filter(x => x.selector && !x.others).map((se, k) => ({
            uid: `series_fill_${k}`, displayName: se.name || T("Prop_series_fill", "Color"),
            control: { type: powerbi.visuals.FormattingComponent.ColorPicker, properties: {
                descriptor: { objectName: "series", propertyName: "fill", selector: se.selector }, value: { value: se.color } } },
        }));
        // fx (SPEC §6) en el color de los segmentos: la regla se evalúa por fila (selector comodín). altConstantValueSelector
        // null: el color FIJO se guarda a nivel general; sin él llegaría fila a fila y el panel no lo recordaría (memoria fx).
        const cellFx: any = col("series", "cellColor", "Segment color (fx)", s.cellColor);
        cellFx.control.properties.descriptor = { ...d("series", "cellColor"), instanceKind: powerbi.VisualEnumerationInstanceKinds.ConstantOrRule,
            selector: dataViewWildcard.createDataViewWildcardSelector(dataViewWildcard.DataViewWildcardMatchingOption.InstancesAndTotals),
            altConstantValueSelector: null };
        const tpls: [string, string, string][] = [["report", "Enum_tpl_report", "Report theme"], ["classic", "Enum_tpl_classic", "Classic"],
            ...PRO_STYLES.map(k => [k, "Enum_tpl_" + k, k.charAt(0).toUpperCase() + k.slice(1) + " (Pro)"] as [string, string, string])];

        return { cards: [
            card("style", "Style template", [dd("style", "template", "Template", s.template, tpls), tog("style", "guide", "Setup guide", s.guide),
                tog("style", "copyFormat", "Copy or paste format", this.lastDv?.metadata?.objects?.["style"]?.["copyFormat"] === true)]),
            card("chart", "Chart", [
                dd("chart", "layout", "Layout", s.layout, [["stacked", "Enum_ly_stacked", "Stacked"], ["percent", "Enum_ly_percent", "100% stacked"], ["clustered", "Enum_ly_clustered", "Clustered"]]),
                dd("chart", "orientation", "Orientation", s.orientation, [["auto", "Enum_or_auto", "Auto (dates: columns, text: bars)"], ["columns", "Enum_or_columns", "Columns"], ["bars", "Enum_or_bars", "Bars"]]),
                num("chart", "gap", "Gap between groups %", s.gap),
                dd("chart", "stackOrder", "Stack order", s.stackOrder, [["total", "Enum_so_total", "By total (largest at the base)"], ["model", "Enum_so_model", "Model order"], ["name", "Enum_so_name", "By name"],
                    ["change", "Enum_so_change", "By change in mix (Pro)"]]),
                dd("chart", "categoryOrder", "Category order", s.categoryOrder, [["axis", "Enum_co_axis", "Axis order"], ["total", "Enum_co_total", "By total"], ["name", "Enum_co_name", "By name"]]),
                dd("chart", "totalShows", "Total shows", s.totalShows, [["net", "Enum_ts_net", "Net"], ["posneg", "Enum_ts_posneg", "Positive and negative"]]),
                tog("chart", "hideZeros", "Hide zero values", s.hideZeros),
            ]),
            card("series", "Series", [
                ...seriesColors,
                cellFx,
                txt("series", "baseline", "Baseline series (Pro): name of a series", s.baseline),
                tog("series", "baselineHover", "Preview the baseline on legend hover (Pro)", s.baselineHover),
                num("series", "maxSeries", "Show at most (series with a name)", s.maxSeries),
                num("series", "groupBelow", "Group below %", s.groupBelow),
                txt("series", "othersLabel", "Others label", s.othersLabel),
                col("series", "othersColor", "Others color", s.othersColor),
                col("series", "borderColor", "Segment border color", s.borderColor),
                num("series", "borderWidth", "Segment border width", s.borderWidth),
            ]),
            card("labels", "Data labels", [
                tog("labels", "show", "Show", s.labels),
                dd("labels", "content", "Content", s.labelContent, [["auto", "Enum_lc_auto", "Auto (Stacked: value, 100%: %)"], ["value", "Enum_lc_value", "Value"],
                    ["percent", "Enum_lc_percent", "% of column"], ["both", "Enum_lc_both", "Value and %"]]),
                font("labels", s.labelFontFamily, s.labelFontSize, s.labelBold),
                col("labels", "color", "Text color (empty = automatic)", s.labelColor),
                dd("labels", "units", "Display units", s.labelUnits, [["auto", "Enum_un_auto", "Auto"], ["none", "Enum_un_none", "None"], ["thousands", "Enum_un_thousands", "Thousands"],
                    ["millions", "Enum_un_millions", "Millions"], ["billions", "Enum_un_billions", "Billions"]]),
                num("labels", "pctDecimals", "Decimals of the %", s.labelPctDecimals),
                num("labels", "hideBelow", "Hide below % of the column", s.labelHideBelow),
            ]),
            card("totals", "Totals", [
                tog("totals", "show", "Show", s.totals),
                font("totals", s.totalsFontFamily, s.totalsFontSize, s.totalsBold),
                col("totals", "color", "Text color (empty = automatic)", s.totalsColor),
                tog("totals", "clustered", "Group total in Clustered", s.totalsClustered),
                tog("totals", "markers", "Markers on the totals (Stacked)", s.markers),
                dd("totals", "markerShape", "Marker shape", s.markerShape, [["circle", "Enum_mk_circle", "Circle"], ["square", "Enum_mk_square", "Square"], ["diamond", "Enum_mk_diamond", "Diamond"]]),
                num("totals", "markerSize", "Marker size", s.markerSize),
            ]),
            card("connectors", "Series lines", [
                dd("connectors", "show", "Show", s.connShow, [["auto", "Enum_cn_auto", "Auto (100% with dates, up to 24 columns)"], ["on", "Enum_cn_on", "On"], ["off", "Enum_cn_off", "Off"]]),
                col("connectors", "color", "Line color (empty = automatic)", s.connColor),
            ]),
            card("compare", "Compare with", [
                tog("compare", "show", "Show the change in mix (Pro)", s.cmpShow),
                dd("compare", "changeShown", "Change shown", s.cmpShown, [["auto", "Enum_cs_auto", "Auto (100%: pp, Stacked: value)"], ["pp", "Enum_cs_pp", "Share (pp)"],
                    ["value", "Enum_cs_value", "Value"], ["both", "Enum_cs_both", "Both"]]),
            ]),
            card("referenceLines", "Reference lines", [
                tog("referenceLines", "constShow", "Constant line", s.refConstShow),
                // Etiqueta según el modo (Tino, 28-11): en Stacked y Clustered es un valor absoluto; en 100 %, un porcentaje.
                { ...num("referenceLines", "constValue", "Value", s.refConstValue),
                    displayName: this.mode === "percent" ? T("UI_RefValuePct", "Value (%)") : T("Prop_referenceLines_constValue", "Value") },
                txt("referenceLines", "constLabel", "Label", s.refConstLabel),
                tog("referenceLines", "meanShow", "Average of the totals (Stacked)", s.refMeanShow),
                col("referenceLines", "color", "Line color (empty = automatic)", s.refColor),
            ]),
            card("trend", "Trend line", [
                tog("trend", "show", "Trend of the totals (Stacked)", s.trendShow),
                dd("trend", "type", "Type", s.trendType, [["linear", "Enum_tr_linear", "Linear"], ["moving", "Enum_tr_moving", "Moving average"]]),
                num("trend", "period", "Moving average: columns", s.trendPeriod),
                col("trend", "color", "Line color (empty = automatic)", s.trendColor),
            ]),
            card("valueAxis", "Value axis", [
                tog("valueAxis", "show", "Show", s.valueAxis),
                font("valueAxis", s.valueAxisFontFamily, s.valueAxisFontSize, s.valueAxisBold),
                col("valueAxis", "color", "Text color", s.valueAxisColor),
                tog("valueAxis", "gridlines", "Gridlines", s.gridlines),
                tog("valueAxis", "showTitle", "Axis title", s.valueAxisTitle),
                txt("valueAxis", "titleText", "Title text (empty = automatic)", s.valueAxisTitleText),
            ]),
            card("categoryAxis", "Category axis", [
                tog("categoryAxis", "show", "Show", s.catAxis),
                font("categoryAxis", s.catAxisFontFamily, s.catAxisFontSize, s.catAxisBold),
                col("categoryAxis", "color", "Text color", s.catAxisColor),
                tog("categoryAxis", "showTitle", "Axis title", s.catAxisTitle),
                txt("categoryAxis", "titleText", "Title text (empty = automatic)", s.catAxisTitleText),
            ]),
            card("legend", "Legend", [
                tog("legend", "show", "Show", s.legend),
                // Leyenda o etiquetas al final: la fuente, el tamaño, la negrita y el color de esta tarjeta valen para las dos.
                dd("legend", "seriesAs", "Show series as", s.slPos, [["legend", "Enum_sl_legend", "Legend"], ["end", "Enum_sl_end", "Labels at the end"],
                    ["both", "Enum_sl_both", "Both"], ["auto", "Enum_sl_auto", "Auto (end labels when there is room)"]]),
                dd("legend", "position", "Position", s.legendPos, [["top", "Enum_lg_top", "Top"], ["bottom", "Enum_lg_bottom", "Bottom"], ["right", "Enum_lg_right", "Right"]]),
                tog("legend", "endPercent", "End labels: % of the column", s.slPercent),
                font("legend", s.legendFontFamily, s.legendFontSize, s.legendBold),
                col("legend", "color", "Text color", s.legendColor),
            ]),
            card("smallMultiples", "Small multiples", [
                num("smallMultiples", "columns", "Columns (0 = automatic)", s.smCols),
                num("smallMultiples", "gap", "Space between panels", s.smGap),
                // Título del panel: FontControl con los nombres internos de siempre (titleSize, titleBold) + titleFontFamily.
                font("smallMultiples", s.smTitleFontFamily, s.smTitleSize, s.smTitleBold, ["titleFontFamily", "titleSize", "titleBold"], ["Prop_smallMultiples_titleFontFamily", "Title font"]),
                col("smallMultiples", "titleColor", "Title color", s.smTitleColor),
                dd("smallMultiples", "titleAlign", "Title alignment", s.smTitleAlign, [["left", "Enum_al_left", "Left"], ["center", "Enum_al_center", "Center"]]),
                col("smallMultiples", "background", "Panel background", s.smBackground),
                tog("smallMultiples", "border", "Panel border", s.smBorder),
                col("smallMultiples", "borderColor", "Panel border color", s.smBorderColor),
            ]),
            card("accessibility", "Accessibility", [
                dd("accessibility", "highContrast", "High contrast", s.hcMode, [["auto", "Enum_hc_auto", "Automatic (Windows setting)"], ["on", "Enum_hc_on", "On"]]),
                tog("accessibility", "patterns", "Pattern on Others", s.patterns),
                tog("accessibility", "dataPatterns", "Patterns on series (tell them apart without color)", s.dataPatterns),
                col("accessibility", "focusColor", "Keyboard focus color", s.a11yFocusColor),
                num("accessibility", "focusWidth", "Keyboard focus width", s.a11yFocusWidth),
                num("accessibility", "minTextSize", "Minimum text size", s.minTextSize),
            ]),
            card("background", "Background", [col("background", "color", "Color", s.background)]),
        ] } as any;
    }
}
