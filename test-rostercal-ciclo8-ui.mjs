// Ciclo 8 — prueba de la interfaz (ui.js) con un DOM mínimo simulado.
// Fallo real cazado en este ciclo:
//  1) Cancelar la hoja Compartir (AbortError) caía a la descarga: el
//     teléfono descargaba un .ics que la usuaria no había pedido.
//     Ahora cancelar no descarga nada; solo un fallo real de compartir
//     (p. ej. NotAllowedError) o no tener Compartir cae a descarga.
//  2) Versión v3.7 en pie, caché del service worker y PRODID del .ics.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const DIR = "/home/hatch/workspace/rostercal-mejorado";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- DOM mínimo (igual que en test-rostercal-ciclo7-ui.mjs) ---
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

// Compartir simulado: el modo cambia por prueba.
let shareMode = "ok"; // "ok" | "abort" | "error" | "noshare"
let downloadCalls = 0;
Object.defineProperty(globalThis, "navigator", {
  value: {
    clipboard: { readText: async () => "", writeText: async () => {} },
    canShare: () => shareMode !== "noshare",
    share: async () => {
      if (shareMode === "abort") throw Object.assign(new Error("cancelled"), { name: "AbortError" });
      if (shareMode === "error") throw Object.assign(new Error("not allowed"), { name: "NotAllowedError" });
    },
  },
  configurable: true,
});
Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true });
globalThis.URL = {
  createObjectURL: () => { downloadCalls++; return "blob:fake"; },
  revokeObjectURL() {},
};

await import(pathToFileURL(`${DIR}/ui.js`).href);
(docListeners["DOMContentLoaded"] || []).forEach((fn) => fn());

byId["opt-layover"] = documentStub.getElementById("opt-layover");
byId["opt-layover"].checked = true;
byId["btn-example"].dispatch("click");
check("Ejemplo cargado: 12 eventos listos", byId["summary"].innerHTML.includes("12 de 12 eventos incluidos"), byId["summary"].innerHTML);
check("Importar activado tras el ejemplo", byId["btn-import"].disabled === false);

// 1) Cancelar Compartir no descarga nada
shareMode = "abort"; downloadCalls = 0;
byId["btn-import"].dispatch("click");
await sleep(30);
check("Cancelar Compartir: no se descarga ningún archivo", downloadCalls === 0, `descargas=${downloadCalls}`);
check("Cancelar Compartir: aviso de cancelación", byId["toast"].textContent.includes("cancelada"), byId["toast"].textContent);

// 2) Compartir con éxito tampoco descarga
shareMode = "ok"; downloadCalls = 0;
byId["btn-import"].dispatch("click");
await sleep(30);
check("Compartir OK: no se descarga ningún archivo", downloadCalls === 0, `descargas=${downloadCalls}`);
check("Compartir OK: aviso de compartido", byId["toast"].textContent.includes("Compartido"), byId["toast"].textContent);

// 3) Fallo real de compartir sí cae a descarga (plan B)
shareMode = "error"; downloadCalls = 0;
byId["btn-import"].dispatch("click");
await sleep(30);
check("Fallo de compartir: cae a descarga (1 archivo)", downloadCalls === 1, `descargas=${downloadCalls}`);

// 4) Sin Compartir disponible también cae a descarga
shareMode = "noshare"; downloadCalls = 0;
byId["btn-import"].dispatch("click");
await sleep(30);
check("Sin Compartir: cae a descarga (1 archivo)", downloadCalls === 1, `descargas=${downloadCalls}`);

// 5) La interfaz v3.7: versión y archivos sin URLs externas
const html = readFileSync(`${DIR}/index.html`, "utf8");
const sw = readFileSync(`${DIR}/sw.js`, "utf8");
check("index.html pie v3.24", html.includes("RosterCal v3.24"));
check("sw.js versión de caché v3.24", sw.includes("rostercal-v3.24"));
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js", "airports.js", "event_codes.js", "styles.css"]) {
  const src = readFileSync(`${DIR}/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}
const ics = readFileSync(`${DIR}/roster-ejemplo-dic2026.ics`, "utf8");
check("ICS de ejemplo: PRODID v3.24", ics.includes("PRODID:-//RosterCal v3.24//"));
check("ICS de ejemplo sigue siendo válido (CRLF, 24 eventos)", ics.endsWith("\r\n") && (ics.match(/BEGIN:VEVENT/g) || []).length === 24);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DE LA INTERFAZ (CICLO 8) PASAN" : `\n${failures} PRUEBAS DE LA INTERFAZ FALLAN`);
process.exit(failures === 0 ? 0 : 1);
