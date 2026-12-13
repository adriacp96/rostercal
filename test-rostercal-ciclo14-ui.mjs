// Ciclo 14 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar "DXB Departs 08:15 BCN Arrives 12:50" o "DXB Dep. 08:15"
//     perdía el vuelo: la etiqueta rompía la ruta.
//  2) Pegar "08h15" perdía el vuelo: el parser solo entendía ":" o ".".
//  3) Pegar "SL" solo dejaba el día como código no reconocido: ahora es
//     baja por enfermedad; y "SL 21" sigue siendo SL21 (standby).
//  4) Las casillas "Incluir" de la vista previa eran de tamaño por
//     defecto (~13 px): casi imposibles de tocar en el iPhone. Ahora
//     tienen 24 px en styles.css.
//  5) Versión v3.25 en pie, caché del service worker, PRODID del .ics,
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

// --- DOM mínimo (igual que en test-rostercal-ciclo13-ui.mjs) ---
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

// 1) Pegar con Departs/Arrives: antes se perdía el vuelo.
await paste("13-Dec-26 EK185 DXB Departs 08:15 BCN Arrives 12:50");
check("Pegar Departs/Arrives: 1 evento incluido, 1 vuelo", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos") && byId["summary"].innerHTML.includes("1 vuelos"), byId["summary"].innerHTML);
check("Pegar Departs/Arrives: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
check("Pegar Departs/Arrives: Importar activado", byId["btn-import"].disabled === false);

// 2) Pegar con Dep./Arr.: antes se perdía el vuelo.
await paste("13-Dec-26 EK185 DXB Dep. 08:15 BCN Arr. 12:50");
check("Pegar Dep./Arr.: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);

// 3) Pegar horas con "h": antes se perdía el vuelo.
await paste("13-Dec-26 EK185 DXB 08h15 BCN 12h50");
check("Pegar 08h15: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);

// 4) Pegar SL: baja por enfermedad, no código desconocido.
await paste("13-Dec-26 SL");
check("Pegar SL: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar SL: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);

// 5) Pegar "SL 21": sigue siendo SL21 (standby sin horas), no una baja.
await paste("14-Dec-26 SL 21");
check("Pegar SL 21: 0 eventos incluidos", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar SL 21: el aviso menciona SL21", byId["warnings"].innerHTML.includes("SL21"), byId["warnings"].innerHTML);
check("Pegar SL 21: Importar desactivado", byId["btn-import"].disabled === true);

// 6) La pista de index.html menciona los formatos nuevos.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona 08h15", html.includes("08h15"));
check("index.html: la pista menciona Departs/Arrives", html.includes("Departs/Arrives"));

// 7) Las casillas de la vista previa son táctiles (24 px).
const css = readFileSync(`${DIR}/styles.css`, "utf8");
check("styles.css: casillas de la vista previa a 24 px", /#preview input\[type="checkbox"\]\s*\{[^}]*width:\s*24px[^}]*height:\s*24px/s.test(css), css.match(/#preview input\[type="checkbox"\][^{]*\{[^}]*\}/)?.[0]);

// 8) La interfaz v3.25: versión y archivos sin URLs externas
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html pie v3.25", html.includes("RosterCal v3.25"));
check("sw.js versión de caché v3.25", sw.includes("rostercal-v3.25"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js", "styles.css"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.25", ics.includes("PRODID:-//RosterCal v3.25//"));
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

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 14) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
