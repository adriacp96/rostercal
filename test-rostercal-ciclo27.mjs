// Ciclo 27 — parser: "local" tras la hora, frase from/to con las dos
// horas peladas, fecha al final de la línea de departs/arrives, fecha
// numérica + hora + EK + ruta con guion, una sola hora tras la ruta con
// guion (aviso neutro), "Dep 08:15" delante del número, y la vista Magic
// que quedaba con las estadísticas del roster anterior tras Limpiar.
// Los fallos los cazaron las sondas del ciclo 27 (45 + 25 casos de
// parser, 14 de UI). Los controles son decisiones documentadas que los
// arreglos no deben comerse: el par pareado de dos líneas no crea día
// fantasma (ciclo 12), el rango pelado sin "Duty" no se asigna (ciclo
// 26), la ruta tras las etiquetas no se resuelve (limitación conocida),
// la vuelta sin su propia fecha cae en el día de la ida (limitación
// conocida: la fecha no se inventa).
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

// 1) "local" tras una hora ("08:15 local", "12:50 (local)", "08:15
// local time"). La vista Print dice "All times are in local" y algunas
// extracciones pegan la palabra tras cada hora; antes el vuelo se perdía
// entero porque el regex exige aeropuerto y hora juntos.
let r = parseRoster("13-Dec-26 EK185 DXB 08:15 local BCN 12:50 local", O);
check("\"local\" tras salida y llegada", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 (local) BCN 12:50 (local)", O);
check("\"local\" entre paréntesis", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 LOCAL BCN 12:50 LOCAL", O);
check("\"LOCAL\" en mayúsculas", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 local time BCN 12:50 local time", O);
check("\"local time\" tras la hora", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 (local time) BCN 12:50", O);
check("\"(local time)\" entre paréntesis", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("All times are in local\n" + F, O);
check("cabecera \"All times are in local\" no rompe el vuelo", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 locality BCN 12:50", O);
check("guarda: \"locality\" no se toca ni crea vuelo falso", r.events.length === 0 && r.unparsed.length === 1, `ev=${r.events.length} unp=${r.unparsed.length}`);

// 2) Frase from/to con fecha y las dos horas peladas: "Flight EK185
// from DXB to BCN 13-Dec-26 08:15 12:50". Antes la reescritura del
// ciclo 25 exigía etiquetas Dep/Arr y el vuelo se perdía.
r = parseRoster("Flight EK185 from DXB to BCN 13-Dec-26 08:15 12:50", O);
check("from/to con fecha y dos horas", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `ev=${r.events.length}`);
r = parseRoster("Flight EK185 from DXB to BCN 13/12/26 08:15 12:50", O);
check("from/to con fecha numérica", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("Flight EK185 from DXB to BCN 2026-12-13 08:15 12:50", O);
check("from/to con fecha ISO", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("Flight EK185 from DXB to BCN 08:15 12:50 on 13 Dec 2026", O);
check("from/to con horas antes de la fecha", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("EK185 DXB to BCN 13-Dec-26 08:15 12:50", O);
check("from/to sin \"from\" delante", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);

// 3) Fecha al final con departs+arrives en la misma línea: "DXB to BCN,
// EK185, departs 08:15, arrives 12:50, 13-Dec-26". Antes la forma
// pareada borraba la fecha de la línea de llegada (la única del vuelo)
// y salía "No se encontró ninguna fecha".
r = parseRoster("DXB to BCN, EK185, departs 08:15, arrives 12:50, 13-Dec-26", O);
check("fecha al final, departs/arrives en una línea", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `ev=${r.events.length} unp=${r.unparsed.length}`);
r = parseRoster("DXB to BCN EK185 departs 08:15 arrives 12:50 13-Dec-26", O);
check("fecha al final sin comas", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 DXB to BCN, EK185, departs 08:15, arrives 12:50", O);
check("fecha primero con comas", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
// Control: el par pareado de dos líneas sigue sin crear día fantasma
// (la fecha de llegada se borra solo si está en otra línea que la de
// salida — ciclo 12).
r = parseRoster("Flight EK185\nDeparture: 13 Dec 2026, 08:15 Dubai (DXB)\nArrival: 14 Dec 2026, 12:50 Barcelona (BCN)", O);
check("control: par pareado en dos líneas no crea día fantasma", r.events.length === 1 && flights(r)[0].date === "2026-12-13" && !r.events.some((e) => (e.date || "").startsWith("2026-12-14")), `ev=${r.events.length}`);
r = parseRoster("Trip 6185\nDXB-BCN\nEK185\nDeparture: 13 Dec 2026, 08:15\nArrival: 13 Dec 2026, 12:50\nReport: 06:45", O);
check("control: par pareado clásico sigue con report", r.events.length === 1 && flights(r)[0].rep === "06:45" && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z", `ev=${r.events.length}`);

// 4) Fecha numérica + hora + EK + ruta con guion: "13/12/26 08:15
// EK185 DXB-BCN 12:50". Antes se leía al revés (la 12:50 como salida
// y la llegada como "falta").
r = parseRoster("13/12/26 08:15 EK185 DXB-BCN 12:50", O);
check("fecha numérica + hora + ruta con guion", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13-12-26 08:15 EK185 DXB-BCN 12:50", O);
check("fecha numérica con guiones + ruta con guion", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13/12/26 08:15 EK185 DXB BCN 12:50", O);
check("fecha numérica + hora + ruta con espacios", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("2026-12-13 08:15 EK185 DXB-BCN 12:50", O);
check("ISO + ruta con guion", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13 Dec 2026 08:15 EK185 DXB-BCN 12:50", O);
check("mes en letras + ruta con guion", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
// Guarda: si tras el origen viene otra hora, es el report y no la
// salida (la reescritura no se aplica).
r = parseRoster("13/12/26 06:45 EK185 DXB 08:15 BCN 12:50", O);
check("guarda: hora tras el origen es el report", r.events.length === 1 && flights(r)[0].rep === "06:45" && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z" && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);

// 5) Una sola hora tras la ruta con guion: "13-Dec-26 EK185 DXB-BCN
// 12:50". No se sabe si es la salida o la llegada (en el EK185 real la
// 12:50 es la llegada), así que el aviso dice "solo trae una hora" y no
// afirma que falta la llegada. El vuelo NO se importa.
r = parseRoster("13-Dec-26 EK185 DXB-BCN 12:50", O);
check("ruta con guion y una sola hora: aviso neutro, sin vuelo", r.events.length === 0 && r.unparsed.length === 1 && /solo trae una hora \(12:50 BCN\)/.test(r.unparsed[0].reason), `ev=${r.events.length} unp=${JSON.stringify(r.unparsed.map((u) => u.reason))}`);
r = parseRoster("13-Dec-26 EK185 DXB-BCN 08:15", O);
check("ruta con guion y una sola hora (08:15): aviso neutro", r.events.length === 0 && r.unparsed.length === 1 && /solo trae una hora \(08:15 BCN\)/.test(r.unparsed[0].reason), `ev=${r.events.length}`);
r = parseRoster("13/12/26 08:15 EK185 DXB-BCN", O);
check("ruta con guion sin hora tras el destino: aviso genérico", r.events.length === 0 && r.unparsed.length === 1 && /parece un vuelo/.test(r.unparsed[0].reason), `ev=${r.events.length}`);

// 6) "Dep 08:15" delante del número: "Dep 08:15. EK185 DXB BCN
// 12:50 13-Dec-26". Antes el vuelo se perdía entero (la forma pareada
// necesita Dep y Arr).
r = parseRoster("Dep 08:15. EK185 DXB BCN 12:50 13-Dec-26", O);
check("\"Dep 08:15.\" delante del número", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `ev=${r.events.length}`);
r = parseRoster("Dep 08:15 EK185 DXB BCN 12:50 13-Dec-26", O);
check("\"Dep 08:15\" sin punto", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("Departure 08:15 EK185 DXB BCN 12:50 13-Dec-26", O);
check("\"Departure 08:15\" delante del número", r.events.length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
// Guarda: si tras el origen viene otra hora, la de "Dep" es el report.
r = parseRoster("13-Dec-26 Dep 08:15 EK185 DXB 09:00 BCN 12:50", O);
check("guarda: \"Dep\" con hora tras el origen es el report", r.events.length === 1 && flights(r)[0].rep === "08:15" && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].depUTC) === "2026-12-13T05:00:00.000Z", `ev=${r.events.length}`);

// 7) SBY con horas tras la fecha (control del ciclo 27: la sonda lo
// tenía como caso que ya funcionaba).
r = parseRoster("13-Dec-26 SBY 08:00-16:00", O);
check("SBY con horas tras la fecha", r.events.length === 1 && r.events[0].kind === "standby" && iso(r.events[0].startUtc) === "2026-12-13T04:00:00.000Z" && iso(r.events[0].endUtc) === "2026-12-13T12:00:00.000Z", `ev=${r.events.length}`);

// 8) Limitaciones documentadas (no regresiones): la vuelta sin su
// propia fecha cae en el día de la ida (la fecha no se inventa). La
// ruta DESPUÉS de las etiquetas Departure/Arrival ya se resuelve
// (ciclo 44: la ventana de la forma par mira hacia adelante).
r = parseRoster("Flight EK185\nDeparture: 13 Dec 2026, 08:15\nArrival: 13 Dec 2026, 12:50\nDXB-BCN", O);
check("ruta tras las etiquetas ya se resuelve (ciclo 44)", r.events.length === 1 && flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z" && r.unparsed.length === 0, `ev=${r.events.length} unp=${r.unparsed.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00", O);
check("limitación documentada: vuelta sin fecha cae en el día de la ida", r.events.length === 3 && flights(r).length === 2 && iso(flights(r)[1].depUTC) === "2026-12-13T14:30:00.000Z", `ev=${r.events.length}`);

// 9) Diciembre 2026 (regresión) y .ics con la versión del ciclo.
r = parseRoster(base, O);
check("diciembre 2026: 24 eventos y 6 vuelos", r.events.length === 24 && flights(r).length === 6, `ev=${r.events.length} fl=${flights(r).length}`);
check("EK185 salida/llegada", flights(r).find((f) => f.flightNum === "EK185")?.depUTC.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r).find((f) => f.flightNum === "EK185")?.arrUTC.toISOString() === "2026-12-13T11:50:00.000Z");
check("EK185 evento report→fin servicio", flights(r).find((f) => f.flightNum === "EK185")?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && flights(r).find((f) => f.flightNum === "EK185")?.endUtc.toISOString() === "2026-12-13T12:20:00.000Z");
check("EK186 salida/llegada", flights(r).find((f) => f.flightNum === "EK186")?.depUTC.toISOString() === "2026-12-14T14:30:00.000Z" && flights(r).find((f) => f.flightNum === "EK186")?.arrUTC.toISOString() === "2026-12-14T21:00:00.000Z");
check("EK186 evento report→fin servicio", flights(r).find((f) => f.flightNum === "EK186")?.startUtc.toISOString() === "2026-12-14T13:25:00.000Z" && flights(r).find((f) => f.flightNum === "EK186")?.endUtc.toISOString() === "2026-12-14T21:30:00.000Z");
check("diciembre 2026: 4 sin interpretar", r.unparsed.length === 4, `unp=${r.unparsed.length}`);
check("diciembre 2026: 15, 20 y 24 sin evento", !r.events.some((e) => ["2026-12-15", "2026-12-20", "2026-12-24"].includes(e.date)));
const ics = generateICS(r.events);
check(".ics con PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//Emirates Crew Schedule//EN"), ics.split("\r\n")[0]);

console.log(failures === 0 ? "CICLO 27 (PARSER): TODAS LAS COMPROBACIONES PASAN" : `CICLO 27 (PARSER): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
