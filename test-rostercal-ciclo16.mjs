// Ciclo 16 — parser: vuelos cancelados (NO se importan), aviso de
// retraso, horas con sufijo de zona, fechas numéricas sin año, ruta
// primero, guiones como separadores, códigos ANL/SIC/VAC/TOIL, CKG/SSH,
// cruce diciembre -> enero sin año y rangos de horas que no son fin de
// servicio.
// Fallos reales cazados con una sonda de 35 casos antes de arreglarlos:
//  1) "13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED" (y con CANCELLED
//     antes, y "Cancelado") se importaba como un vuelo normal, sin
//     ningún aviso: la usuaria creería que vuela un día que no vuela.
//  2) "08:15 GST", "12:50 CET", "08:15 +04", "12:50 (GMT+1)" se
//     perdían enteros: el sufijo de zona rompía la lectura de la hora.
//  3) "13/12 EK185..." y "13.12 EK185..." se rechazaban como "sin
//     fechas": el formato numérico sin año no existía.
//  4) "DXB→BCN 08:15-12:50 EK185" (ruta primero) se perdía entero.
//  5) "13-Dec-26 — EK185 — DXB 08:15 — BCN 12:50" (guiones largos como
//     separadores) se perdía entero.
//  6) "DELAYED 09:30" se importaba con las horas viejas en silencio.
//  7) Los códigos ANL, SIC, VAC y TOIL quedaban sin interpretar.
//  8) CKG (Chongqing) y SSH (Sharm el-Sheij) faltaban en la tabla.
//  9) "01/01 EK188..." (y "01-Jan" sin año) caía en 2026 en vez de en
//     2027: el preajuste de runMonth ponía enero antes del bucle y la
//     comprobación del cambio de año nunca se disparaba.
// 10) "Training CANCELLED 14:00-16:00" detrás de un vuelo convertía el
//     14:00 de la formación en fin de servicio: el evento terminaba
//     1 h 10 min tarde.
// Decisiones documentadas: MAT y PAT siguen sin interpretarse (MAT es
// ambiguo y PAT es el aeropuerto de Patna); HOL, SAB y OF también (OF
// aparece en "ART OF SERVICE"); IST y HKT no se quitan como sufijo de
// zona porque son códigos de aeropuerto y la ruta no se inventa.
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { readFileSync } from "node:fs";
import { AIRPORTS } from "/home/hatch/workspace/rostercal-mejorado/airports.js";
import { EVENT_CODES } from "/home/hatch/workspace/rostercal-mejorado/event_codes.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const O = { defaultYear: 2026, defaultMonth: 11 };
const flights = (r) => r.events.filter((e) => e.kind === "flight");
let r;

// 1) Vuelos cancelados: NO se importan, van a `cancelled`, no bloquean
//    el resto del mes y el día no queda como "sin asignación".
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED", O);
check("CANCELLED detrás: 0 eventos, 1 cancelado EK185", r.events.length === 0 && r.cancelled.length === 1 && r.cancelled[0].flightNum === "EK185" && r.cancelled[0].origin === "DXB" && r.cancelled[0].destination === "BCN", `cancelled=${JSON.stringify(r.cancelled)}`);
check("CANCELLED detrás: ni sin interpretar ni sin asignación", r.unparsed.length === 0 && r.unassignedDays.length === 0, `unparsed=${r.unparsed.length} unassigned=${r.unassignedDays.length}`);
r = parseRoster("13-Dec-26 CANCELLED EK185 DXB 08:15 BCN 12:50", O);
check("CANCELLED antes: 0 eventos, 1 cancelado EK185", r.events.length === 0 && r.cancelled.length === 1 && r.cancelled[0].flightNum === "EK185", `cancelled=${JSON.stringify(r.cancelled)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Cancelado", O);
check("Cancelado en español: 1 cancelado", r.events.length === 0 && r.cancelled.length === 1 && r.cancelled[0].flightNum === "EK185", `cancelled=${JSON.stringify(r.cancelled)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 CNX", O);
check("CNX: 1 cancelado", r.events.length === 0 && r.cancelled.length === 1 && r.cancelled[0].flightNum === "EK185");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 07:35 13:20 CANCELLED", O);
check("CANCELLED con fin de servicio: 1 cancelado", r.events.length === 0 && r.cancelled.length === 1 && r.cancelled[0].flightNum === "EK185");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", O);
check("Cancelado + vuelo válido: 1 vuelo (EK186) y 1 cancelado", flights(r).length === 1 && flights(r)[0].flightNum === "EK186" && r.cancelled.length === 1 && r.cancelled[0].flightNum === "EK185" && r.unparsed.length === 0, `flights=${flights(r).map((f) => f.flightNum)} cancelled=${r.cancelled.map((c) => c.flightNum)}`);
r = parseRoster("18-Dec-26 EK538 DXB 22:50 AMD 04:30\nEK539 AMD 04:30 DXB 06:30 CANCELLED", O);
check("Turnaround con la 2ª pata cancelada: vuela EK538, cancela EK539", flights(r).length === 1 && flights(r)[0].flightNum === "EK538" && r.cancelled.length === 1 && r.cancelled[0].flightNum === "EK539" && r.events.length === 1, `flights=${flights(r).map((f) => f.flightNum)} cancelled=${r.cancelled.map((c) => c.flightNum)} events=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00 CANCELLED", O);
check("CANCELLED solo en la 2ª pata: EK185 vuela, EK186 cancela", flights(r).length === 1 && flights(r)[0].flightNum === "EK185" && r.cancelled.length === 1 && r.cancelled[0].flightNum === "EK186", `flights=${flights(r).map((f) => f.flightNum)} cancelled=${r.cancelled.map((c) => c.flightNum)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTraining CANCELLED 14:00-16:00", O);
check("Training CANCELLED no cancela el vuelo (y el rango no es fin de servicio)", flights(r).length === 1 && r.cancelled.length === 0 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", `cancelled=${r.cancelled.length} end=${flights(r)[0]?.endUtc?.toISOString()}`);

// 2) Retraso: se importa con las horas del roster y se avisa en ámbar.
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 DELAYED 09:30", O);
check("DELAYED detrás: 1 vuelo con las horas del roster + 1 aviso", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && r.warnings.length === 1 && /DELAYED/.test(r.warnings[0]), `warnings=${JSON.stringify(r.warnings)}`);
r = parseRoster("13-Dec-26 DELAYED EK185 DXB 08:15 BCN 12:50", O);
check("DELAYED antes: 1 vuelo + 1 aviso", flights(r).length === 1 && r.warnings.length === 1 && /DELAYED/.test(r.warnings[0]));
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Retrasado", O);
check("Retrasado en español: 1 vuelo + 1 aviso", flights(r).length === 1 && r.warnings.length === 1 && /DELAYED/.test(r.warnings[0]));
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED\n14-Dec-26 EK186 BCN 15:30 DXB 01:00 DELAYED", O);
check("Cancelado + retrasado en el mes: 1 vuelo, 1 cancelado, 1 aviso", flights(r).length === 1 && r.cancelled.length === 1 && r.warnings.length === 1 && /EK186/.test(r.warnings[0]) && !/EK185/.test(r.warnings[0]), `warnings=${JSON.stringify(r.warnings)}`);

// 3) Horas con sufijo de zona: se quita el sufijo, la hora es la local.
r = parseRoster("13-Dec-26 EK185 DXB 08:15 GST BCN 12:50 CET", O);
check("GST/CET: 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 +04 BCN 12:50 (GMT+1)", O);
check("+04 y (GMT+1): 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 (UTC+01:00)", O);
check("(UTC+01:00): 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 IST BCN 12:50", O);
check("IST no se quita (es el aeropuerto de Estambul): 0 vuelos, 1 sin interpretar", flights(r).length === 0 && r.unparsed.length === 1, `events=${r.events.length} unparsed=${r.unparsed.length}`);
r = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00 +1", O);
check("El +1 de día siguiente se conserva: llega 21:00Z 14 dic", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-14T21:00:00.000Z", flights(r)[0]?.endUtc?.toISOString());

// 4) Fecha numérica sin año: día/mes, año del contexto.
r = parseRoster("13/12 EK185 DXB 08:15 BCN 12:50", O);
check("13/12: 2026-12-13 04:15Z", flights(r).length === 1 && flights(r)[0].date === "2026-12-13" && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z", flights(r)[0]?.date);
r = parseRoster("13.12 EK185 DXB 08:15 BCN 12:50", O);
check("13.12: 2026-12-13", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", flights(r)[0]?.date);
r = parseRoster("13/12 EK185 DXB 08:15 BCN 12:50\n14/12 EK186 BCN 15:30 DXB 01:00", O);
check("13/12 + 14/12: 2 vuelos (y layover)", flights(r).length === 2 && flights(r)[0].date === "2026-12-13" && flights(r)[1].date === "2026-12-14", `dates=${flights(r).map((f) => f.date)}`);
r = parseRoster("13/12/2026 EK185 DXB 08:15 BCN 12:50", O);
check("13/12/2026 con año sigue igual: 2026-12-13", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", flights(r)[0]?.date);
r = parseRoster("12/13 EK185 DXB 08:15 BCN 12:50", O);
check("12/13 (mes 13) no es fecha: roster sin fechas", r.events.length === 0 && r.unparsed.length === 1 && /No se encontró ninguna fecha/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuration 03.05", O);
check("La duración 03.05 no crea un 3 de mayo fantasma", flights(r).length === 1 && r.events.length === 1 && r.unassignedDays.length === 0, `events=${r.events.length}`);

// 5) Cruce diciembre -> enero sin año explícito.
r = parseRoster("01/01 EK188 BCN 20:40 DXB 06:10", O);
check("01/01 sin año: 2027-01-01 19:40Z->02:10Z", flights(r).length === 1 && flights(r)[0].date === "2027-01-01" && flights(r)[0].startUtc.toISOString() === "2027-01-01T19:40:00.000Z" && flights(r)[0].endUtc.toISOString() === "2027-01-02T02:10:00.000Z", flights(r)[0]?.date);
r = parseRoster("01-Jan EK188 BCN 20:40 DXB 06:10", O);
check("01-Jan sin año: también 2027-01-01", flights(r).length === 1 && flights(r)[0].date === "2027-01-01", flights(r)[0]?.date);
r = parseRoster("13-Dec EK185 DXB 08:15 BCN 12:50\n01-Jan EK188 BCN 20:40 DXB 06:10", O);
check("13-Dec + 01-Jan sin año: 2026 y 2027", flights(r).length === 2 && flights(r)[0].date === "2026-12-13" && flights(r)[1].date === "2027-01-01", `dates=${flights(r).map((f) => f.date)}`);

// 6) Ruta primero y guiones como separadores.
r = parseRoster("13-Dec-26 DXB-BCN 08:15-12:50 EK185", O);
check("Ruta primero DXB-BCN ... EK185: 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 DXB→BCN 08:15–12:50 EK185", O);
check("Ruta primero con flecha y guiones largos: 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z");
r = parseRoster("13-Dec-26 DXB-BCN 08:15-12:50", O);
check("Ruta primero sin número EK: 0 vuelos, 1 sin interpretar", flights(r).length === 0 && r.unparsed.length === 1, `events=${r.events.length} unparsed=${r.unparsed.length}`);
r = parseRoster("13-Dec-26 - EK185 - DXB 08:15 - BCN 12:50", O);
check("Guiones como separadores: 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB - BCN 08:15 - 12:50", O);
check("Ruta con guion (reH) sigue igual: 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z");
r = parseRoster("06-Dec-26 - 11-Dec-26 LV", O);
check("El rango con guiones sigue expandiendo 6 días LV", r.events.length === 6 && r.unparsed.length === 0, `events=${r.events.length}`);

// 7) Rangos de horas detrás de un vuelo no son fin de servicio.
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 07:35 13:20\nTraining 14:00-16:00", O);
check("Fin de servicio 13:20 + rango de formación: termina 12:20Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 13:20 07:35", O);
check("Fin de servicio en orden inverso sigue igual: 12:20Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.endUtc?.toISOString());

// 8) Códigos nuevos y decisiones de no añadir.
for (const code of ["ANL", "SIC", "VAC", "TOIL"]) {
  r = parseRoster(`13-Dec-26 ${code}`, O);
  check(`Código ${code}: 1 evento libre de día completo`, r.events.length === 1 && r.events[0].category === "off" && r.events[0].isAllDay === true && r.unparsed.length === 0, `events=${r.events.length} unparsed=${r.unparsed.length}`);
}
for (const code of ["MAT", "PAT", "HOL", "SAB", "RST"]) {
  r = parseRoster(`13-Dec-26 ${code}`, O);
  check(`Código ${code}: sigue sin interpretarse (decisión documentada)`, r.events.length === 0 && r.unparsed.length === 1, `events=${r.events.length} unparsed=${r.unparsed.length}`);
}
r = parseRoster("13-Dec-26 OF", O);
check("OF: ni libre ni sin interpretar (es parte de ART OF SERVICE)", r.events.length === 0 && r.unparsed.length === 0 && r.unassignedDays.length === 1, `events=${r.events.length} unparsed=${r.unparsed.length} unassigned=${r.unassignedDays.length}`);
check("La tabla tiene 111 códigos", Object.keys(EVENT_CODES).length === 111, `códigos=${Object.keys(EVENT_CODES).length}`);

// 9) Aeropuertos nuevos: CKG y SSH (con su cambio de hora).
check("Tabla de aeropuertos: 238 destinos", Object.keys(AIRPORTS).length === 238, `n=${Object.keys(AIRPORTS).length}`);
r = parseRoster("13-Dec-26 EK306 DXB 09:00 CKG 20:30", O);
check("CKG Chongqing: 05:00Z->12:30Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T05:00:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:30:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Jan-27 EK923 DXB 09:00 SSH 11:00", O);
check("SSH enero (+2): 05:00Z->09:00Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2027-01-13T05:00:00.000Z" && flights(r)[0].endUtc.toISOString() === "2027-01-13T09:00:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Jul-26 EK923 DXB 09:00 SSH 11:00", O);
check("SSH julio (+3, horario de verano): 05:00Z->08:00Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-07-13T05:00:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-07-13T08:00:00.000Z", flights(r)[0]?.endUtc?.toISOString());

// 10) Regresión diciembre 2026 + ICS v3.27.
const txt = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");
r = parseRoster(txt, O);
const byNum = {};
for (const f of flights(r)) byNum[f.flightNum] = f;
check("Dic 2026: EK215 report 03:00Z, salida 04:45Z, llegada 22:14Z, fin 22:44Z", byNum["EK215"]?.startUtc.toISOString() === "2026-11-30T03:00:00.000Z" && byNum["EK215"]?.depUTC.toISOString() === "2026-11-30T04:45:00.000Z" && byNum["EK215"]?.arrUTC.toISOString() === "2026-11-30T22:14:00.000Z" && byNum["EK215"]?.endUtc.toISOString() === "2026-11-30T22:44:00.000Z", byNum["EK215"]?.startUtc?.toISOString());
check("Dic 2026: EK185 report 02:45Z, salida 04:15Z, llegada 11:50Z, fin 12:20Z", byNum["EK185"]?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && byNum["EK185"]?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && byNum["EK185"]?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z" && byNum["EK185"]?.endUtc.toISOString() === "2026-12-13T12:20:00.000Z");
check("Dic 2026: EK186 report 13:25Z, salida 14:30Z, llegada 21:00Z, fin 21:30Z", byNum["EK186"]?.startUtc.toISOString() === "2026-12-14T13:25:00.000Z" && byNum["EK186"]?.depUTC.toISOString() === "2026-12-14T14:30:00.000Z" && byNum["EK186"]?.arrUTC.toISOString() === "2026-12-14T21:00:00.000Z" && byNum["EK186"]?.endUtc.toISOString() === "2026-12-14T21:30:00.000Z");
check("Dic 2026: EK220 01:20Z->15:10Z 28 dic", byNum["EK220"]?.startUtc.toISOString() === "2026-12-28T01:20:00.000Z" && byNum["EK220"]?.endUtc.toISOString() === "2026-12-28T15:10:00.000Z");
check("Dic 2026: EK188 19:40Z 1 ene->02:10Z 2 ene", byNum["EK188"]?.startUtc.toISOString() === "2027-01-01T19:40:00.000Z" && byNum["EK188"]?.endUtc.toISOString() === "2027-01-02T02:10:00.000Z");
check("Dic 2026: 4 sin interpretar (llegadas no verificadas, no se inventan)", r.unparsed.length === 4, `unparsed=${r.unparsed.length}`);
check("Dic 2026: 0 cancelados en el roster de ejemplo", r.cancelled.length === 0, `cancelled=${r.cancelled.length}`);
const ics = generateICS(r.events);
check("ICS v3.27: 24 eventos, CRLF, PRODID v3.27", (ics.match(/BEGIN:VEVENT/g) || []).length === 24 && ics.includes("PRODID:-//RosterCal v3.27//") && ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics), `VEVENT=${(ics.match(/BEGIN:VEVENT/g) || []).length}`);
{
  const maxBytes = Math.max(...ics.split("\r\n").map((l) => new TextEncoder().encode(l).length));
  check("ICS v3.27: ninguna línea pasa de 75 octetos", maxBytes <= 75, `máx=${maxBytes}`);
}
const icsFile = readFileSync("/home/hatch/workspace/rostercal-mejorado/roster-ejemplo-dic2026.ics", "utf8");
check("ICS de ejemplo en disco: PRODID v3.27 y 24 eventos", icsFile.includes("PRODID:-//RosterCal v3.27//") && (icsFile.match(/BEGIN:VEVENT/g) || []).length === 24);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 16 PASAN" : `\n${failures} PRUEBAS DEL CICLO 16 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
