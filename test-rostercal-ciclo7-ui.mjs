// Ciclo 7 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallos reales cazados en este ciclo:
//  1) Marcar o desmarcar las casillas una a una era un engorro con un
//     mes entero: ahora hay botones "Seleccionar todos" y "Ninguno".
//  2) Versión v3.7 en pie, caché del service worker y PRODID del .ics.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const DIR = "/home/hatch/workspace/rostercal-mejorado";

// --- DOM mínimo (igual que en test-rostercal-ciclo4-ui.mjs) ---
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
};
globalThis.document = documentStub;
globalThis.window = { addEventListener() {} };
Object.defineProperty(globalThis, "navigator", {
  value: {
    clipboard: { readText: async () => "", writeText: async () => {} },
  },
  configurable: true,
});
Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true });

await import(pathToFileURL(`${DIR}/ui.js`).href);
(docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());

const rows = () => tbody.children;
byId["opt-layover"] = documentStub.getElementById("opt-layover");
byId["opt-layover"].checked = true;
function paste(text) {
  byId["input"].value = text;
  byId["btn-convert"].dispatch("click");
}
const firstCheckbox = () => rows()[0].children[0].children[0];

// 1) "Seleccionar todos / Ninguno" en la vista previa
byId["btn-example"].dispatch("click");
check("Seleccionar: el ejemplo tiene 12 filas", rows().length === 12, `filas=${rows().length}`);
check("Seleccionar: al principio 12 de 12 incluidos", byId["summary"].innerHTML.includes("12 de 12 eventos incluidos"), byId["summary"].innerHTML);
byId["btn-select-none"].dispatch("click");
check("Ninguno: resumen 0 de 12", byId["summary"].innerHTML.includes("0 de 12 eventos incluidos"), byId["summary"].innerHTML);
check("Ninguno: la primera casilla queda desmarcada", firstCheckbox().checked === false);
check("Ninguno: Importar desactivado", byId["btn-import"].disabled === true);
check("Ninguno: el .ics queda vacío (0 eventos)", !(byId["icsOut"].value.includes("BEGIN:VEVENT")));
byId["btn-select-all"].dispatch("click");
check("Todos: resumen 12 de 12", byId["summary"].innerHTML.includes("12 de 12 eventos incluidos"), byId["summary"].innerHTML);
check("Todos: la primera casilla queda marcada", firstCheckbox().checked === true);
check("Todos: Importar activado", byId["btn-import"].disabled === false);
check("Todos: el .ics vuelve a tener 12 eventos (los del ejemplo)", (byId["icsOut"].value.match(/BEGIN:VEVENT/g) || []).length === 12);
// Desmarcar uno a mano y luego "Todos" lo vuelve a marcar
rows()[0].children[0].children[0].checked = false;
rows()[0].children[0].children[0].dispatch("change");
check("Manual: desmarcar uno deja 11 de 12", byId["summary"].innerHTML.includes("11 de 12 eventos incluidos"), byId["summary"].innerHTML);
byId["btn-select-all"].dispatch("click");
check("Todos tras manual: vuelve a 12 de 12", byId["summary"].innerHTML.includes("12 de 12 eventos incluidos"), byId["summary"].innerHTML);

// 2) Los botones existen en el HTML
const html = readFileSync(`${DIR}/index.html`, "utf8");
check("index.html tiene botón Seleccionar todos", html.includes('id="btn-select-all"'));
check("index.html tiene botón Ninguno", html.includes('id="btn-select-none"'));

// 3) La interfaz v3.7: versión y archivos sin URLs externas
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

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 7) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
