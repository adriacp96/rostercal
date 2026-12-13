// Ciclo 22 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo (vía el parser, ahora probados
// también por la interfaz, que es por donde entra el texto pegado):
//  1) Pegar "13-Dec-26 DUTY" solo o "DUTY 08:00" se tragaba como "sin
//     asignación" en silencio, y "DUTY 08:00-16:00" quedaba como código
//     no reconocido.
//  2) Pegar "13 Dec 2026 EK185 Dubái 08:15 Barcelona 12:50" avisaba
//     "parece un vuelo (aeropuerto DUB...)": la tilde de "Dubái".
//  3) Pegar "03-Feb-27 EK999 DXB 08:00 FIH 12:30" / "EK999 DXB 08:00
//     NBJ 12:30" no encontraba Kinshasa ni Luanda (aeropuerto nuevo).
//  4) Versión v3.45 en pie, caché del service worker, PRODID del .ics,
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

// --- DOM mínimo (igual que en test-rostercal-ciclo21-ui.mjs) ---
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
const rows = () => tbody.children;

// 1) Pegar DUTY con horas.
await paste("13-Dec-26 DUTY 08:00-16:00");
check("Pegar \"DUTY 08:00-16:00\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"DUTY 08:00-16:00\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));
check("Pegar \"DUTY 08:00-16:00\": el inicio es 04:00 UTC", rows()[0].children[3].innerHTML.includes("04:00"), rows()[0].children[3].innerHTML);

// 2) Pegar DUTY sin horas: ya no desaparece en silencio.
await paste("13-Dec-26 DUTY");
check("Pegar \"DUTY\" solo: 0 eventos incluidos", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"DUTY\" solo: el aviso menciona DUTY", byId["warnings"].innerHTML.includes("DUTY"), byId["warnings"].innerHTML);
check("Pegar \"DUTY\" solo: Importar desactivado", byId["btn-import"]?.disabled === true, `import disabled=${byId["btn-import"]?.disabled}`);
await paste("13-Dec-26 DUTY 08:00");
check("Pegar \"DUTY 08:00\": 0 eventos y aviso con DUTY", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos") && byId["warnings"].innerHTML.includes("DUTY"));

// 3) Pegar la cabecera Print + XX el primer día: la guarda "Duty End".
await paste("Date Type Rep. time Departure Flight Station Time Arrival Station Time Dur. Duty End\n01-Jan-27 XX Day Off 00:01-00:00");
check("Pegar \"cabecera + XX\": 1 evento incluido (día libre)", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"cabecera + XX\": sin líneas sin interpretar", byId["warnings"].innerHTML.includes("Sin líneas sin interpretar"));

// 4) Pegar la ruta por nombre de ciudad con tilde: sin falso "DUB".
await paste("13 Dec 2026 EK185 Dubái 08:15 Barcelona 12:50");
check("Pegar \"Dubái-Barcelona\": 0 eventos incluidos", byId["summary"].innerHTML.includes("0 de 0 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"Dubái-Barcelona\": el aviso no menciona DUB", !byId["warnings"].innerHTML.includes("DUB"), byId["warnings"].innerHTML);
check("Pegar \"Dubái-Barcelona\": el aviso dice que parece un vuelo", byId["warnings"].innerHTML.includes("parece un vuelo"));

// 5) Pegar vuelos a Kinshasa y Luanda (aeropuertos nuevos).
await paste("03-Feb-27 EK999 DXB 08:00 FIH 12:30");
check("Pegar \"EK999 a FIH\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar \"EK999 a FIH\": el inicio es 04:00 UTC", rows()[0].children[3].innerHTML.includes("04:00"), rows()[0].children[3].innerHTML);
await paste("13-Dec-26 EK999 DXB 08:00 NBJ 12:30");
check("Pegar \"EK999 a NBJ\": 1 evento incluido", byId["summary"].innerHTML.includes("1 de 1 eventos incluidos"), byId["summary"].innerHTML);

// 6) Pegar el mes completo de diciembre 2026 por la interfaz.
await paste(readFileSync(`${DIR}/test-roster-dic2026.txt`, "utf8"));
check("Pegar diciembre 2026: 24 de 24 eventos incluidos", byId["summary"].innerHTML.includes("24 de 24 eventos incluidos"), byId["summary"].innerHTML);
check("Pegar diciembre 2026: 4 tramos sin interpretar (llegadas que faltan)", byId["summary"].innerHTML.includes("4 tramo(s) sin interpretar"), byId["summary"].innerHTML);

// 7) La pista de index.html menciona el DUTY.
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html: la pista menciona \"DUTY 08:00-16:00\"", html.includes("DUTY 08:00-16:00"));
check("index.html: la pista sigue mencionando \"STD 08:15 ETD 08:15\"", html.includes("STD 08:15 ETD 08:15"));
check("index.html: la pista sigue mencionando \"Sat 13 EK185\"", html.includes("Sat 13 EK185"));
check("index.html: la pista sigue mencionando \"Check-in closes\"", html.includes("Check-in closes"));
check("index.html: la pista sigue mencionando \"EK185/186\"", html.includes("EK185/186"));

// 8) La interfaz v3.45: versión y archivos sin URLs externas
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

// 9) Todos los archivos que cachea el service worker existen.
{
  const assets = [...sw.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]);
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

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 22) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
