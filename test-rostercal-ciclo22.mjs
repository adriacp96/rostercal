// Ciclo 22 — parser: código DUTY, falso positivo "DUB" por la tilde
// de "Dubái", y 2 aeropuertos nuevos (FIH Kinshasa, NBJ Luanda).
// Fallos reales cazados con la sonda del ciclo 22 antes de arreglarlos:
//  1) "13-Dec-26 DUTY" solo o "DUTY 08:00" se tragaba como "sin
//     asignación" en silencio (la palabra está en NON_CODE_WORDS por
//     la cabecera "Duty End"), y "DUTY 08:00-16:00" quedaba como código
//     no reconocido. Un día de duty podía parecer un día disponible.
//  2) "13 Dec 2026 EK185 Dubái 08:15 Barcelona 12:50" avisaba
//     "parece un vuelo (aeropuerto DUB...)": el \b ASCII ve un límite
//     de palabra entre la B y la Á de "DUBÁI" y casa "DUB" (Dublín).
//  3) Faltaban FIH (Kinshasa, empieza el 3 feb 2027) y NBJ (Luanda,
//     aeropuerto nuevo Dr. António Agostinho Neto) en la tabla.
// Controles documentados (la sonda se equivocaba, no el parser):
//  - "EK185 DXB 08:15 BCN 12:50 +1" se rechazaba (ciclo 22: con +1 la
//    duración sería de 32 h, imposible); desde el ciclo 46 se importa
//    ignorando el marcador contradictorio (la lectura del mismo día da
//    7,5 h, plausible), como el "(+1)". El +1 legítimo (JFK 03:00+1,
//    14 h) sí se importa. "+2" a Sídney (36 h) también se rechaza.
//  - PEN (Penang) y BJL (Banjul) NO son destinos actuales de
//    Emirates (la lista de destinos solo trae KUL en Malasia; Banjul
//    no aparece): que avisen como aeropuerto desconocido es lo
//    correcto. Tampoco se añaden los aeropuertos indios NAG, VTZ,
//    IXB, GAU, DIB, RPR, BBI, AJL, SHL, IMF, LKO, PAT, IXC, JAI ni
//    UDR (Emirates solo vuela a 9 destinos en India).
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

// 1) DUTY con rango de horas: evento con horas en Dubái.
r = parseRoster("13-Dec-26 DUTY 08:00-16:00", O);
check("DUTY 08:00-16:00: 1 evento 04:00Z->12:00Z", r.events.length === 1 && iso(r.events[0].startUtc) === "2026-12-13T04:00:00.000Z" && iso(r.events[0].endUtc) === "2026-12-13T12:00:00.000Z", `n=${r.events.length} ${iso(r.events[0]?.startUtc)}`);
check("DUTY 08:00-16:00: sin líneas sin interpretar", r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
check("DUTY 08:00-16:00: ubicación Dubái, sin alarma de vuelo", r.events[0]?.location === "Dubái (DXB)" && r.events[0]?.kind === "general", r.events[0]?.location);
// Dos horas sueltas (como reordena un PDF) también valen.
r = parseRoster("13-Dec-26 DUTY 08:00 12:00", O);
check("DUTY 08:00 12:00: 1 evento 04:00Z->08:00Z", r.events.length === 1 && iso(r.events[0].startUtc) === "2026-12-13T04:00:00.000Z" && iso(r.events[0].endUtc) === "2026-12-13T08:00:00.000Z");
// "Office Duty" también se lee.
r = parseRoster("13-Dec-26 Office Duty 08:00-16:00", O);
check("Office Duty 08:00-16:00: 1 evento", r.events.length === 1 && iso(r.events[0].startUtc) === "2026-12-13T04:00:00.000Z", `n=${r.events.length}`);
// Rango de días con DUTY: se expande a un evento por día.
r = parseRoster("06-Dec-26 to 11-Dec-26 DUTY 08:00-16:00", O);
check("Rango DUTY 06-11 dic: 6 eventos, uno por día", r.events.length === 6 && r.events.every((e) => iso(e.startUtc).endsWith("T04:00:00.000Z")), `n=${r.events.length}`);

// 2) DUTY sin horas: ya no desaparece en silencio.
r = parseRoster("13-Dec-26 DUTY", O);
check("DUTY solo: 0 eventos y aviso con el código DUTY", r.events.length === 0 && r.unparsed.length === 1 && r.unparsed[0].reason.includes("DUTY"), JSON.stringify(r.unparsed.map((u) => u.reason)));
check("DUTY solo: no se lista como sin asignación", (r.unassignedDays || []).length === 0);
r = parseRoster("13-Dec-26 DUTY 08:00", O);
check("DUTY 08:00 (una sola hora): 0 eventos y aviso", r.events.length === 0 && r.unparsed.length === 1 && r.unparsed[0].reason.includes("DUTY"));
check("DUTY 08:00: no se lista como sin asignación", (r.unassignedDays || []).length === 0);

// 3) La guarda "Duty End": la cabecera Print no se lee como duty.
const H = "Date Type Rep. time Departure Flight Station Time Arrival Station Time Dur. Duty End\n";
r = parseRoster(H + "01-Jan-27 XX Day Off 00:01-00:00\n02-Jan-27 EK185 DXB 08:15 BCN 12:50", { defaultYear: 2027, defaultMonth: 0 });
check("Cabecera + XX día 1: el día libre sigue siendo libre", r.events.length === 2 && r.events[0].summary.includes("Día libre") && r.events[0].date === "2027-01-01", `n=${r.events.length} ${r.events.map((e) => e.summary).join("|")}`);
check("Cabecera + XX día 1: sin líneas sin interpretar", r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster(H + "01-Jan-27 LV\n02-Jan-27 XX", { defaultYear: 2027, defaultMonth: 0 });
check("Cabecera + LV día 1: vacaciones y libre", r.events.length === 2 && r.events[0].summary.includes("Vacaciones"), `n=${r.events.length}`);
r = parseRoster("13-Dec-26 Duty End 13:20", O);
check("Duty End solo: no crea un evento DUTY", r.events.length === 0 && !r.unparsed.some((u) => u.reason.includes("código DUTY")), `ev=${r.events.length} unp=${JSON.stringify(r.unparsed.map((u) => u.reason))}`);

// 4) Falso positivo DUB por la tilde de "Dubái".
r = parseRoster("13 Dec 2026 EK185 Dubái 08:15 Barcelona 12:50", O);
check("Ruta por ciudad (Dubái): 0 eventos, aviso sin mencionar DUB", r.events.length === 0 && r.unparsed.length === 1 && !r.unparsed[0].reason.includes("DUB"), r.unparsed[0]?.reason || "");
check("Ruta por ciudad (Dubái): el aviso dice que parece un vuelo", r.unparsed[0]?.reason.includes("parece un vuelo"));
r = parseRoster("13 Dec 2026 EK185 Dubái 08:15 Málaga 12:50", O);
check("Ruta por ciudad (Málaga): aviso sin DUB", r.unparsed.length === 1 && !r.unparsed[0].reason.includes("DUB"));
r = parseRoster("13 Dec 2026 EK185 Dubái 08:15 Londres 12:50", O);
check("Ruta por ciudad (Londres): aviso sin DUB", r.unparsed.length === 1 && !r.unparsed[0].reason.includes("DUB"));
// Control: un aeropuerto real de 3 letras sí se menciona en el aviso.
r = parseRoster("13-Dec-26 185 DXB 08:15 Barcelona 12:50", O);
check("Control DXB: el aviso sí menciona DXB", r.unparsed.length === 1 && r.unparsed[0].reason.includes("DXB"), r.unparsed[0]?.reason || "");

// 5) Aeropuertos nuevos: FIH (Kinshasa, +1 todo el año) y NBJ (Luanda, +1).
r = parseRoster("03-Feb-27 EK999 DXB 08:00 FIH 12:30", { defaultYear: 2027, defaultMonth: 1 });
check("FIH: 08:00 DXB -> 12:30 FIH = 04:00Z->11:30Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2027-02-03T04:00:00.000Z" && iso(flights(r)[0].arrUTC) === "2027-02-03T11:30:00.000Z", `n=${flights(r).length} ${iso(flights(r)[0]?.depUTC)}->${iso(flights(r)[0]?.arrUTC)}`);
r = parseRoster("15-Jul-27 EK999 DXB 08:00 FIH 12:30", { defaultYear: 2027, defaultMonth: 6 });
check("FIH en julio: sin DST, también 04:00Z->11:30Z", flights(r).length === 1 && iso(flights(r)[0].arrUTC) === "2027-07-15T11:30:00.000Z");
r = parseRoster("13-Dec-26 EK999 DXB 08:00 NBJ 12:30", O);
check("NBJ: 08:00 DXB -> 12:30 NBJ = 04:00Z->11:30Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:00:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:30:00.000Z");
// Controles: PEN y BJL siguen sin estar en la tabla (no son destinos
// actuales de Emirates) y avisan como aeropuerto desconocido.
r = parseRoster("13-Dec-26 EK352 DXB 10:00 PEN 21:00", O);
check("PEN: sigue avisando como aeropuerto desconocido", r.events.length === 0 && r.unparsed.some((u) => u.reason.includes("PEN")), JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster("13-Dec-26 EK795 DXB 08:00 BJL 14:00", O);
check("BJL: sigue avisando como aeropuerto desconocido", r.events.length === 0 && r.unparsed.some((u) => u.reason.includes("BJL")));

// 6) Controles del marcador +1/+2 (la sonda se equivocaba, no el parser).
r = parseRoster("13-Dec-26 EK999 DXB 22:00 JFK 03:00 +1", O);
check("+1 legítimo JFK: 18:00Z->08:00Z del día siguiente", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T18:00:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-14T08:00:00.000Z", `n=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 +1", O);
check("+1 imposible BCN (32 h): se importa ignorando el marcador (ciclo 46: la lectura del mismo día da 7,5 h, plausible; el \"+1\" contradictorio ya no descarta el vuelo)", flights(r).length === 1 && r.unparsed.length === 0 && flights(r)[0].arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", `n=${flights(r).length}`);

// 7) Regresión diciembre 2026 + .ics v3.45 + tablas.
{
  const txt = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");
  const rDec = parseRoster(txt, O);
  check("Diciembre 2026: 24 eventos", rDec.events.length === 24, `n=${rDec.events.length}`);
  check("Diciembre 2026: 4 tramos sin interpretar", rDec.unparsed.length === 4, `n=${rDec.unparsed.length}`);
  check("Diciembre 2026: EK185 04:15Z->11:50Z", flights(rDec).find((f) => f.flightNum === "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z");
  const ics = generateICS(rDec.events);
  check("ICS v3.45: 24 eventos, CRLF, PRODID v3.45", (ics.match(/BEGIN:VEVENT/g) || []).length === 24 && ics.includes("PRODID:-//RosterCal v3.45//") && ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics));
  check("ICS v3.45: ninguna línea pasa de 75 octetos", Math.max(...ics.split("\r\n").map((l) => Buffer.byteLength(l, "utf8"))) <= 75);
  check("ICS v3.45: el duty DUTY no contamina diciembre (sin DUTY en el .ics)", !ics.includes("Duty (servicio"));
  const icsFile = readFileSync("/home/hatch/workspace/rostercal-mejorado/roster-ejemplo-dic2026.ics", "utf8");
  check("ICS de ejemplo en disco: PRODID v3.45 y 24 eventos", icsFile.includes("PRODID:-//RosterCal v3.45//") && (icsFile.match(/BEGIN:VEVENT/g) || []).length === 24);
}
import { AIRPORTS } from "/home/hatch/workspace/rostercal-mejorado/airports.js";
import { EVENT_CODES } from "/home/hatch/workspace/rostercal-mejorado/event_codes.js";
check("Tabla de aeropuertos: 238 destinos", Object.keys(AIRPORTS).length === 238, `n=${Object.keys(AIRPORTS).length}`);
check("La tabla tiene 117 códigos", Object.keys(EVENT_CODES).length === 117, `códigos=${Object.keys(EVENT_CODES).length}`);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 22 PASAN" : `\n${failures} PRUEBAS DEL CICLO 22 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
