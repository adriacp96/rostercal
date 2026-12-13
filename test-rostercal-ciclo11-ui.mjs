// Ciclo 11 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar "08:15 hrs" perdía el vuelo entero y el día salía como
//     código "HRS" no reconocido.
//  2) Pegar la fecha al final de la fila ("185 DXB 08:15 BCN 12:50
//     13-Dec-26") perdía el vuelo en silencio, sin aviso.
//  3) La pista de index.html ya menciona los formatos nuevos.
//  4) Versión v3.10 en pie, caché del service worker, PRODID del .ics,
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

// 1) Pegar horas con "hrs": antes el vuelo se perdía y el día salía
//    como código "HRS" no reconocido.
await paste("13-Dec-26 06:45 hrs EK185 DXB 08:15 hrs BCN 12:50 hrs Duty End 13:20");
check("Pegar '08:15 hrs': 1 evento incluido, 1 vuelo", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos") && byId["summary"].innerHTML.includes("1 vuelos"), byId["summary"].innerHTML);
check("Pegar '08:15 hrs': sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
check("Pegar '08:15 hrs': Importar activado", byId["btn-import"].disabled === false);

// 2) Pegar la fecha al final de la fila: antes el vuelo se perdía en
//    silencio, sin aviso.
await paste("185 DXB 08:15 BCN 12:50 13-Dec-26");
check("Pegar fecha al final: 1 evento incluido, 1 vuelo", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos") && byId["summary"].innerHTML.includes("1 vuelos"), byId["summary"].innerHTML);
check("Pegar fecha al final: Importar activado", byId["btn-import"].disabled === false);

// 3) Pegar cabecera + vuelo con fecha al final: sin "MY" como código.
await paste("My Roster\nStaff No. 497247\n185 DXB 08:15 BCN 12:50 13-Dec-26");
check("Pegar cabecera + fecha al final: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar cabecera + fecha al final: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);

// 4) Pegar cabecera de mes con el primer día en blanco: el 1 dic sigue
//    siendo sin asignación (no libre, no "MY") y el 2 dic es libre.
await paste("My Roster\n01-Dec-26 to 31-Dec-26\n01-Dec-26\n02-Dec-26 XX");
check("Pegar cabecera de mes: 1 evento incluido (02 dic XX)", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar cabecera de mes: Importar activado", byId["btn-import"].disabled === false);

// 5) La pista de index.html menciona los formatos nuevos.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona '08:15 hrs'", html.includes("08:15 hrs"));
check("index.html: la pista menciona la fecha al final", html.includes("185 DXB 08:15 BCN 12:50 13-Dec-26"));

// 6) La interfaz v3.10: versión y archivos sin URLs externas
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html pie v3.45", html.includes("RosterCal v3.45"));
check("sw.js versión de caché v3.45", sw.includes("rostercal-v3.45"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js", "styles.css"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//"));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);

// 7) Todos los archivos que cachea el service worker existen.
{
  const assets = [...sw.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]);
  const missing = assets.filter((a) => !existsSync(`${DIR}/${a}`));
  check("sw.js: todos sus archivos existen en disco", assets.length > 0 && missing.length === 0, `assets=${assets.length} faltan=${missing.join(",")}`);
}

// 8) Todos los IDs que usa ui.js existen en index.html.
{
  const ui = readFileSync(`${DIR}/ui.js`, "utf8");
  const ids = [...new Set([...ui.matchAll(/\$\("([A-Za-z0-9-]+)"\)/g)].map((m) => m[1]))];
  const missing = ids.filter((id) => !html.includes(`id="${id}"`));
  check("ui.js: todos sus IDs existen en index.html", ids.length > 0 && missing.length === 0, `ids=${ids.length} faltan=${missing.join(",")}`);
}

// 9) El manifest es válido y trae los iconos para iPhone.
{
  const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8"));
  const sizes = (manifest.icons || []).map((i) => i.sizes);
  check("manifest.json válido con iconos 180/192/512", sizes.includes("180x180") && sizes.includes("192x192") && sizes.includes("512x512"), JSON.stringify(sizes));
  check("manifest.json: start_url es index.html", manifest.start_url === "./index.html", manifest.start_url);
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 11) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
