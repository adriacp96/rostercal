// Ciclo 12 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar el correo con Departure/Arrival y ciudad entre paréntesis
//     perdía el vuelo y el día salía como código "DUBAI" no reconocido.
//  2) Pegar el detalle Trip multilínea ("Trip 6185 / DXB-BCN / EK185 /
//     Departure: 13 Dec 2026, 08:15 / Arrival: 13 Dec 2026, 12:50 /
//     Report: 06:45") perdía el vuelo en silencio (día "sin asignación").
//  3) Pegar el correo en lenguaje natural ("Your flight EK185 from
//     Dubai to Barcelona departs 13 December 2026 at 08:15...") perdía
//     el vuelo en silencio. Ahora avisa "parece un vuelo" y el botón
//     Importar queda desactivado (0 eventos incluidos).
//  4) Pegar la ruta con Dep/Arr y Report en una línea duplicaba el vuelo
//     y el evento empezaba en la salida en vez de en el report.
//  5) La pista de index.html ya menciona Departure/Arrival, Dep/Arr y
//     la ciudad entre paréntesis.
//  6) Versión v3.11 en pie, caché del service worker, PRODID del .ics,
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

// --- DOM mínimo (igual que en test-rostercal-ciclo10-ui.mjs) ---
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

// Portapapeles simulado: el texto cambia por prueba.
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

// 1) Pegar el correo con Departure/Arrival y ciudad entre paréntesis:
//    antes el vuelo se perdía y el día salía como código "DUBAI".
await paste("Your flight EK185\nDeparture: 13 Dec 2026, 08:15 Dubai (DXB)\nArrival: 13 Dec 2026, 12:50 Barcelona (BCN)\nReport: 06:45");
check("Pegar correo Departure/Arrival: 1 evento incluido, 1 vuelo", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos") && byId["summary"].innerHTML.includes("1 vuelos"), byId["summary"].innerHTML);
check("Pegar correo Departure/Arrival: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
check("Pegar correo Departure/Arrival: Importar activado", byId["btn-import"].disabled === false);

// 2) Pegar el detalle Trip multilínea: antes se perdía en silencio.
await paste("Trip 6185\nDXB-BCN\nEK185\nDeparture: 13 Dec 2026, 08:15\nArrival: 13 Dec 2026, 12:50\nReport: 06:45");
check("Pegar Trip multilínea: 1 evento incluido, 1 vuelo", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos") && byId["summary"].innerHTML.includes("1 vuelos"), byId["summary"].innerHTML);
check("Pegar Trip multilínea: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
check("Pegar Trip multilínea: Importar activado", byId["btn-import"].disabled === false);

// 3) Pegar el correo en lenguaje natural: avisa y no importa nada.
await paste("Your flight EK185 from Dubai to Barcelona departs 13 December 2026 at 08:15 and arrives at 12:50.");
check("Pegar correo natural: 0 eventos incluidos", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar correo natural: el aviso dice que parece un vuelo", byId["warnings"].innerHTML.includes("parece un vuelo"), byId["warnings"].innerHTML);
check("Pegar correo natural: Importar desactivado", byId["btn-import"].disabled === true);

// 4) Pegar la ruta con Dep/Arr y Report en una línea: 1 vuelo, sin duplicado.
await paste("EK185 | DXB-BCN | 13 Dec 2026 | Dep 08:15 | Arr 12:50 | Report 06:45");
check("Pegar ruta+Dep/Arr: 1 evento incluido, 1 vuelo", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos") && byId["summary"].innerHTML.includes("1 vuelos"), byId["summary"].innerHTML);
check("Pegar ruta+Dep/Arr: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
check("Pegar ruta+Dep/Arr: Importar activado", byId["btn-import"].disabled === false);

// 5) Pegar un código nuevo con dos horas sueltas (CBT 08:00 12:00).
await paste("16 Dec 2026 CBT 08:00 12:00");
check("Pegar CBT con horas sueltas: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar CBT con horas sueltas: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);

// 6) Pegar la cabecera Print + vuelo: la cabecera no se adjunta como vuelo.
await paste("Date Type Rep. time Departure Flight No. Station Time Arrival Station Time Dur. Duty End\n13-Dec-26 EK185 DXB 08:15 BCN 12:50");
check("Pegar cabecera Print + vuelo: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar cabecera Print + vuelo: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);

// 7) La pista de index.html menciona los formatos nuevos.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona Departure/Arrival", html.includes("Departure/Arrival"));
check("index.html: la pista menciona Dep/Arr", html.includes("Dep/Arr"));
check("index.html: la pista menciona la ciudad entre paréntesis", html.includes("Dubai (DXB) 08:15"));

// 8) La interfaz v3.11: versión y archivos sin URLs externas
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html pie v3.27", html.includes("RosterCal v3.27"));
check("sw.js versión de caché v3.27", sw.includes("rostercal-v3.27"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js", "styles.css"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.27", ics.includes("PRODID:-//RosterCal v3.27//"));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);

// 9) Todos los archivos que cachea el service worker existen.
{
  const assets = [...sw.matchAll(/"\.\/([^\"]+)"/g)].map((m) => m[1]);
  const missing = assets.filter((a) => !existsSync(`${DIR}/${a}`));
  check("sw.js: todos sus archivos existen en disco", assets.length > 0 && missing.length === 0, `assets=${assets.length} faltan=${missing.join(",")}`);
}

// 10) Todos los IDs que usa ui.js existen en index.html.
{
  const ui = readFileSync(`${DIR}/ui.js`, "utf8");
  const ids = [...new Set([...ui.matchAll(/\$\("([A-Za-z0-9-]+)"\)/g)].map((m) => m[1]))];
  const missing = ids.filter((id) => !html.includes(`id="${id}"`));
  check("ui.js: todos sus IDs existen en index.html", ids.length > 0 && missing.length === 0, `ids=${ids.length} faltan=${missing.join(",")}`);
}

// 11) El manifest es válido y trae los iconos para iPhone.
{
  const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8"));
  const sizes = (manifest.icons || []).map((i) => i.sizes);
  check("manifest.json válido con iconos 180/192/512", sizes.includes("180x180") && sizes.includes("192x192") && sizes.includes("512x512"), JSON.stringify(sizes));
  check("manifest.json: start_url es index.html", manifest.start_url === "./index.html", manifest.start_url);
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 12) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
