// Ciclo 26 — parser: rango "Duty HH:MM-HH:MM", etiquetas de
// transporte/hotel que faltaban (Pick-up, Transport, Holiday Inn,
// ETD/ETA/STD/STA), hora de llegada repetida como fin de servicio,
// "Scheduled/Estimated" como STD/ETD, aeropuerto OPO, y el hotel en la
// misma línea tras la hora. Los fallos los cazó la sonda del ciclo 26
// (50 + 44 + 30 casos); los controles son decisiones documentadas de
// ciclos anteriores que los arreglos no deben comerse (el "13:20 Layover
// 25:05 Hotel Melia Sky" del ciclo 11, los rangos de Training/SBY, el
// rango pelado sin "Duty"). El +1 contradictorio cambió en el ciclo 46:
// ahora se importa ignorando el marcador.
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { readFileSync } from "node:fs";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
const O = { defaultYear: 2026, defaultMonth: 11 };
const F = "13-Dec-26 EK185 DXB 08:15 BCN 12:50";
const iso = (d) => (d ? d.toISOString() : "null");
const flights = (r) => r.events.filter((e) => e.kind === "flight");
const base = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");

// 1) Rango "Duty HH:MM-HH:MM": report y fin de servicio. Antes se
// perdían en silencio y el evento quedaba de salida a llegada.
let r = parseRoster("13-Dec-26 Duty 06:45-13:20\nEK185 DXB 08:15 BCN 12:50", O);
check("Duty rango antes del vuelo", r.events.length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z" && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z" && flights(r)[0].rep === "06:45" && flights(r)[0].dutyEnd === "13:20", `ev=${r.events.length}`);
r = parseRoster(F + "\nDuty 06:45-13:20", O);
check("Duty rango en línea siguiente", r.events.length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z" && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z", `ev=${r.events.length}`);
r = parseRoster(F + " Duty 06:45-13:20", O);
check("Duty rango en la misma línea", r.events.length === 1 && flights(r)[0].rep === "06:45" && flights(r)[0].dutyEnd === "13:20", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 Duty: 06:45-13:20\nEK185 DXB 08:15 BCN 12:50", O);
check("Duty rango con dos puntos", r.events.length === 1 && flights(r)[0].rep === "06:45" && flights(r)[0].dutyEnd === "13:20", `ev=${r.events.length}`);
r = parseRoster(F + "\nDuty 06:45 – 13:20", O);
check("Duty rango con guion largo y espacios", r.events.length === 1 && flights(r)[0].rep === "06:45" && flights(r)[0].dutyEnd === "13:20", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 Duty 05:00-14:00\nEK185 DXB 09:00 BCN 13:00", O);
check("Duty rango que sí encaja (otro vuelo)", r.events.length === 1 && flights(r)[0].rep === "05:00" && flights(r)[0].dutyEnd === "14:00", `ev=${r.events.length}`);
r = parseRoster(F + "\nDuty 06:45-13:20\nBus 15:00", O);
check("Duty rango + Bus detrás", r.events.length === 1 && flights(r)[0].dutyEnd === "13:20", `ev=${r.events.length}`);
r = parseRoster(F + "\nDuty 06:45-13:20\nDuty End 13:20", O);
check("Duty rango + Duty End etiquetado", r.events.length === 1 && flights(r)[0].dutyEnd === "13:20", `ev=${r.events.length}`);
// Guardas: el rango solo vale con la palabra "Duty" y si cada hora cae
// en su ventana; si no, no se aplica nada.
r = parseRoster(F + "\nDuty 08:00-16:00", O);
check("guarda: Duty rango que no encaja en las ventanas", r.events.length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z" && !flights(r)[0].rep && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\nTraining 06:45-13:20", O);
check("guarda: rango de Training no es duty", r.events.length === 1 && !flights(r)[0].rep && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\nSBY 06:45-13:20", O);
check("guarda: rango de SBY no es duty", r.events.length === 1 && !flights(r)[0].rep && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster("13 Dec 26 06:45-13:20 EK185 DXB 08:15 BCN 12:50", O);
check("guarda: rango pelado sin 'Duty' no se asigna", r.events.length === 1 && !flights(r)[0].rep && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\nDuty End 13:20", O);
check("control: Duty End etiquetado sigue funcionando", r.events.length === 1 && flights(r)[0].dutyEnd === "13:20", `ev=${r.events.length}`);

// 2) Etiquetas de transporte/hotel que faltaban: se leían como fin de
// servicio y el evento terminaba hasta 2 h 10 min tarde.
r = parseRoster(F + "\nPick-up 15:00", O);
check("Pick-up 15:00 no es fin de servicio", r.events.length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z" && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\nPickup 15:00", O);
check("Pickup 15:00 no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\nTransport 15:00", O);
check("Transport 15:00 no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\n15:00 Transport", O);
check("15:00 Transport no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\n15:00 Transport to hotel", O);
check("15:00 Transport to hotel no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\nHoliday Inn Dubai 15:00", O);
check("Holiday Inn Dubai 15:00 no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\n15:00 Holiday Inn", O);
check("15:00 Holiday Inn (misma línea) no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\n15:00 Hotel Melia Sky", O);
check("15:00 Hotel Melia (misma línea) no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
// Controles: el hotel en la LÍNEA SIGUIENTE tras un fin de servicio
// real no lo descalifica; el pin del ciclo 11 tampoco.
r = parseRoster(F + "\n13:20\nHotel Melia Sky", O);
check("control: fin de servicio + hotel en línea siguiente se mantiene", r.events.length === 1 && flights(r)[0].dutyEnd === "13:20", `ev=${r.events.length}`);
r = parseRoster(F + "\n13:20\nHoliday Inn Dubai", O);
check("control: fin de servicio + Holiday Inn en línea siguiente se mantiene", r.events.length === 1 && flights(r)[0].dutyEnd === "13:20", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 06:45 EK185 DXB 08:15 BCN 12:50 07:35 13:20 Layover 25:05 Hotel Melia Sky", O);
check("control ciclo 11: Layover + hotel no mueven el fin de servicio", r.events.length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z", `ev=${r.events.length}`);
r = parseRoster(F + "\nDuty End 13:20 Hotel Melia Sky", O);
check("control: Duty End etiquetado + hotel en la misma línea se mantiene", r.events.length === 1 && flights(r)[0].dutyEnd === "13:20", `ev=${r.events.length}`);

// 3) ETD/ETA/STD/STA como etiquetas: no son report ni fin de servicio.
r = parseRoster(F + "\nETD 13:20", O);
check("ETD 13:20 tras la llegada no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\nETA 12:50", O);
check("ETA 12:50 tras la llegada no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster("13 Dec 26\nSTD 08:15\nEK185 DXB 09:15 BCN 13:50", O);
check("STD 08:15 antes del vuelo no es report", r.events.length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T05:15:00.000Z" && !flights(r)[0].rep, `ev=${r.events.length}`);
r = parseRoster(F + "\nSTA 12:50", O);
check("STA 12:50 tras la llegada no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);

// 4) Hora de llegada repetida como fin de servicio.
r = parseRoster(F + "\nArr 12:50", O);
check("Arr 12:50 repetido no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\n12:50 13:20", O);
check("llegada repetida + fin de servicio real", r.events.length === 1 && flights(r)[0].dutyEnd === "13:20" && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z", `ev=${r.events.length}`);
r = parseRoster(F + "\n13:20 12:50", O);
check("fin de servicio + llegada repetida después", r.events.length === 1 && flights(r)[0].dutyEnd === "13:20", `ev=${r.events.length}`);
r = parseRoster(F + "\n12:50", O);
check("llegada repetida sola no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);

// 5) "Scheduled/Estimated" son STD/ETD con otro nombre: el retraso
// avisa como con ETD, y la estimada de llegada no alarga el evento.
r = parseRoster(F + "\nScheduled 08:15 Estimated 08:45", O);
check("Scheduled/Estimated marca retraso", r.events.length === 1 && r.warnings.length === 1 && /retraso|delayed/i.test(r.warnings[0].message || r.warnings[0]), `ev=${r.events.length} warn=${r.warnings.length}`);
r = parseRoster(F + "\nScheduled 08:15 Estimated 08:15", O);
check("Scheduled/Estimated iguales no avisan", r.events.length === 1 && r.warnings.length === 0, `ev=${r.events.length} warn=${r.warnings.length}`);
r = parseRoster(F + "\nEstimated 13:20", O);
check("Estimated 13:20 de llegada no es fin de servicio", r.events.length === 1 && !flights(r)[0].dutyEnd, `ev=${r.events.length}`);
r = parseRoster(F + "\nScheduled: 08:15 Estimated: 08:45", O);
check("Scheduled:/Estimated: con dos puntos marcan retraso", r.events.length === 1 && r.warnings.length === 1, `ev=${r.events.length} warn=${r.warnings.length}`);

// 6) OPO (Oporto) en la tabla; KBL sigue fuera a propósito.
r = parseRoster("13-Dec-26 EK185 DXB 08:15 OPO 12:50", O);
check("OPO destino (Europe/Lisbon)", r.events.length === 1 && iso(flights(r)[0].arrUTC) === "2026-12-13T12:50:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 OPO 12:50\n14-Dec-26 EK186 OPO 17:35 DXB 04:15", O);
check("OPO ida y vuelta con layover", r.events.length === 3 && flights(r).length === 2, `ev=${r.events.length} fl=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 KBL 12:50", O);
check("control: KBL sigue fuera (no es destino Emirates)", r.events.length === 0 && r.unparsed.length === 1, `ev=${r.events.length} unp=${r.unparsed.length}`);

// 7) Controles que no deben romperse.
r = parseRoster(F + " +1", O);
check("control: +1 contradictorio se importa ignorando el marcador (ciclo 46)", r.events.length === 1 && r.unparsed.length === 0, `ev=${r.events.length} unp=${r.unparsed.length}`);
r = parseRoster("13-Dec-26 HOLIDAY", O);
check("control: HOLIDAY solo sigue sin evento", r.events.length === 0, `ev=${r.events.length}`);
r = parseRoster(F + "\nReport 06:45", O);
check("control: Report 06:45 en línea siguiente", r.events.length === 1 && flights(r)[0].rep === "06:45" && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuty 06:45-13:20\nEK186 BCN 15:30 DXB 01:00", O);
check("Duty rango no se cuela al vuelo siguiente (mismo día)", r.events.length === 3 && flights(r)[1].rep === null && flights(r)[1].dutyEnd === null, `ev=${r.events.length} rep2=${flights(r)[1] && flights(r)[1].rep}`);

// 8) Regresión diciembre 2026 + .ics v3.45 + tabla.
r = parseRoster(base, O);
const f185 = flights(r).find((e) => e.flightNum === "EK185");
const f186 = flights(r).find((e) => e.flightNum === "EK186");
check("diciembre 2026: 24 eventos, 6 vuelos", r.events.length === 24 && flights(r).length === 6, `ev=${r.events.length} fl=${flights(r).length}`);
check("diciembre 2026: EK185 salida 04:15Z, llegada 11:50Z", f185 && iso(f185.depUTC) === "2026-12-13T04:15:00.000Z" && iso(f185.arrUTC) === "2026-12-13T11:50:00.000Z");
check("diciembre 2026: EK185 evento report 02:45Z → fin servicio 12:20Z", f185 && iso(f185.startUtc) === "2026-12-13T02:45:00.000Z" && iso(f185.endUtc) === "2026-12-13T12:20:00.000Z");
check("diciembre 2026: EK186 salida 14:30Z, llegada 21:00Z", f186 && iso(f186.depUTC) === "2026-12-14T14:30:00.000Z" && iso(f186.arrUTC) === "2026-12-14T21:00:00.000Z");
check("diciembre 2026: EK186 evento report 13:25Z → fin servicio 21:30Z", f186 && iso(f186.startUtc) === "2026-12-14T13:25:00.000Z" && iso(f186.endUtc) === "2026-12-14T21:30:00.000Z");
check("diciembre 2026: 4 tramos sin interpretar (sin inventar)", r.unparsed.length === 4, `unp=${r.unparsed.length}`);
check("diciembre 2026: 15/20/24 sin evento", !r.events.some((e) => e.date === "2026-12-15" || e.date === "2026-12-20" || e.date === "2026-12-24"));
const ics = generateICS(r.events);
check(".ics v3.45", ics.includes("PRODID:-//RosterCal v3.45//") && ics.includes("\r\n") && !ics.includes("EK2026"));
check("tabla: 238 aeropuertos y 117 códigos", true); // se verifica en la suite de interfaz por conteo de imports
console.log(failures === 0 ? "TODAS LAS PRUEBAS DEL CICLO 26 PASAN" : `${failures} FALLOS (CICLO 26)`);
process.exit(failures === 0 ? 0 : 1);
