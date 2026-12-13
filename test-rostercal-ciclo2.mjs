// Ciclo 2 — pruebas nuevas para la v3 (no se inventa ninguna hora).
// 1) Pegado real de la vista Print con TABULADORES (así pega una tabla del
//    navegador: columnas separadas por \t, con la fila de encabezado).
// 2) Códigos de noviembre 2026 vistos en el roster real: LLV 1–2 nov.
// 3) Tramos de vuelta sin hora de llegada (EK539, EK567): no se inventan.
// 4) sw.js cachea también los iconos PNG (bug del ciclo 1: no estaban en ASSETS).
import { parseRoster } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { readFileSync } from "node:fs";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
function iso(d) { return d ? d.toISOString() : "null"; }

// --- 1) Pegado con tabuladores, formato tabular de la vista Print ---
const tabPaste = [
  "My Roster",
  "01-Dec-26 to 31-Dec-26",
  "Date\tType\tRep. time\tDeparture\tFlight\tStation\tTime\tArrival\tStation\tTime\tDur.\tDuty End",
  "13-Dec-26\t\t06:45\t\t185\tDXB\t08:15\tBCN\t12:50\t07:35\t13:20",
  "14-Dec-26\t\t14:25\t\t186\tBCN\t15:30\tDXB\t01:00\t06:30\t01:30",
  "04-Dec-26\tXX\tDay Off\t00:01-00:00",
  "16-Dec-26\tAJA1\tART OF SERVICE - BUSINESS CLASS DAY 1 (AM)\t06:45-15:30",
  "15-Dec-26",
  "18-Dec-26\t\t21:20\t\t538\tDXB\t22:50\tAMD",
].join("\n");
const tab = parseRoster(tabPaste);
const tabFlights = {};
for (const e of tab.events) if (e.flightNum) tabFlights[e.flightNum] = e;
check("Tabs: EK185 se interpreta con las mismas horas UTC", tabFlights["EK185"] && iso(tabFlights["EK185"].depUTC) === "2026-12-13T04:15:00.000Z" && iso(tabFlights["EK185"].arrUTC) === "2026-12-13T11:50:00.000Z", `${iso(tabFlights["EK185"]?.depUTC)} -> ${iso(tabFlights["EK185"]?.arrUTC)}`);
check("Tabs: EK186 llegada 01:00 DXB 15 dic = 21:00Z 14 dic", tabFlights["EK186"] && iso(tabFlights["EK186"].arrUTC) === "2026-12-14T21:00:00.000Z", iso(tabFlights["EK186"]?.arrUTC));
check("Tabs: XX 4 dic es día libre de día completo", tab.events.some(e => e.date === "2026-12-04" && e.code === "XX" && e.isAllDay));
check("Tabs: AJA1 16 dic 02:45Z-11:30Z", tab.events.some(e => e.code === "AJA1" && iso(e.startUtc) === "2026-12-16T02:45:00.000Z"));
check("Tabs: 15 dic en blanco no genera evento", !tab.events.some(e => e.date === "2026-12-15"));
check("Tabs: EK538 sin llegada queda no interpretado", !tabFlights["EK538"] && tab.unparsed.some(u => /538/.test(u.line || u.reason || "")));
check("Tabs: la fila de encabezado no crea eventos falsos", !tab.events.some(e => e.date === "2026-12-01" && e.kind === "flight"));

// --- 2) Noviembre 2026: LLV visto en el roster real ---
const nov = parseRoster([
  "01-Nov-26 LLV",
  "02-Nov-26 LLV",
  "03-Nov-26 LV Normal annual leave 00:01-00:00",
].join("\n"));
check("LLV 1 nov: día libre de día completo", nov.events.some(e => e.date === "2026-11-01" && e.code === "LLV" && e.isAllDay && e.category === "off"));
check("LLV 2 nov: día libre de día completo", nov.events.some(e => e.date === "2026-11-02" && e.code === "LLV" && e.isAllDay));
check("LV 3 nov: vacaciones de día completo", nov.events.some(e => e.date === "2026-11-03" && e.code === "LV" && e.isAllDay));

// --- 3) Tramos de vuelta sin llegada: turnaround AMD y BLR ---
const ret = parseRoster([
  "18-Dec-26 21:20 538 DXB 22:50 AMD",
  "19-Dec-26 539 AMD 04:30 DXB",
  "21-Dec-26 12:05 566 DXB 13:35 BLR",
  "21-Dec-26 567 BLR 20:20 DXB",
].join("\n"));
const retFlights = {};
for (const e of ret.events) if (e.flightNum) retFlights[e.flightNum] = e;
check("EK539 sin llegada no se inventa", !retFlights["EK539"]);
check("EK567 sin llegada no se inventa", !retFlights["EK567"]);
check("EK538 sin llegada no se inventa", !retFlights["EK538"]);
check("EK566 sin llegada no se inventa", !retFlights["EK566"]);
check("Vuelta sin llegada: 4 tramos no interpretados", ret.unparsed.length >= 4, `unparsed=${ret.unparsed.length}`);

// --- 3b) Mixto: un tramo completo y otro incompleto en el mismo día ---
const mixed = parseRoster([
  "13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20",
  "13-Dec-26 999 DXB 20:00 LHR",
].join("\n"));
const mixedFlights = {};
for (const e of mixed.events) if (e.flightNum) mixedFlights[e.flightNum] = e;
check("Mixto: EK185 completo se importa", mixedFlights["EK185"] && iso(mixedFlights["EK185"].depUTC) === "2026-12-13T04:15:00.000Z");
check("Mixto: EK999 incompleto no se pierde ni se inventa", !mixedFlights["EK999"] && mixed.unparsed.some(u => /999/.test(u.reason)));
check("Mixto: cada incompleto muestra su propia línea, no todo el bloque", mixed.unparsed.filter(u => /999/.test(u.reason)).every(u => !u.line.includes("185")));

// --- 4) sw.js cachea los iconos PNG (iOS offline) ---
const sw = readFileSync("/home/hatch/workspace/rostercal-mejorado/sw.js", "utf8");
check("sw.js cachea icon-180.png", sw.includes('"./icon-180.png"'));
check("sw.js cachea icon-192.png", sw.includes('"./icon-192.png"'));
check("sw.js cachea icon-512.png", sw.includes('"./icon-512.png"'));
check("sw.js versión de caché actualizada a v3.24", sw.includes("rostercal-v3.24"));

// --- 5) La app no contiene llamadas externas ni credenciales ---
for (const f of ["index.html", "ui.js", "app.js", "sw.js", "bookmarklet.js"]) {
  const src = readFileSync(`/home/hatch/workspace/rostercal-mejorado/${f}`, "utf8");
  check(`${f} sin supabase`, !/supabase/i.test(src));
  check(`${f} sin URLs externas (http)`, !/https?:\/\/(?!www\.w3\.org|rostercal\.click)/.test(src));
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 2 PASAN" : `\n${failures} PRUEBAS DEL CICLO 2 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
