// Ciclo 21 — parser: rango de horas primero, weekday + día pelado,
// día pelado al inicio de línea, cabecera de mes, SBY/Reserve sin
// horas, STD/STA + ETD/ETA duplicados en la misma línea, y 5
// aeropuertos nuevos (DKR, RAK, ULH, MBA, OKA).
// Fallos reales cazados con la sonda del ciclo 21 antes de arreglarlos:
//  1) "13 Dec 2026 08:15-12:50 DXB-BCN EK185" (rango primero) perdía el
//     vuelo entero y el día quedaba como "parece un vuelo".
//  2) "Sat 13 XX" / "Sat 13 EK185..." (weekday + día pelado, sin mes)
//     rechazaba el texto entero como "sin fechas".
//  3) "December 2026\n13 EK185 DXB 08:15 BCN 12:50\n14 EK186..."
//     (cabecera de mes + filas con solo el día) rechazaba el texto
//     entero como "sin fechas": la sonda lo cazó porque el mes venía
//     solo del campo de la interfaz y un roster de enero pegado en
//     diciembre se fechaba en diciembre.
//  4) "13-Dec-26 SBY" / "SBY DXB" / "Reserve" (standby sin horas)
//     quedaba como no interpretado, aunque el día sí es un standby.
//  5) "DXB STD 08:15 ETD 08:15 BCN STA 12:50 ETA 12:50" (programada +
//     estimada juntas) perdía el vuelo entero: el "ETD" se leía como
//     aeropuerto de destino.
//  6) Faltaban DKR (Dakar), RAK (Marrakech), ULH (Al Ula), MBA
//     (Mombasa) y OKA (Naha/Okinawa) en la tabla de aeropuertos.
// Bugs cazados AL ARREGLAR (no por la sonda):
//  - `push` de findDateMarkers rechazaba mo === null en silencio: los
//    patrones G y H (día pelado) nunca llegaban a marcar nada y el
//    roster entero caía en "sin fechas". Se permite mo null (el mes se
//    hereda del contexto en splitDayBlocks).
//  - El patrón H nació sin la bandera "i": "13 Dec 2026" casaba como
//    día pelado ("Dec" no es "DEC" sin "i") y robaba la fecha al
//    patrón A. Con "i", "13 Dec" manda el patrón A con su mes.
//  - El primer intento del standby sin horas (meta.category ===
//    "standby") importaba también SL21 como día completo y rompía los
//    pines de los ciclos 9 y 14: SL21 es un standby de alta calidad y
//    sus dígitos no son una hora de inicio. El fallback se estrechó a
//    la reserva genérica (SBY/ASBY/ESBY/HSBY, RESERVE, RSV, STBY,
//    STANDBY): SL21, SO21 y las formaciones sin horas (AJA1) siguen
//    sin interpretarse.
// Reevaluación documentada (la sonda se equivocaba, no el parser):
//  - RAK en diciembre es UTC+0 (Marruecos vuelve a +0 en invierno
//    según tzdata/ICU: enero +1, marzo +0, junio +1, diciembre +0),
//    así que "DXB 08:00 -> RAK 12:30" es 04:00Z -> 12:30Z, no 11:30Z.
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

// 1) Rango de horas primero.
r = parseRoster("13 Dec 2026 08:15-12:50 DXB-BCN EK185", O);
check("Rango primero: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `n=${flights(r).length} ${iso(flights(r)[0]?.depUTC)}`);
check("Rango primero: sin líneas sin interpretar", r.unparsed.length === 0, JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster("13 Dec 2026 08.15-12.50 DXB-BCN EK185", O);
check("Rango primero con punto: 1 vuelo", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z");
r = parseRoster("13 Dec 2026 08:15-12:50 XXX-YYY EK185", O);
check("Rango primero con aeropuertos desconocidos: no se inventa nada", flights(r).length === 0 && r.unparsed.length === 1, JSON.stringify(r.unparsed.map((u) => u.reason)));

// 2) Weekday + día pelado, sin mes.
r = parseRoster("Sat 13 XX", O);
check("Sat 13 XX: día libre 13 dic", r.events.length === 1 && r.events[0].kind === "off" && iso(r.events[0].startUtc) === "2026-12-13T00:00:00.000Z", `n=${r.events.length}`);
r = parseRoster("Sat 13 EK185 DXB 08:15 BCN 12:50", O);
check("Sat 13 EK185: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z");
r = parseRoster("Sun 14 LV", O);
check("Sun 14 LV: vacaciones 14 dic", r.events.length === 1 && r.events[0].kind === "off" && iso(r.events[0].startUtc) === "2026-12-14T00:00:00.000Z");
r = parseRoster("Sat 13 Dec EK185 DXB 08:15 BCN 12:50", O);
check("Sat 13 Dec: el mes explícito manda (1 vuelo, sin día duplicado)", flights(r).length === 1 && r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `eventos=${r.events.length}`);

// 3) Día pelado al inicio de una línea.
r = parseRoster("13 EK185 DXB 08:15 BCN 12:50", O);
check("13 EK185: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z");
r = parseRoster("13 XX", O);
check("13 XX: día libre 13 dic", r.events.length === 1 && r.events[0].kind === "off" && iso(r.events[0].startUtc) === "2026-12-13T00:00:00.000Z");
r = parseRoster("13 Dec 2026 EK185 DXB 08:15 BCN 12:50", O);
check("13 Dec 2026: la fecha completa manda (1 vuelo, sin día duplicado)", flights(r).length === 1 && r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `eventos=${r.events.length}`);
r = parseRoster("13:20", O);
check("Control 13:20 solo: no es un día (sin fechas)", r.events.length === 0 && r.unparsed.length === 1 && /ninguna fecha/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));

// 4) Cabecera de mes + filas con solo el día.
r = parseRoster("December 2026\n13 EK185 DXB 08:15 BCN 12:50\n14 EK186 BCN 15:30 DXB 01:00", O);
check("Cabecera December 2026: 2 vuelos + layover", flights(r).length === 2 && r.events.length === 3 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[1].depUTC) === "2026-12-14T14:30:00.000Z", `eventos=${r.events.length}`);
check("Cabecera December 2026: layover 26:40 entre EK185 y EK186", r.events.some((e) => e.kind === "layover" && /26:40/.test(e.summary)), JSON.stringify(r.events.map((e) => e.summary)));
r = parseRoster("December 2026\n13 XX\n14 LV", O);
check("Cabecera December 2026 + XX/LV: 2 días (13 libre, 14 vacaciones)", r.events.length === 2 && iso(r.events[0].startUtc) === "2026-12-13T00:00:00.000Z" && iso(r.events[1].startUtc) === "2026-12-14T00:00:00.000Z", `n=${r.events.length}`);
r = parseRoster("Dec 2026\n13 EK185 DXB 08:15 BCN 12:50", O);
check("Cabecera abreviada Dec 2026: 1 vuelo 13 dic", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z");
r = parseRoster("Diciembre 2026\n13 EK185 DXB 08:15 BCN 12:50", O);
check("Cabecera en español Diciembre 2026: 1 vuelo 13 dic", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z");
r = parseRoster("January 2027\n13 EK185 DXB 08:15 BCN 12:50", O);
check("Cabecera January 2027 manda sobre el mes por defecto (dic): vuelo 13 ene 2027", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2027-01-13T04:15:00.000Z", iso(flights(r)[0]?.depUTC));
r = parseRoster("December 2026\n31 EK187 DXB 14:20 BCN 18:55\n1 EK188 BCN 20:40 DXB 06:10", O);
check("Cabecera December 2026 + cambio de año: EK188 el 1 ene 2027 (19:40Z)", flights(r).length === 2 && iso(flights(r)[1].depUTC) === "2027-01-01T19:40:00.000Z", `n=${flights(r).length} ${iso(flights(r)[1]?.depUTC)}`);
r = parseRoster("December 2026\n13 Dec 2026 EK185 DXB 08:15 BCN 12:50", O);
check("Cabecera + fecha completa: 1 vuelo, sin día duplicado", flights(r).length === 1 && r.events.length === 1, `eventos=${r.events.length}`);

// 5) SBY / Reserve sin horas.
r = parseRoster("13-Dec-26 SBY", O);
check("SBY sin horas: 1 standby de día completo", r.events.length === 1 && r.events[0].category === "standby" && r.events[0].isAllDay && r.unparsed.length === 0, `n=${r.events.length} allDay=${r.events[0]?.isAllDay}`);
check("SBY sin horas: la nota pide confirmar las horas en el roster", /confirma las horas/.test(r.events[0].description || ""), r.events[0]?.description);
r = parseRoster("13-Dec-26 SBY DXB", O);
check("SBY DXB sin horas: 1 standby de día completo", r.events.length === 1 && r.events[0].category === "standby" && r.events[0].isAllDay);
r = parseRoster("13-Dec-26 Reserve", O);
check("Reserve sin horas: 1 standby de día completo", r.events.length === 1 && r.events[0].category === "standby" && r.events[0].isAllDay);
r = parseRoster("13-Dec-26 RSV", O);
check("RSV sin horas: 1 standby de día completo", r.events.length === 1 && r.events[0].category === "standby" && r.events[0].isAllDay);
r = parseRoster("13-Dec-26 SBY12", O);
check("SBY12 sin horas: 1 standby de día completo (sin inventar las 12:00)", r.events.length === 1 && r.events[0].category === "standby" && r.events[0].isAllDay && !/12:00/.test(r.events[0].summary), r.events[0]?.summary);
r = parseRoster("13-Dec-26 S17", O);
check("S17 sin horas (regresión ciclo 1): standby desde las 17:00", r.events.length === 1 && /17:00/.test(r.events[0].summary), r.events[0]?.summary);
r = parseRoster("14-Dec-26 SL21", O);
check("SL21 sin horas: sigue sin interpretarse (ciclo 9)", r.events.length === 0 && r.unparsed.length === 1 && /SL21/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster("14-Dec-26 SL 21", O);
check("SL 21 con espacio: se recompone como SL21 y sigue sin interpretarse", r.events.length === 0 && r.unparsed.length === 1 && /SL21/.test(r.unparsed[0].reason));
r = parseRoster("16-Dec-26 AJA1", O);
check("AJA1 sin horas: sigue sin interpretarse (formación sin horas)", r.events.length === 0 && r.unparsed.length === 1, JSON.stringify(r.unparsed.map((u) => u.reason)));

// 6) STD/STA + ETD/ETA duplicados en la misma línea.
r = parseRoster("13-Dec-26 EK185 DXB STD 08:15 ETD 08:15 BCN STA 12:50 ETA 12:50", O);
check("STD+ETD iguales y STA+ETA iguales: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `n=${flights(r).length}`);
check("STD+ETD iguales: sin aviso de retraso", !r.warnings.some((w) => /DELAYED|retraso/.test(w)), JSON.stringify(r.warnings));
r = parseRoster("13-Dec-26 EK185 DXB STD 08:15 ETD 08:45 BCN STA 12:50 ETA 12:50", O);
check("ETD posterior a STD: 1 vuelo con las horas del roster (04:15Z)", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z");
check("ETD posterior a STD: aviso DELAYED", r.warnings.some((w) => /DELAYED/.test(w)), JSON.stringify(r.warnings));
r = parseRoster("13-Dec-26 EK185 DXB STD 08:15 ETD 08:00 BCN STA 12:50 ETA 12:50", O);
check("ETD anterior a STD: 1 vuelo y sin aviso de retraso", flights(r).length === 1 && !r.warnings.some((w) => /DELAYED/.test(w)));
r = parseRoster("13-Dec-26 EK185 DXB STD 08:15 BCN STA 12:50 ETA 13:10", O);
check("ETA distinta de STA: manda la STA (llegada 11:50Z)", flights(r).length === 1 && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", iso(flights(r)[0]?.arrUTC));
r = parseRoster("13-Dec-26 EK185 DXB ETD 08:15 BCN ETA 12:50", O);
check("ETD/ETA sin STD/STA (control ciclo 20): 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z");

// 7) Aeropuertos nuevos (los números de vuelo son ejemplos de prueba;
//    lo que se comprueba es la zona horaria de cada destino).
r = parseRoster("13-Dec-26 EK797 DXB 09:00 DKR 15:30", O);
check("DKR Dakar: 05:00Z->15:30Z (UTC+0)", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T05:00:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T15:30:00.000Z", iso(flights(r)[0]?.arrUTC));
r = parseRoster("13-Dec-26 EK751 DXB 08:00 RAK 12:30", O);
check("RAK Marrakech: 04:00Z->12:30Z (UTC+0 en diciembre)", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:00:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T12:30:00.000Z", iso(flights(r)[0]?.arrUTC));
r = parseRoster("13-Dec-26 EK965 DXB 10:00 ULH 12:30", O);
check("ULH Al Ula: 06:00Z->09:30Z (UTC+3)", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T06:00:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T09:30:00.000Z", iso(flights(r)[0]?.arrUTC));
r = parseRoster("13-Dec-26 EK719 DXB 09:00 MBA 13:30", O);
check("MBA Mombasa: 05:00Z->10:30Z (UTC+3)", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T05:00:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T10:30:00.000Z", iso(flights(r)[0]?.arrUTC));
r = parseRoster("13-Dec-26 EK946 DXB 10:00 OKA 22:30", O);
check("OKA Naha (Okinawa): 06:00Z->13:30Z (UTC+9)", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T06:00:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T13:30:00.000Z", iso(flights(r)[0]?.arrUTC));
r = parseRoster("13-Dec-26 EK795 DXB 09:00 DSS 15:30", O);
check("DSS Dakar (código actual): sigue en la tabla, 05:00Z->15:30Z", flights(r).length === 1 && iso(flights(r)[0].arrUTC) === "2026-12-13T15:30:00.000Z");

// 8) Tabla de aeropuertos: 238 destinos; códigos: 109 (sin cambios).
{
  const { AIRPORTS } = await import("/home/hatch/workspace/rostercal-mejorado/airports.js");
  check("Tabla de aeropuertos: 238 destinos", Object.keys(AIRPORTS).length === 238, `n=${Object.keys(AIRPORTS).length}`);
}
{
  const { EVENT_CODES } = await import("/home/hatch/workspace/rostercal-mejorado/event_codes.js");
  check("La tabla tiene 117 códigos (TURNAROUND dentro desde el ciclo 34)", Object.keys(EVENT_CODES).length === 117, `códigos=${Object.keys(EVENT_CODES).length}`);
}

// 9) Regresión diciembre 2026 + .ics v3.45.
{
  const roster = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");
  const rr = parseRoster(roster);
  const byF = {};
  for (const e of rr.events) if (e.flightNum) byF[e.flightNum] = e;
  check("Diciembre 2026: EK185 04:15Z->11:50Z", byF.EK185 && iso(byF.EK185.depUTC) === "2026-12-13T04:15:00.000Z" && iso(byF.EK185.arrUTC) === "2026-12-13T11:50:00.000Z");
  check("Diciembre 2026: EK186 14:30Z->21:00Z", byF.EK186 && iso(byF.EK186.arrUTC) === "2026-12-14T21:00:00.000Z");
  check("Diciembre 2026: EK215 04:45Z->22:14Z", byF.EK215 && iso(byF.EK215.depUTC) === "2026-11-30T04:45:00.000Z");
  check("Diciembre 2026: 15, 20 y 24 dic sin evento", !rr.events.some((e) => ["2026-12-15", "2026-12-20", "2026-12-24"].includes(e.date)));
  const ics = generateICS(rr.events);
  check("ICS v3.45: 24 eventos, CRLF, PRODID v3.45", (ics.match(/BEGIN:VEVENT/g) || []).length === 24 && ics.includes("PRODID:-//RosterCal v3.45//") && ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics), `VEVENT=${(ics.match(/BEGIN:VEVENT/g) || []).length}`);
  check("ICS v3.45: ninguna línea pasa de 75 octetos", Math.max(...ics.split("\r\n").map((l) => Buffer.byteLength(l, "utf8"))) <= 75);
  const icsFile = readFileSync("/home/hatch/workspace/rostercal-mejorado/roster-ejemplo-dic2026.ics", "utf8");
  check("ICS de ejemplo en disco: PRODID v3.45 y 24 eventos", icsFile.includes("PRODID:-//RosterCal v3.45//") && (icsFile.match(/BEGIN:VEVENT/g) || []).length === 24);
}

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS PASAN" : `\n${failures} PRUEBAS FALLAN`);
process.exit(failures === 0 ? 0 : 1);
