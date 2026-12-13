// Ciclo 17 — parser: sufijos de zona pegados (GMT+4, 08:15Z, LT),
// horas de autobús/hotel/puerta que no son fin de servicio ni report,
// código SDO, y el fin de servicio con duración + autobús.
// Fallos reales cazados con una sonda de 35 casos antes de arreglarlos:
//  1) "08:15 GMT+4" y "12:50 UTC+4" se perdían enteros: el sufijo de
//     zona se quitaba pero quedaba el "+4" suelto, que rompía el regex
//     de vuelos igual que la abreviatura sola.
//  2) "08:15Z" / "12:50Z" (hora zulú pegada) se perdían enteros.
//  3) "08:15 LT" (local time) se perdía entero.
//  4) "Bus 15:00" detrás de un vuelo se leía como fin de servicio y el
//     evento terminaba 2 h 10 min tarde (14:00Z en vez de 11:50Z).
//  5) "Hotel check-in 15:00" detrás de un vuelo, igual: terminaba
//     14:00Z en vez de en la llegada.
//  6) "07:35 13:20 Bus 15:00" (duración + fin de servicio + autobús)
//     terminaba en la llegada con aviso: la limitación del ciclo 6
//     (con más de 2 horas no se adivinaba) ya no hace falta, porque la
//     duración se conoce por las horas de salida y llegada y la hora
//     del autobús se salta por su etiqueta.
//  7) "E-Gate 06:15" antes del vuelo se leía como report y el evento
//     empezaba 06:15 en vez de a la salida (02:15Z en vez de 04:15Z).
//  8) "E-Gate 06:15" detrás del vuelo, igual: se colaba como report
//     posicional y el evento empezaba 30 min antes.
//  9) "SDO" (Scheduled Day Off) quedaba como código no reconocido y el
//     día no se importaba.
// Decisiones documentadas: LDO no se añade (no hay base para saber qué
// es; añadirlo podría crear un falso libre). El tope de layover se
// mantiene en 7 días: una escala de más de 7 días no es una escala de
// un mismo viaje, son dos viajes distintos. "IST" y "HKT" siguen sin
// quitarse como sufijo de zona porque son códigos de aeropuerto.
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

// 1) Sufijos de zona pegados a la hora.
r = parseRoster("13-Dec-26 EK185 DXB 08:15 GMT+4 BCN 12:50", O);
check("GMT+4 pegado: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", `flights=${flights(r).length} dep=${flights(r)[0]?.depUTC?.toISOString()}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 UTC+4 BCN 12:50 CET+1", O);
check("UTC+4 y CET+1 pegados: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", `flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 UTC+04:00 BCN 12:50", O);
check("UTC+04:00 pegado: 1 vuelo 04:15Z", flights(r).length === 1 && flights(r)[0].depUTC.toISOString() === "2026-12-13T04:15:00.000Z", `flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15Z BCN 12:50Z", O);
check("Hora zulú 08:15Z/12:50Z: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", `flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15z BCN 12:50z", O);
check("Hora zulú en minúsculas: 1 vuelo", flights(r).length === 1, `flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 LT BCN 12:50 LT", O);
check("Sufijo LT: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", `flights=${flights(r).length}`);
r = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00 GMT +1", O);
check("GMT +1 con espacio: el +1 sigue siendo cambio de día (llegada 21:00Z 14 dic)", flights(r).length === 1 && flights(r)[0].arrUTC.toISOString() === "2026-12-14T21:00:00.000Z", `arr=${flights(r)[0]?.arrUTC?.toISOString()}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 GST BCN 12:50 CET", O);
check("GST/CET con espacio: sigue funcionando (ciclo 16)", flights(r).length === 1 && flights(r)[0].depUTC.toISOString() === "2026-12-13T04:15:00.000Z", `flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 (GMT+1)", O);
check("(GMT+1) entre paréntesis: sigue funcionando (ciclo 16)", flights(r).length === 1 && flights(r)[0].arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", `flights=${flights(r).length}`);

// 2) Autobús, hotel y puerta no son fin de servicio.
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Bus 15:00", O);
check("Bus 15:00 solo: termina en la llegada 11:50Z, no a las 14:00Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Hotel check-in 15:00", O);
check("Hotel check-in 15:00: termina en la llegada 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 07:35 13:20 Bus 15:00", O);
check("Duración + fin de servicio + bus: termina 12:20Z (fin de servicio, no bus ni llegada)", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.endUtc?.toISOString());
check("Duración + fin de servicio + bus: sin aviso de fin de servicio", r.warnings.length === 0, JSON.stringify(r.warnings));
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Gate Close 07:15", O);
check("Gate Close 07:15: termina en la llegada 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Shuttle 15:00", O);
check("Shuttle 15:00: termina en la llegada 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 07:35 13:20 14:00 15:00", O);
check("Demasiadas horas sueltas: sigue sin adivinarse (termina en la llegada, con aviso)", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z" && r.warnings.length === 1 && r.warnings[0].includes("fin de servicio"), `end=${flights(r)[0]?.endUtc?.toISOString()} warnings=${JSON.stringify(r.warnings)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 (07:35)", O);
check("Duración entre paréntesis: termina en la llegada 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 B777-300ER", O);
check("Avión tras la llegada: termina en la llegada 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());

// 3) eGate no es el report.
r = parseRoster("13-Dec-26 E-Gate 06:15 EK185 DXB 08:15 BCN 12:50", O);
check("E-Gate antes del vuelo: empieza en la salida 04:15Z, no a las 02:15Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z", flights(r)[0]?.startUtc?.toISOString());
check("E-Gate antes del vuelo: el eGate queda en la descripción", flights(r).length === 1 && /eGate 06:15/.test(flights(r)[0].description), flights(r)[0]?.description);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 E-Gate 06:15", O);
check("E-Gate detrás del vuelo: empieza en la salida 04:15Z, no a las 02:15Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 06:45 EK185 DXB 08:15 BCN 12:50", O);
check("Report antes del número: empieza 02:45Z (sigue funcionando)", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06:45 Duty End 13:20", O);
check("Report y Duty End etiquetados tras el vuelo: 02:45Z->12:20Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", `${flights(r)[0]?.startUtc?.toISOString()} -> ${flights(r)[0]?.endUtc?.toISOString()}`);

// 4) Código SDO; LDO y layover de 8 días, decisiones documentadas.
check("La tabla tiene 111 códigos (SDO dentro)", Object.keys(EVENT_CODES).length === 111, `códigos=${Object.keys(EVENT_CODES).length}`);
r = parseRoster("13-Dec-26 SDO", O);
check("SDO: día libre programado, día completo", r.events.length === 1 && r.events[0].isAllDay && r.events[0].category === "off", JSON.stringify(r.events.map((e) => e.summary)));
r = parseRoster("13-Dec-26 LDO", O);
check("LDO: sigue sin interpretarse (sin base para añadirlo)", r.events.length === 0 && r.unparsed.length === 1, `events=${r.events.length} unparsed=${r.unparsed.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n21-Dec-26 EK186 BCN 15:30 DXB 01:00", O);
check("Layover de 8 días: no se empareja (tope 7 días), los 2 vuelos sí se importan", r.events.filter((e) => e.kind === "layover").length === 0 && flights(r).length === 2, `layovers=${r.events.filter((e) => e.kind === "layover").length} flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", O);
check("Layover de 25:35: sigue generándose (ciclo 3)", r.events.filter((e) => e.kind === "layover").length === 1, `layovers=${r.events.filter((e) => e.kind === "layover").length}`);

// 5) La sonda del ciclo 17, casos que ya pasaban (pines para que no se rompan).
r = parseRoster("sáb 13 dic 26 EK185 DXB 08:15 BCN 12:50", O);
check("sáb 13 dic 26: 1 vuelo 04:15Z", flights(r).length === 1 && flights(r)[0].depUTC.toISOString() === "2026-12-13T04:15:00.000Z", `flights=${flights(r).length}`);
r = parseRoster("13-dic-26 EK185 DXB 08:15 BCN 12:50", O);
check("13-dic-26 en minúsculas: 1 vuelo", flights(r).length === 1, `flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 8:15 BCN 12:50", O);
check("Hora de un dígito 8:15: 1 vuelo 04:15Z", flights(r).length === 1 && flights(r)[0].depUTC.toISOString() === "2026-12-13T04:15:00.000Z", `flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 0815 BCN 1250", O);
check("Horas peladas 0815/1250: 1 vuelo 04:15Z", flights(r).length === 1 && flights(r)[0].depUTC.toISOString() === "2026-12-13T04:15:00.000Z", `flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 D/O", O);
check("D/O: día libre", r.events.length === 1 && r.events[0].isAllDay, `events=${r.events.length}`);
r = parseRoster("13-Dec-26 SBY 08:00-16:00", O);
check("SBY 08:00-16:00: standby 04:00Z-12:00Z", r.events.length === 1 && r.events[0].startUtc.toISOString() === "2026-12-13T04:00:00.000Z" && r.events[0].endUtc.toISOString() === "2026-12-13T12:00:00.000Z", `${r.events[0]?.startUtc?.toISOString()} -> ${r.events[0]?.endUtc?.toISOString()}`);
r = parseRoster("16-Dec-26 AJA1 06:45-15:30", O);
check("AJA1 solo con horas: 02:45Z-11:30Z", r.events.length === 1 && r.events[0].startUtc.toISOString() === "2026-12-16T02:45:00.000Z", `events=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Hotel Melia Sky Barcelona", O);
check("Hotel en la línea del vuelo: termina en la llegada 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Time Away 03d 11h17", O);
check("Time Away tras el vuelo: termina en la llegada 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Block Hours 33:28", O);
check("Block Hours tras el vuelo: termina en la llegada 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00 (+1)", O);
check("Llegada (+1): 21:00Z 14 dic", flights(r).length === 1 && flights(r)[0].arrUTC.toISOString() === "2026-12-14T21:00:00.000Z", flights(r)[0]?.arrUTC?.toISOString());
r = parseRoster("Dec 13 26 EK185 DXB 08:15 BCN 12:50", O);
check("Dec 13 26 (mes primero): 1 vuelo", flights(r).length === 1, `flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 MAT", O);
check("MAT: sigue sin interpretarse (decisión ciclo 9)", r.events.length === 0 && r.unparsed.length === 1, `events=${r.events.length} unparsed=${r.unparsed.length}`);
r = parseRoster("08-Mar-26 EK201 DXB 08:45 JFK 14:30", O);
check("EK201 DXB-JFK 8 mar 2026 (EDT): llegada 18:30Z", flights(r).length === 1 && flights(r)[0].arrUTC.toISOString() === "2026-03-08T18:30:00.000Z", flights(r)[0]?.arrUTC?.toISOString());
check("Tabla de aeropuertos: 238 destinos", Object.keys(AIRPORTS).length === 238, `n=${Object.keys(AIRPORTS).length}`);

// 6) Regresión diciembre 2026 + ICS v3.26.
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
check("ICS v3.26: 24 eventos, CRLF, PRODID v3.26", (ics.match(/BEGIN:VEVENT/g) || []).length === 24 && ics.includes("PRODID:-//RosterCal v3.26//") && ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics), `VEVENT=${(ics.match(/BEGIN:VEVENT/g) || []).length}`);
{
  const maxBytes = Math.max(...ics.split("\r\n").map((l) => new TextEncoder().encode(l).length));
  check("ICS v3.26: ninguna línea pasa de 75 octetos", maxBytes <= 75, `máx=${maxBytes}`);
}
const icsFile = readFileSync("/home/hatch/workspace/rostercal-mejorado/roster-ejemplo-dic2026.ics", "utf8");
check("ICS de ejemplo en disco: PRODID v3.26 y 24 eventos", icsFile.includes("PRODID:-//RosterCal v3.26//") && (icsFile.match(/BEGIN:VEVENT/g) || []).length === 24);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 17 PASAN" : `\n${failures} PRUEBAS DEL CICLO 17 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
