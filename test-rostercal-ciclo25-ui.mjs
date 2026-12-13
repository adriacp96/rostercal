// Ciclo 25 — interfaz: la vista Magic es LA vista principal siempre
// (ciclo 25) con el diseño de la v2 restaurado, y el plan B si el texto
// no llega. Cubre lo que la suite del ciclo 24 no cubría:
//   - apertura directa sin ?magic (Magic visible + cómo funciona + blur)
//   - pegado manual dentro de la tarjeta (plan B del bookmarklet)
//   - feedback de exportar estilo v2 (verde + "¡Exportado!", 2,4 s)
//   - fallback de 2 s: sin ROSTER_DATA la tarjeta se muestra igual
//   - revisar/volver desde la apertura directa (blur y cómo funciona)
//   - el diseño v2 en el HTML/CSS (sheet de cristal, instrumento,
//     bento de 6, keyframes) y la ausencia de la vista vieja
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseRoster } from "/home/hatch/workspace/rostercal-mejorado/app.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const DIR = "/home/hatch/workspace/rostercal-mejorado";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROSTER = readFileSync(`${DIR}/test-roster-dic2026.txt`, "utf8");

// --- DOM mínimo con seguimiento de clases y listeners (igual que ciclo 24) ---
function makeEl(tag, id) {
  const listeners = {};
  const classes = new Set();
  const el = {
    tag, id: id || "", children: [], listeners, classes,
    value: "", textContent: "", hidden: false, disabled: false,
    checked: false, type: "", className: "",
    addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
    dispatch(ev, eventObj) { (listeners[ev] || []).forEach((fn) => fn(eventObj || { target: el })); },
    appendChild(c) { this.children.push(c); return c; },
    setAttribute() {}, focus() {}, select() {}, click() {}, remove() {},
    classList: {
      add(...cs) { cs.forEach((c) => classes.add(c)); },
      remove(...cs) { cs.forEach((c) => classes.delete(c)); },
      toggle(c, f) { if (f === undefined ? !classes.has(c) : f) classes.add(c); else classes.delete(c); },
      contains(c) { return classes.has(c); },
    },
    scrollIntoView() {},
  };
  let _html = "";
  Object.defineProperty(el, "innerHTML", {
    get: () => _html,
    set: (v) => { _html = v; if (v === "") el.children = []; },
  });
  return el;
}

function setupStubs({ search, embedded }) {
  const byId = {};
  const tbody = makeEl("tbody");
  const docListeners = {};
  const winListeners = {};
  const posted = [];
  const shareCalls = [];
  const documentStub = {
    getElementById: (id) => (byId[id] ||= makeEl("div", id)),
    querySelector: (sel) => (sel === "#preview tbody" ? tbody : makeEl("div")),
    createElement: (tag) => makeEl(tag),
    addEventListener(ev, fn) { (docListeners[ev] ||= []).push(fn); },
    body: makeEl("body"),
    documentElement: makeEl("html"),
  };
  const windowStub = {
    listeners: winListeners,
    addEventListener(ev, fn) { (winListeners[ev] ||= []).push(fn); },
    dispatch(ev, eventObj) { (winListeners[ev] || []).forEach((fn) => fn(eventObj)); },
    parent: { postMessage: (msg, origin) => posted.push({ msg, origin }) },
  };
  windowStub.self = windowStub;
  windowStub.top = embedded ? {} : windowStub;
  globalThis.document = documentStub;
  globalThis.window = windowStub;
  Object.defineProperty(globalThis, "location", { value: { search }, configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: {
      clipboard: { readText: async () => "", writeText: async () => {} },
      canShare: () => true,
      share: async (data) => { shareCalls.push(data); },
    },
    configurable: true,
  });
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  globalThis.URL = { createObjectURL: () => "blob:fake", revokeObjectURL() {} };
  // Estado inicial del HTML real (ciclo 25): la estándar oculta, la Magic
  // visible; Volver, cómo funciona y pegado manual ocultos.
  documentStub.getElementById("standard-ui-view").hidden = true;
  documentStub.getElementById("btn-back-magic").hidden = true;
  documentStub.getElementById("resultCard").hidden = true;
  documentStub.getElementById("magic-howto").hidden = true;
  documentStub.getElementById("magic-manual-box").hidden = true;
  // El botón de exportar lleva disabled en el HTML hasta que hay datos.
  documentStub.getElementById("magic-btn-export").disabled = true;
  return { byId, tbody, docListeners, winListeners, posted, shareCalls, documentStub, windowStub };
}
const fireDomReady = (ctx) => (ctx.docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());
const postedTypes = (ctx) => ctx.posted.map((p) => p.msg.type);
const countType = (ctx, t) => postedTypes(ctx).filter((x) => x === t).length;

const parsed = parseRoster(ROSTER, { defaultYear: 2026, defaultMonth: 11 });
const expFlights = parsed.events.filter((e) => e.kind === "flight");
const expLayovers = parsed.events.filter((e) => e.kind === "layover");
const expTurnarounds = parsed.events.filter((e) => e.kind === "turnaround");
const expOff = parsed.events.filter((e) => e.category === "off" && e.isAllDay);
let expMs = 0;
for (const f of expFlights) if (f.startUtc && f.endUtc) expMs += f.endUtc - f.startUtc;
const expHours = Math.floor(expMs / 3600000);
const expDests = [];
for (const f of expFlights) if (f.destination && f.destination !== "DXB" && !expDests.includes(f.destination)) expDests.push(f.destination);

// ============ FASE A: apertura directa sin ?magic (la vista principal) ============
const ctx = setupStubs({ search: "", embedded: false });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c25direct");
fireDomReady(ctx);
await sleep(30);
ctx.byId["opt-layover"] = ctx.documentStub.getElementById("opt-layover");
ctx.byId["opt-layover"].checked = true;
check("Directa: vista Magic visible sin ?magic", ctx.byId["magic-mode-view"].hidden === false);
check("Directa: vista estándar oculta (era la web de pruebas)", ctx.byId["standard-ui-view"].hidden === true);
check("Directa: vista marcada lista", ctx.byId["magic-mode-view"].classes.has("magic-ready"));
check("Directa: cómo funciona visible", ctx.byId["magic-howto"].hidden === false);
check("Directa: fondo blur propio visible", ctx.byId["magic-bg-blur"].hidden === false);
check("Directa: sin mensajes al padre", ctx.posted.length === 0);
check("Directa: export desactivado sin datos", ctx.byId["magic-btn-export"].disabled === true);

// ============ FASE B: plan B manual (pegar a mano en la tarjeta) ============
check("Manual: caja oculta al inicio", ctx.byId["magic-manual-box"].hidden === true);
ctx.byId["magic-btn-manual"].dispatch("click");
check("Manual: el enlace muestra la caja", ctx.byId["magic-manual-box"].hidden === false);
ctx.byId["magic-btn-manual-go"].dispatch("click");
check("Manual: vacío avisa en el subtítulo", ctx.byId["magic-subtitle"].textContent === "Pega primero el texto del roster.", ctx.byId["magic-subtitle"].textContent);
ctx.byId["magic-manual-input"].value = ROSTER;
ctx.byId["magic-btn-manual-go"].dispatch("click");
await sleep(50);
check("Manual: la caja se cierra tras pegar", ctx.byId["magic-manual-box"].hidden === true);
check("Manual: cómo funciona se oculta al llegar datos", ctx.byId["magic-howto"].hidden === true);
check("Manual: 24 eventos en la vista previa", ctx.tbody.children.length === 24, `filas=${ctx.tbody.children.length}`);
check("Manual: stat vuelos 6", ctx.byId["stat-flights"].textContent === "6", ctx.byId["stat-flights"].textContent);
check("Manual: stat horas", ctx.byId["stat-hours"].textContent === `${expHours}h`, ctx.byId["stat-hours"].textContent);
check("Manual: stat layovers aparte", ctx.byId["stat-layovers"].textContent === String(expLayovers.length), ctx.byId["stat-layovers"].textContent);
check("Manual: stat turnarounds aparte", ctx.byId["stat-turnarounds"].textContent === String(expTurnarounds.length), ctx.byId["stat-turnarounds"].textContent);
check("Manual: stat libres", ctx.byId["stat-off"].textContent === String(expOff.length), ctx.byId["stat-off"].textContent);
check("Manual: stat eventos 24", ctx.byId["stat-events"].textContent === "24", ctx.byId["stat-events"].textContent);
check("Manual: destino LAX / Los Ángeles", ctx.byId["magic-dest-code"].textContent === "LAX" && ctx.byId["magic-dest-city"].textContent === "Los Ángeles", `${ctx.byId["magic-dest-code"].textContent} ${ctx.byId["magic-dest-city"].textContent}`);
check("Manual: resumen de destinos", ctx.byId["magic-route-summary"].textContent === `${expDests.length} destinos · ${expDests.slice(0, 3).join(" · ")}`, ctx.byId["magic-route-summary"].textContent);
check("Manual: export activado", ctx.byId["magic-btn-export"].disabled === false);
check("Manual: .ics con EK185", ctx.byId["icsOut"].value.includes("EK185"));

// ============ FASE C: feedback de exportar estilo v2 ============
ctx.byId["magic-btn-export"].dispatch("click");
await sleep(50);
check("Export: se comparte 1 archivo", ctx.shareCalls.length === 1, `share=${ctx.shareCalls.length}`);
check("Export: nombre Emirates-Roster-2026-12.ics", ctx.shareCalls[0]?.files?.[0]?.name === "Emirates-Roster-2026-12.ics", ctx.shareCalls[0]?.files?.[0]?.name);
check("Export: etiqueta ¡Exportado al calendario!", ctx.byId["magic-export-label"].textContent === "¡Exportado al calendario!", ctx.byId["magic-export-label"].textContent);
check("Export: botón en verde (is-exported)", ctx.byId["magic-btn-export"].classes.has("is-exported"));
check("Export: icono cambia a check", ctx.byId["magic-export-icon"].innerHTML.includes("M20 6 9 17l-5-5"), ctx.byId["magic-export-icon"].innerHTML);
await sleep(2500);
check("Export: la etiqueta vuelve a los 2,4 s", ctx.byId["magic-export-label"].textContent === "Importar al calendario", ctx.byId["magic-export-label"].textContent);
check("Export: el verde se quita a los 2,4 s", !ctx.byId["magic-btn-export"].classes.has("is-exported"));
check("Export: el icono vuelve a descargar", ctx.byId["magic-export-icon"].innerHTML.includes("M12 3v12"), ctx.byId["magic-export-icon"].innerHTML);

// ============ FASE D: revisar/volver desde la apertura directa ============
ctx.byId["magic-btn-review"].dispatch("click");
check("Revisar directa: estándar visible", ctx.byId["standard-ui-view"].hidden === false);
check("Revisar directa: Magic oculta", ctx.byId["magic-mode-view"].hidden === true);
check("Revisar directa: Volver visible", ctx.byId["btn-back-magic"].hidden === false);
check("Revisar directa: fondo blur oculto", ctx.byId["magic-bg-blur"].hidden === true);
check("Revisar directa: sin fondo de iframe (no embebido)", !ctx.documentStub.body.classes.has("magic-review-embedded"));
ctx.byId["btn-back-magic"].dispatch("click");
check("Volver directa: Magic visible", ctx.byId["magic-mode-view"].hidden === false);
check("Volver directa: estándar oculta", ctx.byId["standard-ui-view"].hidden === true);
check("Volver directa: blur propio vuelve", ctx.byId["magic-bg-blur"].hidden === false);
check("Volver directa: cómo funciona sigue oculto (ya hay datos)", ctx.byId["magic-howto"].hidden === true);

// ============ FASE E: embebido ?magic=true (protocolo intacto) ============
const ctxE = setupStubs({ search: "?magic=true", embedded: true });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c25embed");
fireDomReady(ctxE);
ctxE.byId["opt-layover"] = ctxE.documentStub.getElementById("opt-layover");
ctxE.byId["opt-layover"].checked = true;
check("Embebido: BOOTED al cargar", countType(ctxE, "ROSTERCAL_BOOTED") === 1, JSON.stringify(postedTypes(ctxE)));
check("Embebido: cómo funciona oculto (flujo por marcador)", ctxE.byId["magic-howto"].hidden === true);
check("Embebido: blur oculto (lo pone el host)", ctxE.byId["magic-bg-blur"].hidden === true);
ctxE.windowStub.dispatch("message", { data: { type: "ROSTER_DATA", text: ROSTER } });
await sleep(50);
check("Embebido: MAGIC_READY tras ROSTER_DATA", countType(ctxE, "ROSTERCAL_MAGIC_READY") === 1, JSON.stringify(postedTypes(ctxE)));
check("Embebido: stats tras ROSTER_DATA", ctxE.byId["stat-flights"].textContent === "6" && ctxE.byId["stat-events"].textContent === "24");
ctxE.windowStub.dispatch("keydown", { key: "Escape" });
check("Embebido: Escape → CLOSE", countType(ctxE, "ROSTERCAL_CLOSE") === 1);
const before = countType(ctxE, "ROSTERCAL_CLOSE");
ctxE.byId["magic-mode-view"].listeners["click"][0]({ target: ctxE.byId["magic-mode-view"] });
check("Embebido: clic fuera → CLOSE", countType(ctxE, "ROSTERCAL_CLOSE") === before + 1);
ctxE.byId["magic-btn-review"].dispatch("click");
check("Embebido: revisar pone fondo sólido", ctxE.documentStub.body.classes.has("magic-review-embedded"));
ctxE.byId["btn-back-magic"].dispatch("click");
check("Embebido: volver quita el fondo sólido", !ctxE.documentStub.body.classes.has("magic-review-embedded"));
check("Embebido: volver muestra Magic", ctxE.byId["magic-mode-view"].hidden === false);

// ============ FASE F: embebido SIN datos (fallback de 2 s) ============
const ctxF = setupStubs({ search: "?magic=true", embedded: true });
await import(pathToFileURL(`${DIR}/ui.js`).href + "?c25embed-nodata");
fireDomReady(ctxF);
ctxF.byId["opt-layover"] = ctxF.documentStub.getElementById("opt-layover");
ctxF.byId["opt-layover"].checked = true;
check("Sin datos: BOOTED al cargar", countType(ctxF, "ROSTERCAL_BOOTED") === 1);
check("Sin datos: sin READY antes del fallback", countType(ctxF, "ROSTERCAL_MAGIC_READY") === 0);
check("Sin datos: tarjeta aún sin magic-ready", !ctxF.byId["magic-mode-view"].classes.has("magic-ready"));
await sleep(2100);
check("Sin datos: a los 2 s la tarjeta se muestra igual", ctxF.byId["magic-mode-view"].classes.has("magic-ready"));
check("Sin datos: el fallback es solo visual, no avisa READY", countType(ctxF, "ROSTERCAL_MAGIC_READY") === 0, JSON.stringify(postedTypes(ctxF)));
check("Sin datos: el plan B manual está disponible", typeof ctxF.byId["magic-btn-manual"].listeners["click"]?.[0] === "function");
ctxF.documentStub.getElementById("magic-manual-input").value = ROSTER;
ctxF.byId["magic-btn-manual-go"].dispatch("click");
await sleep(50);
check("Sin datos: el pegado manual avisa READY una vez", countType(ctxF, "ROSTERCAL_MAGIC_READY") === 1, JSON.stringify(postedTypes(ctxF)));
check("Sin datos: el pegado manual parsea (24 eventos)", ctxF.tbody.children.length === 24, `filas=${ctxF.tbody.children.length}`);

// ============ FASE G: el diseño v2 en el HTML/CSS (ciclo 25) ============
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("HTML: #magic-mode-view con el diseño v2", html.includes('id="magic-mode-view"') && html.includes('class="magic-sheet"') && html.includes('aviation-instrument') && html.includes('class="magic-stats-grid"') && html.includes('class="magic-body-grid"'));
check("HTML: instrumento de vuelo SVG (arco, estela, avión)", html.includes('class="magic-flight-svg"') && html.includes('class="flight-contrail"') && html.includes('class="flight-aircraft"') && html.includes('class="radar-ring"'));
check("HTML: barra de estado + waypoints + título Roster Ready", html.includes('id="magic-status-label"') && html.includes('id="magic-month-title"') && html.includes('id="magic-origin-code"') && html.includes('id="magic-dest-code"') && html.includes("Roster Ready"));
check("HTML: bento de 6 estadísticas", html.includes('id="stat-flights"') && html.includes('id="stat-hours"') && html.includes('id="stat-layovers"') && html.includes('id="stat-turnarounds"') && html.includes('id="stat-off"') && html.includes('id="stat-events"'));
check("HTML: botones exportar + revisar + etiqueta 100% en tu teléfono", html.includes('id="magic-btn-export"') && html.includes('id="magic-export-label"') && html.includes('id="magic-export-icon"') && html.includes('id="magic-btn-review"') && html.includes("100% en tu teléfono"));
check("HTML: cómo funciona con rostercal.click y 3 pasos", html.includes('id="magic-howto"') && html.includes("https://rostercal.click") && html.includes("Instala el marcador") && html.includes("Print/email") && html.includes("Toca el marcador"));
check("HTML: plan B manual dentro de la tarjeta", html.includes('id="magic-btn-manual"') && html.includes("¿No llegó el roster? Pégalo a mano") && html.includes('id="magic-manual-input"') && html.includes('id="magic-btn-manual-go"'));
check("HTML: subtítulo inicial Esperando tu roster", html.includes("Esperando tu roster"));
check("HTML: sin la vista Magic vieja ni #magic-status", !html.includes('id="magic-view"') && !html.includes('id="magic-status"'));
check("HTML: guard anti-flash incondicional (siempre Magic)", html.includes("is-magic-mode") && html.includes("magic-transparent"));
check("HTML: pie v3.24", html.includes("RosterCal v3.24"));
const css = readFileSync(`${DIR}/styles.css`, "utf8");
check("CSS: sheet de cristal + instrumento + bento", css.includes(".magic-sheet") && css.includes(".aviation-instrument") && css.includes(".magic-stats-grid") && css.includes(".magic-status-pill") && css.includes(".magic-waypoint-bar"));
check("CSS: keyframes del instrumento (scan, estela, radar, strobe)", css.includes("@keyframes cockpitScan") && css.includes("@keyframes contrailGlide") && css.includes("@keyframes waypointRipple") && css.includes("@keyframes strobeBlink") && css.includes("@keyframes beaconPulse"));
check("CSS: fondo blur + export verde + apaisado + movimiento reducido", css.includes("#magic-bg-blur") && css.includes(".magic-primary-btn.is-exported") && css.includes("orientation: landscape") && css.includes("prefers-reduced-motion") && css.includes("prefers-reduced-transparency"));
check("CSS: sin reglas de la vista vieja", !css.includes("#magic-view") && !css.includes(".magic-card"));
const uiSrc = readFileSync(`${DIR}/ui.js`, "utf8");
check("ui.js: fallback de 2 s y feedback de 2,4 s como constantes", uiSrc.includes("MAGIC_READY_FALLBACK_MS = 2000") && uiSrc.includes("MAGIC_EXPORT_FEEDBACK_MS = 2400"));
check("ui.js: sin URLs externas ni supabase", !uiSrc.includes("supabase") && !/https?:\/\//.test(uiSrc));

console.log(failures === 0 ? "TODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 25) PASAN" : `${failures} FALLOS EN LA INTERFAZ (CICLO 25)`);
process.exit(failures === 0 ? 0 : 1);
