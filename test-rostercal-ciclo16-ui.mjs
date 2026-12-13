// Ciclo 16 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar un vuelo CANCELLED lo importaba como un vuelo normal, sin
//     ningún aviso. Ahora sale en su propia caja gris y no bloquea el
//     resto del mes.
//  2) Pegar "08:15 GST" / "12:50 CET" perdía el vuelo entero.
//  3) Pegar "13/12 EK185..." se rechazaba como "sin fechas".
//  4) Pegar la ruta primero ("DXB-BCN 08:15-12:50 EK185") se perdía.
//  5) Pegar "13-Dec-26 - EK185 - DXB 08:15 - BCN 12:50" se perdía.
//  6) Pegar "DELAYED 09:30" importaba las horas viejas en silencio.
//  7) Versión v3.26 en pie, caché del service worker, PRODID del .ics,
//     archivos del service worker y manifest.
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const DIR = "/home/hatch/workspace/rostercal-mejorado";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- DOM mínimo (igual que en test-rostercal-ciclo15-ui.mjs) ---
function makeEl(tag, id) {
  const listeners = {};
  const el = {
    tag, id: id || "", children: [], listeners,
    value: "", textContent: "", hidden: false, disabled: false,
    checked: false, type: "", className: "",
    addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
    dispatch(ev) { (listeners[ev] || []).forEach((fn) => fn({ target: el })); },
    appendChild(c) { this.children.push(c); return c; },
    setAttribute() {}, focus() {}, select() {}, click() {}, remove() {},
    classList: { add() {}, remove() {}, toggle() {} },
    scrollIntoView() {},
  };
  let _html = "";
  Object.defineProperty(el, "innerHTML", {
    get: () => _html,
    set: (v) => { _html = v; if (v === "") el.children = []; },
  });
  return el;
}
const byId = {};
const tbody = makeEl("tbody");
const docListeners = {};
const documentStub = {
  getElementById: (id) => (byId[id] ||= makeEl("div", id)),
  querySelector: (sel) => (sel === "#preview tbody" ? tbody : makeEl("div")),
  createElement: (tag) => makeEl(tag),
  addEventListener(ev, fn) { (docListeners[ev] ||= []).push(fn); },
  body: makeEl("body"),
};
globalThis.document = documentStub;
globalThis.window = { addEventListener() {} };

let clipboardText = "";
Object.defineProperty(globalThis, "navigator", {
  value: {
    clipboard: { readText: async () => clipboardText, writeText: async () => {} },
    canShare: () => true,
    share: async () => {},
  },
  configurable: true,
});
Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true });
globalThis.URL = {
  createObjectURL: () => "blob:fake",
  revokeObjectURL() {},
};

await import(pathToFileURL(`${DIR}/ui.js`).href);
(docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());
byId["opt-layover"] = documentStub.getElementById("opt-layover");
byId["opt-layover"].checked = true;

async function paste(text) {
  clipboardText = text;
  byId["btn-paste"].dispatch("click");
  await sleep(30);
}

// 1) Pegar un vuelo cancelado junto a uno válido: la caja de cancelados
// aparece, el vuelo válido se importa y el botón Importar sigue activo.
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED\n14-Dec-26 EK186 BCN 15:30 DXB 01:00");
check("Pegar CANCELLED + válido: 1 de 1 eventos incluidos", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar CANCELLED + válido: caja de cancelados con EK185", byId["warnings"].innerHTML.includes("cancelados (1)") && byId["warnings"].innerHTML.includes("EK185"), byId["warnings"].innerHTML);
check("Pegar CANCELLED + válido: la caja dice que no se importan", byId["warnings"].innerHTML.includes("no se importan"), byId["warnings"].innerHTML);
check("Pegar CANCELLED + válido: no sale en Sin interpretar", !byId["warnings"].innerHTML.includes("Sin interpretar"), byId["warnings"].innerHTML);
check("Pegar CANCELLED + válido: Importar activado", byId["btn-import"].disabled === false);

// 2) Pegar SOLO un vuelo cancelado: 0 eventos, caja de cancelados, el
// día no queda como "sin asignación" y no hay caja de errores.
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED");
check("Pegar solo CANCELLED: 0 de 0 eventos incluidos", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar solo CANCELLED: caja de cancelados con EK185", byId["warnings"].innerHTML.includes("cancelados (1)") && byId["warnings"].innerHTML.includes("EK185"), byId["warnings"].innerHTML);
check("Pegar solo CANCELLED: sin caja de Sin interpretar", !byId["warnings"].innerHTML.includes("Sin interpretar"), byId["warnings"].innerHTML);
check("Pegar solo CANCELLED: Importar desactivado (no hay nada que importar)", byId["btn-import"].disabled === true);

// 3) Pegar "CANCELLED EK185" antes del vuelo: también se cancela.
await paste("13-Dec-26 CANCELLED EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00");
check("Pegar CANCELLED antes: 1 de 1 eventos y caja de cancelados", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos") && byId["warnings"].innerHTML.includes("cancelados (1)"), byId["warnings"].innerHTML);

// 4) Pegar con sufijo de zona, fecha numérica, ruta primero y guiones.
await paste("13-Dec-26 EK185 DXB 08:15 GST BCN 12:50 CET");
check("Pegar GST/CET: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar GST/CET: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
await paste("13/12 EK185 DXB 08:15 BCN 12:50");
check("Pegar 13/12: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
await paste("13-Dec-26 DXB-BCN 08:15-12:50 EK185");
check("Pegar ruta primero: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
await paste("13-Dec-26 - EK185 - DXB 08:15 - BCN 12:50");
check("Pegar con guiones: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);

// 5) Pegar DELAYED: se importa y sale el aviso en ámbar.
await paste("13-Dec-26 EK185 DXB 08:15 BCN 12:50 DELAYED 09:30");
check("Pegar DELAYED: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar DELAYED: aviso de retraso en ámbar", byId["warnings"].innerHTML.includes("DELAYED") && byId["warnings"].innerHTML.includes("verifica la hora real de salida"), byId["warnings"].innerHTML);
check("Pegar DELAYED: Importar activado", byId["btn-import"].disabled === false);

// 6) La pista de index.html menciona los formatos nuevos.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona 13/12", html.includes("13/12"));
check("index.html: la pista menciona el sufijo de zona (08:15 GST)", html.includes("08:15 GST"));
check("index.html: la pista menciona la ruta con el número al final", html.includes("DXB-BCN 08:15-12:50 EK185"));
check("index.html: la pista dice que los cancelados no se importan", html.includes("cancelados no se importan"));
check("index.html: el consejo dice que los cancelados no se importan", html.includes("Un vuelo cancelado <strong>no se importa</strong>"));

// 7) La interfaz v3.26: versión y archivos sin URLs externas
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html pie v3.26", html.includes("RosterCal v3.26"));
check("sw.js versión de caché v3.26", sw.includes("rostercal-v3.26"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js", "styles.css"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.26", ics.includes("PRODID:-//RosterCal v3.26//"));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);

// 8) Todos los archivos que cachea el service worker existen.
{
  const assets = [...sw.matchAll(/"\.\/([^\"]+)"/g)].map((m) => m[1]);
  const missing = assets.filter((a) => !existsSync(`${DIR}/${a}`));
  check("sw.js: todos sus archivos existen en disco", assets.length > 0 && missing.length === 0, `assets=${assets.length} faltan=${missing.join(",")}`);
}

// 9) Todos los IDs que usa ui.js existen en index.html.
{
  const ui = readFileSync(`${DIR}/ui.js`, "utf8");
  const ids = [...new Set([...ui.matchAll(/\$\("([A-Za-z0-9-]+)"\)/g)].map((m) => m[1]))];
  const missing = ids.filter((id) => !html.includes(`id="${id}"`));
  check("ui.js: todos sus IDs existen en index.html", ids.length > 0 && missing.length === 0, `ids=${ids.length} faltan=${missing.join(",")}`);
}

// 10) El manifest es válido y trae los iconos para iPhone.
{
  const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8"));
  const sizes = (manifest.icons || []).map((i) => i.sizes);
  check("manifest.json válido con iconos 180/192/512", sizes.includes("180x180") && sizes.includes("192x192") && sizes.includes("512x512"), JSON.stringify(sizes));
  check("manifest.json: start_url es index.html", manifest.start_url === "./index.html", manifest.start_url);
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 16) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
