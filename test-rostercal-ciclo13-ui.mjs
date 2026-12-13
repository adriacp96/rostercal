// Ciclo 13 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar un vuelo con horas AM/PM ("08:15 PM", "8:15pm", "08:15
//     a. m.", "8 PM") perdía el vuelo: el día quedaba como "parece un
//     vuelo" sin importar nada. Ahora se convierte a 24 h al normalizar.
//  2) "15:30 PM" (sufijo que contradice la hora) dejaba el "PM" entre
//     la hora y el destino y el vuelo se perdía: ahora el sufijo se
//     quita y se lee 15:30 como 24 h.
//  3) El resumen y los avisos no se anunciaban a los lectores de
//     pantalla: ahora llevan aria-live="polite".
//  4) Versión v3.27 en pie, caché del service worker, PRODID del .ics,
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

// --- DOM mínimo (igual que en test-rostercal-ciclo12-ui.mjs) ---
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

// 1) Pegar un vuelo con AM/PM: antes se perdía.
await paste("13-Dec-26 EK185 DXB 08:15 PM BCN 12:50 AM");
check("Pegar AM/PM: 1 evento incluido, 1 vuelo", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos") && byId["summary"].innerHTML.includes("1 vuelos"), byId["summary"].innerHTML);
check("Pegar AM/PM: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);
check("Pegar AM/PM: Importar activado", byId["btn-import"].disabled === false);

// 2) Pegar "a. m." con puntos: el punto final no se cuelga.
await paste("13-Dec-26 EK185 DXB 08:15 a. m. BCN 12:50 p. m.");
check("Pegar a. m. / p. m.: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar a. m. / p. m.: sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"), byId["warnings"].innerHTML);

// 3) Pegar "15:30 PM": el sufijo contradictorio no borra el vuelo.
await paste("13-Dec-26 EK185 DXB 15:30 PM BCN 19:00");
check("Pegar 15:30 PM: 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);

// 4) Pegar el correo natural con PM: sigue avisando y no importa nada.
await paste("Your flight EK185 from Dubai to Barcelona departs 13 December 2026 at 08:15 PM and arrives at 12:50 AM.");
check("Pegar correo natural con PM: 0 eventos incluidos", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar correo natural con PM: el aviso dice que parece un vuelo", byId["warnings"].innerHTML.includes("parece un vuelo"), byId["warnings"].innerHTML);
check("Pegar correo natural con PM: Importar desactivado", byId["btn-import"].disabled === true);

// 5) La pista de index.html menciona el formato AM/PM.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona 08:15 PM", html.includes("08:15 PM"));

// 6) Accesibilidad: el resumen y los avisos se anuncian (aria-live).
check("index.html: el resumen tiene aria-live", /<div id="summary"[^>]*aria-live="polite"/.test(html), html.match(/<div id="summary"[^>]*>/)?.[0]);
check("index.html: los avisos tienen aria-live", /<div id="warnings"[^>]*aria-live="polite"/.test(html), html.match(/<div id="warnings"[^>]*>/)?.[0]);

// 7) La interfaz v3.27: versión y archivos sin URLs externas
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

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 13) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
