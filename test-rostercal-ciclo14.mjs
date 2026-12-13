// Ciclo 14 — parser: horas con "h", código SL, fin de servicio en orden
// inverso y etiquetas Departs/Arrives. Fallos reales cazados con tres
// sondas (21 + 13 + 7 casos) antes de arreglarlos:
//  1) "08h15" perdía el vuelo: el parser solo entendía ":" o ".".
//  2) "SL" solo quedaba como código no reconocido (baja por enfermedad).
//  3) "SL 21" se leía como baja al añadir "SL" a la tabla: el SL21
//     partido ya no se recomponía (cazado por las suites antiguas).
//  4) "… BCN 12:50 13:20 07:35" (fin de servicio antes que la duración)
//     terminaba en la llegada: solo se miraba la última hora.
//  5) "DXB Departs 08:15 BCN Arrives 12:50" y "DXB Dep. 08:15" rompían
//     la ruta: la etiqueta quedaba entre el aeropuerto y la hora.
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { readFileSync } from "node:fs";
import { EVENT_CODES } from "/home/hatch/workspace/rostercal-mejorado/event_codes.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const O = { defaultYear: 2026, defaultMonth: 11 };
const flights = (r) => r.events.filter((e) => e.kind === "flight");
let r;

// 1) Horas con "h" como separador
r = parseRoster("13-Dec-26 EK185 DXB 08h15 BCN 12h50", O);
check("08h15: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 06h45 185 DXB 08h15 BCN 12h50", O);
check("06h45 de report: empieza 02:45Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 EK383 DXB 08:15 HKG 19:05", O);
check("08:15 HKG no se toca: DXB-HKG 04:15Z->11:05Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:05:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Time Away 03d 11h17", O);
check("Time Away 11h17: termina en llegada 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());

// 2) Formatos que ya funcionaban y no deben romperse con la "h"
r = parseRoster("13-Dec-26 EK 185 DXB 08:15 BCN 12:50", O);
check("EK 185 con espacio: 1 vuelo", flights(r).length === 1, `got ${flights(r).length}`);
r = parseRoster("13-dec-26 ek185 dxb 08:15 bcn 12:50", O);
check("Todo en minúsculas: 1 vuelo", flights(r).length === 1, `got ${flights(r).length}`);
r = parseRoster("13 Dec '26 EK185 DXB 08:15 BCN 12:50", O);
check("Año con apóstrofo: vuelo en 2026", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", JSON.stringify(flights(r).map((f) => f.date)));
r = parseRoster("dom 13 dic 26 EK185 DXB 08:15 BCN 12:50", O);
check("dom 13 dic 26: 1 vuelo", flights(r).length === 1, `got ${flights(r).length}`);
r = parseRoster("Staff No. 497247 Name Adrià Casanovas Grade GR1 Fleet B777 Crew\n13-Dec-26 EK185 DXB 08:15 BCN 12:50", O);
check("Cabecera staff: solo 1 vuelo, sin avisos de GR1/B777", flights(r).length === 1 && r.unparsed.length === 0, `flights=${flights(r).length} unparsed=${JSON.stringify(r.unparsed.map((u) => u.reason))}`);
r = parseRoster("13-Dec-26 EK185 DXB 08.15 BCN 12.50", O);
check("Horas con punto: 1 vuelo 04:15Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Hotel Melia Sky Barcelona", O);
check("Hotel detrás del vuelo: llega 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 Check-in 06:45 EK185 DXB 08:15 BCN 12:50", O);
check("Check-in 06:45: empieza 02:45Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 Briefing 06:45 EK185 DXB 08:15 BCN 12:50", O);
check("Briefing 06:45: empieza 02:45Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("31-Dec-26 12:50 187 DXB 14:20 BCN 19:10\n01-Jan-27 19:40 188 BCN 20:40 DXB 06:10", O);
check("Dos meses en un pegado: EK188 en 2027", flights(r).length === 2 && flights(r)[1].date === "2027-01-01", JSON.stringify(flights(r).map((f) => f.date)));
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTotal Block Hours 33:28\nTime Away 03d 11h17", O);
check("Líneas de totales: 1 vuelo, sin avisos", flights(r).length === 1 && r.unparsed.length === 0, `flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 OFF\n14-Dec-26 AL", O);
check("OFF+AL: 2 días libres", r.events.filter((e) => e.category === "off").length === 2, `got ${r.events.length}`);
r = parseRoster("13-Dec-26\t\t185\tDXB\t08:15\tBCN\t12:50", O);
check("Tabs con celda vacía: 1 vuelo", flights(r).length === 1, `got ${flights(r).length}`);
r = parseRoster("13-Dec-2026 EK185 DXB 08:15 BCN 12:50", O);
check("13-Dec-2026: 1 vuelo en 2026", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", JSON.stringify(flights(r).map((f) => f.date)));
r = parseRoster("13-Dec-26 EK85 DXB 08:15 BCN 12:50", O);
check("EK85: 1 vuelo", flights(r).length === 1 && /EK85/.test(flights(r)[0].summary), JSON.stringify(flights(r).map((f) => f.summary)));
r = parseRoster("13-Dec-26 185 DXB 08:15 BCN 12:50 Duty End 1320 RPT 0645", O);
check("RPT 0645 detrás: 02:45Z->12:20Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", `${flights(r)[0]?.startUtc?.toISOString()} -> ${flights(r)[0]?.endUtc?.toISOString()}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n14-Dec-26 EK186 BCN 15:30 DXB 01:00 Hotel Melia Sky", O);
check("Layover con hotel: 2 vuelos + layover", flights(r).length === 2 && r.events.some((e) => e.kind === "layover"), `kinds=${JSON.stringify(r.events.map((e) => e.kind))}`);
r = parseRoster("13-Dec-26\nEK185\nDXB 08:15\nBCN 12:50", O);
check("Vuelo partido en 4 líneas: 1 vuelo", flights(r).length === 1, `got ${flights(r).length}`);
r = parseRoster("13-Dec-26\n06:45\n185 DXB 08:15 BCN 12:50", O);
check("Fecha/report/vuelo en líneas: empieza 02:45Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z", flights(r)[0]?.startUtc?.toISOString());

// 3) SL: baja por enfermedad, sin romper SL21
check("La tabla tiene 111 códigos (MED fuera, SL y SDO dentro)", Object.keys(EVENT_CODES).length === 111, `códigos=${Object.keys(EVENT_CODES).length}`);
r = parseRoster("13-Dec-26 SL", O);
check("SL solo: baja por enfermedad, no sin asignación", r.events.some((e) => e.category === "off") && r.unassignedDays.length === 0, JSON.stringify(r.events.map((e) => e.summary)));
r = parseRoster("13-Dec-26 SL 08:00", O);
check("SL 08:00: baja, no un standby SL0800", r.events.some((e) => e.category === "off" && /Baja/.test(e.summary)), JSON.stringify(r.events.map((e) => e.summary)));
r = parseRoster("13-Dec-26 SL 08:00-16:00", O);
check("SL 08:00-16:00: baja de día completo", r.events.some((e) => e.category === "off" && e.isAllDay), JSON.stringify(r.events.map((e) => e.summary)));
r = parseRoster("14-Dec-26 SL 21", O);
check("SL 21: se recompone como SL21 y queda sin interpretar", r.events.length === 0 && r.unparsed.length === 1 && /SL21/.test(r.unparsed[0].reason), JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster("14-Dec-26 SL21 08:00-16:00", O);
check("SL21 con rango: standby 04:00Z-12:00Z", r.events.some((e) => e.category === "standby" && e.startUtc?.toISOString() === "2026-12-14T04:00:00.000Z"), JSON.stringify(r.events.map((e) => [e.summary, e.startUtc?.toISOString()])));

// 4) Fin de servicio: orden inverso, autobús, duración sola, fuera de ventana
r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 13:20 07:35", O);
check("Duty+duración invertidos: termina 12:20Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20 Bus 15:00", O);
check("Bus 15:00: termina en el fin de servicio 12:20Z (ciclo 17: duración excluida y bus saltado por etiqueta)", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 13:20 14:00", O);
check("Dos horas en ventana: vale la primera (12:20Z)", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35", O);
check("Solo duración detrás: termina 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 18:00", O);
check("Hora fuera de ventana: termina 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 13:20", O);
check("Duty end normal: termina 12:20Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Duty End 13:20", O);
check("Duty End etiquetado: termina 12:20Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06:45", O);
check("Report etiquetado detrás: empieza 02:45Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z", flights(r)[0]?.startUtc?.toISOString());

// 5) Departs / Dep. / Arrives / Arr.
r = parseRoster("13-Dec-26 EK185 DXB Departs 08:15 BCN Arrives 12:50", O);
check("Departs/Arrives: 1 vuelo 04:15Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z", `got ${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB Dep. 08:15 BCN Arr. 12:50", O);
check("Dep./Arr.: 1 vuelo", flights(r).length === 1, `got ${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB Salida 08:15 BCN Llegada 12:50", O);
check("Salida/Llegada: 1 vuelo", flights(r).length === 1, `got ${flights(r).length}`);
r = parseRoster("Sat 13 Dec 2026 EK185 Departs Dubai 08:15 Arrives Barcelona 12:50", O);
check("Ciudades con nombre: avisa, no importa", flights(r).length === 0 && r.unparsed.length >= 1, `flights=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 (B77W)", O);
check("Avión al final (B77W): llega 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());

// 6) Diciembre 2026 sigue intacto + .ics v3.22
r = parseRoster(readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8"), { defaultYear: 2026, defaultMonth: 11 });
check("Diciembre 2026: 24 eventos", r.events.length === 24, `got ${r.events.length}`);
const ics = generateICS(r.events);
check("ICS generado: PRODID v3.22", ics.includes("PRODID:-//RosterCal v3.22//"));
check("ICS generado: CRLF, máx. 75 octetos por línea", ics.endsWith("\r\n") && Math.max(...ics.split("\r\n").map((l) => new TextEncoder().encode(l).length)) <= 75);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 14 PASAN" : `\n${failures} PRUEBAS DEL CICLO 14 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
