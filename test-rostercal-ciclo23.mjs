// Ciclo 23 — parser: ciudad entre paréntesis tras el código IATA,
// STD/Departure con fecha y ruta en la misma línea, y RECURRENT.
// Fallos reales cazados con la sonda del ciclo 23 antes de arreglarlos:
//  1) "13-Dec-26 EK185 DXB (Dubai) 08:15 BCN (Barcelona) 12:50" (como
//     resume a veces la app o el correo) perdía el vuelo entero: el
//     paréntesis rompía el regex de vuelos y el día quedaba como
//     "parece un vuelo". La forma inversa "Dubai (DXB)" ya se leía.
//  2) "STD 13 Dec 2026, 08:15 DXB BCN 12:50 EK185" (la hora de salida
//     tras la fecha, antes que los aeropuertos, número al final)
//     perdía el vuelo entero. La forma par ("Departure: 13 Dec 2026,
//     08:15" con Arrival en otra línea) ya se leía.
//  3) "16-Dec-26 RECURRENT 08:00-16:00" quedaba como código no
//     reconocido aunque REC y TRAINING sí estaban en la tabla.
// Controles documentados (la sonda se equivocaba, no el parser):
//  - RST y GND siguen sin interpretarse a propósito (sin base
//    verificada de qué son en el roster de Emirates, ciclos 15/18).
//  - La ruta DESPUÉS de las líneas etiquetadas ("Departure: ... /
//    Arrival: ... / EK185 DXB-BCN") sigue sin leerse: en la página
//    Trip real la ruta va ANTES (cabecera "Trip 6185 / DXB-BCN /
//    EK185"), que es la forma que resuelve la forma par (ciclo 12).
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { readFileSync } from "node:fs";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const O = { defaultYear: 2026, defaultMonth: 11 };
const iso = (d) => (d ? d.toISOString() : "null");
const flights = (r) => r.events.filter((e) => e.kind === "flight");
let r;

// 1) Ciudad entre paréntesis DETRÁS del código IATA.
r = parseRoster("13-Dec-26 EK185 DXB (Dubai) 08:15 BCN (Barcelona) 12:50", O);
check("DXB (Dubai): 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `n=${flights(r).length}`);
check("DXB (Dubai): sin líneas sin interpretar", r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster("13-Dec-26 EK185 DXB (Terminal 3) 08:15 BCN 12:50", O);
check("DXB (Terminal 3): 1 vuelo", flights(r).length === 1, `n=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB (Dubai) 08:15 BCN (Barcelona) 12:50 (B777-300ER)", O);
check("Avión entre paréntesis tras la llegada: 1 vuelo", flights(r).length === 1);
// Control: la forma inversa sigue funcionando.
r = parseRoster("13 Dec 2026 EK185 Dubai (DXB) 08:15 Barcelona (BCN) 12:50", O);
check("Control Dubai (DXB): sigue leyendo 1 vuelo", flights(r).length === 1, `n=${flights(r).length}`);
// Control: el paréntesis de AJA1 (AM) no se come.
r = parseRoster("16-Dec-26 AJA1 ART OF SERVICE - BUSINESS CLASS DAY 1 (AM) 06:45-15:30", O);
check("Control AJA1 (AM): 1 formación 02:45Z->11:30Z", r.events.length === 1 && iso(r.events[0].startUtc) === "2026-12-16T02:45:00.000Z" && iso(r.events[0].endUtc) === "2026-12-16T11:30:00.000Z", `n=${r.events.length}`);
// Control: un paréntesis tras un código que NO es aeropuerto no se toca.
r = parseRoster("13-Dec-26 TRG (AM) 08:00-16:00", O);
check("Control TRG (AM): 1 formación, sin comerse el paréntesis", r.events.length === 1 && r.events[0].kind === "training", `n=${r.events.length}`);

// 2) STD / Departure con fecha y ruta en la misma línea.
r = parseRoster("STD 13 Dec 2026, 08:15 DXB BCN 12:50 EK185", O);
check("STD con fecha: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `n=${flights(r).length}`);
check("STD con fecha: sin líneas sin interpretar", r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster("STD 13 Dec 2026, 08:15 DXB-BCN 12:50 EK185", O);
check("STD con fecha y ruta con guion: 1 vuelo", flights(r).length === 1, `n=${flights(r).length}`);
r = parseRoster("Departure: 13 Dec 2026, 08:15 DXB BCN 12:50 EK185", O);
check("Departure con fecha: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `n=${flights(r).length}`);
r = parseRoster("Dep 13 Dec 2026, 08:15 DXB BCN 12:50 EK185", O);
check("Dep con fecha: 1 vuelo", flights(r).length === 1, `n=${flights(r).length}`);
// Controles: sin ruta en la línea no se inventa nada; aeropuerto
// desconocido tampoco. Y un día con solo una hora de salida o de
// report NO es "sin asignación": es un vuelo que hay que revisar
// (cazado en el ciclo 23: "STD 13 Dec 2026, 08:15" solo caía como
// "Sin asignación" en silencio).
r = parseRoster("STD 13 Dec 2026, 08:15", O);
check("Control STD sin ruta: 0 eventos, aviso de vuelo, no sin asignación", r.events.length === 0 && r.unparsed.length === 1 && r.unparsed[0].reason.includes("parece un vuelo") && (r.unassignedDays || []).length === 0, `ev=${r.events.length} unp=${JSON.stringify(r.unparsed.map((u) => u.reason))}`);
r = parseRoster("13-Dec-26 Report 06:45", O);
check("Control Report solo: 0 eventos, aviso de vuelo, no sin asignación", r.events.length === 0 && r.unparsed.length === 1 && r.unparsed[0].reason.includes("parece un vuelo") && (r.unassignedDays || []).length === 0, `ev=${r.events.length}`);
r = parseRoster("STD 13 Dec 2026, 08:15 XXX YYY 12:50 EK185", O);
check("Control STD con aeropuertos desconocidos: 0 eventos, aviso de vuelo", r.events.length === 0 && r.unparsed.length === 1 && r.unparsed[0].reason.includes("parece un vuelo"), `ev=${r.events.length} ${JSON.stringify(r.unparsed.map((u) => u.reason))}`);
r = parseRoster("13-Dec-26 XXX", O);
check("Control XXX solo: NO es día libre", r.events.length === 0 && !r.events.some((e) => e.kind === "off"), `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 XX1", O);
check("Control XX1: sigue siendo día libre", r.events.length === 1 && r.events[0].kind === "off", `ev=${r.events.length}`);
// Control: la forma par con Arrival en otra línea sigue funcionando.
r = parseRoster("Trip 6185 DXB-BCN EK185\nDeparture: 13 Dec 2026, 08:15\nArrival: 13 Dec 2026, 12:50\nReport: 06:45", O);
check("Control forma par Trip: 1 vuelo con report 02:45Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z", `n=${flights(r).length} ${iso(flights(r)[0]?.startUtc)}`);

// 3) RECURRENT ya es formación.
r = parseRoster("16-Dec-26 RECURRENT 08:00-16:00", O);
check("RECURRENT 08:00-16:00: 1 formación 04:00Z->12:00Z", r.events.length === 1 && r.events[0].kind === "training" && iso(r.events[0].startUtc) === "2026-12-16T04:00:00.000Z" && iso(r.events[0].endUtc) === "2026-12-16T12:00:00.000Z", `n=${r.events.length}`);
check("RECURRENT: sin líneas sin interpretar", r.unparsed.length === 0);
r = parseRoster("16-Dec-26 RECURRENT TRAINING 08:00-16:00", O);
check("RECURRENT TRAINING: 1 formación", r.events.length === 1 && r.events[0].kind === "training", `n=${r.events.length}`);
r = parseRoster("16-Dec-26 RECURRENT", O);
check("RECURRENT sin horas: 0 eventos, sin inventar horas", r.events.length === 0 && r.unparsed.length === 1, `ev=${r.events.length}`);
// Control: REC sigue funcionando.
r = parseRoster("16-Dec-26 REC 08:00-16:00", O);
check("Control REC: 1 formación", r.events.length === 1 && r.events[0].kind === "training", `n=${r.events.length}`);

// 4) El año NO es un número de vuelo: "EK185 13 Dec 2026 DXB..."
// se importaba como EK2026 (el regex no casaba el EK185 por la fecha
// en medio y "2026 DXB 08:15 BCN 12:50" casaba como vuelo 2026).
// Un dato inventado en silencio, peor que perder el vuelo.
r = parseRoster("EK185 13 Dec 2026 DXB 08:15 BCN 12:50", O);
check("EK185 antes de la fecha: es EK185, no EK2026", flights(r).length === 1 && flights(r)[0].flightNum === "EK185" && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `n=${flights(r).length} ${flights(r).map((f) => f.flightNum).join(",")}`);
check("EK185 antes de la fecha: sin líneas sin interpretar", r.unparsed.length === 0);
r = parseRoster("EK999 13 Dec 2026 DXB 08:15 BCN 12:50", O);
check("EK999 antes de la fecha: es EK999", flights(r).length === 1 && flights(r)[0].flightNum === "EK999", `n=${flights(r).length}`);
r = parseRoster("EK0185 13 Dec 2026 DXB 08:15 BCN 12:50", O);
check("EK0185 antes de la fecha: se normaliza a EK185", flights(r).length === 1 && flights(r)[0].flightNum === "EK185", `n=${flights(r).length}`);
r = parseRoster("13 Dec 2026 DXB 08:15 BCN 12:50", O);
check("Sin número de vuelo: 0 eventos, sin inventar un EK2026", r.events.length === 0 && r.unparsed.length === 1 && !r.events.some((e) => (e.flightNum || "").includes("2026")), `ev=${r.events.length} unp=${r.unparsed.length}`);
r = parseRoster("EK185 13 Dec 2026 DXB 08:15 BCN", O);
check("EK185 antes de la fecha sin llegada: incompleto EK185, no EK2026", r.events.length === 0 && r.unparsed.length === 1 && r.unparsed[0].reason.includes("EK185") && !r.unparsed[0].reason.includes("EK2026"), JSON.stringify(r.unparsed.map((u) => u.reason)));

// 5) Controles: RST/GND siguen sin interpretarse a propósito.
r = parseRoster("13-Dec-26 RST", O);
check("Control RST: sigue sin interpretarse", r.events.length === 0 && r.unparsed.some((u) => u.reason.includes("RST")));
r = parseRoster("13-Dec-26 GND", O);
check("Control GND: sigue sin interpretarse", r.events.length === 0 && r.unparsed.some((u) => u.reason.includes("GND")));

// 6) Regresión diciembre 2026 + .ics v3.45 + tablas.
{
  const txt = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");
  const rDec = parseRoster(txt, O);
  check("Diciembre 2026: 24 eventos", rDec.events.length === 24, `n=${rDec.events.length}`);
  check("Diciembre 2026: 4 tramos sin interpretar", rDec.unparsed.length === 4, `n=${rDec.unparsed.length}`);
  check("Diciembre 2026: EK185 04:15Z->11:50Z", flights(rDec).find((f) => f.flightNum === "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z");
  const ics = generateICS(rDec.events);
  check("ICS v3.45: 24 eventos, CRLF, PRODID v3.45", (ics.match(/BEGIN:VEVENT/g) || []).length === 24 && ics.includes("PRODID:-//RosterCal v3.45//") && ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics));
  check("ICS v3.45: ninguna línea pasa de 75 octetos", Math.max(...ics.split("\r\n").map((l) => Buffer.byteLength(l, "utf8"))) <= 75);
  const icsFile = readFileSync("/home/hatch/workspace/rostercal-mejorado/roster-ejemplo-dic2026.ics", "utf8");
  check("ICS de ejemplo en disco: PRODID v3.45 y 24 eventos", icsFile.includes("PRODID:-//RosterCal v3.45//") && (icsFile.match(/BEGIN:VEVENT/g) || []).length === 24);
}
import { AIRPORTS } from "/home/hatch/workspace/rostercal-mejorado/airports.js";
import { EVENT_CODES } from "/home/hatch/workspace/rostercal-mejorado/event_codes.js";
check("Tabla de aeropuertos: 238 destinos", Object.keys(AIRPORTS).length === 238, `n=${Object.keys(AIRPORTS).length}`);
check("La tabla tiene 117 códigos (111 + TURNAROUND)", Object.keys(EVENT_CODES).length === 117, `códigos=${Object.keys(EVENT_CODES).length}`);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 23 PASAN" : `\n${failures} PRUEBAS DEL CICLO 23 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
