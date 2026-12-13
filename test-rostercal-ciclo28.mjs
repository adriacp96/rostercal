// Ciclo 28 — parser: código ANTES del rango (LV 06-Dec-26 – 11-Dec-26),
// rango mes-primero (December 6 - 11, 2026 LV), año de 4 cifras en rangos
// ("6-Dec-2026 - 11-Dec-2026 LV" se partía en "20" + "26" y no se
// expandía: el mismo desliz de \d{2}|\d{4} que el ciclo 20 ya había
// cazado en rangeSharedHeadRe), y etiquetas Dep/Arr DELANTE del número
// ("Dep 08:15 Arr 12:50 EK185 DXB BCN" salía DXB→DXB con la llegada en
// hora de Dubái: el primer token tras "Arr" es el origen, no el destino).
// Además: el marcador viejo "Roster → Calendario" decía "pulsa Pegar
// roster y generar", un botón que ya no es la cara de la app (la cara es
// la tarjeta Magic; el pegado manual vive en "¿No llegó el roster?
// Pégalo a mano"), y el cuadro manual de Magic no se limpiaba tras
// generar (eso va en la suite de UI).
// Los fallos los cazaron las sondas del ciclo 28 (40 casos de parser +
// segunda vuelta). Los controles son decisiones documentadas que los
// arreglos no deben comerse: el rango pelado sin código no se expande
// (no crea días fantasma), la cabecera de viaje conserva su primer día,
// la vuelta sin su propia fecha cae en el día de la ida, y la ruta
// DESPUÉS de las etiquetas Departure/Arrival no se resuelve (ciclo 12).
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
const base = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");

// 1) Código ANTES del rango: el código solo se buscaba en la cola del
// rango; delante, los marcadores se quitaban como encabezado del mes y
// el texto entero se rechazaba como "sin fechas" (6 días de vacaciones
// perdidos). Ahora el código se mueve a la cola del rango.
let r = parseRoster("LV 06-Dec-26 – 11-Dec-26", O);
check("código antes: LV 06-Dec-26 – 11-Dec-26 son 6 días", r.events.length === 6 && r.events.every((e) => e.code === "LV") && r.events[0].date === "2026-12-06" && r.events[5].date === "2026-12-11", `ev=${r.events.length}`);
r = parseRoster("XX 06-Dec-26 – 08-Dec-26", O);
check("código antes: XX 06-Dec-26 – 08-Dec-26 son 3 días", r.events.length === 3 && r.events.every((e) => e.code === "XX"), `ev=${r.events.length}`);
r = parseRoster("LV 06-11 Dec 26", O);
check("código antes: LV 06-11 Dec 26 son 6 días (mes compartido)", r.events.length === 6 && r.events[0].date === "2026-12-06" && r.events[5].date === "2026-12-11", `ev=${r.events.length}`);
r = parseRoster("LV 06-Dec-26 to 11-Dec-26", O);
check("código antes: LV ... to ... son 6 días", r.events.length === 6, `ev=${r.events.length}`);
r = parseRoster("LV 06-Dec-26–11-Dec-26", O);
check("código antes: LV sin espacios alrededor del guion son 6 días", r.events.length === 6, `ev=${r.events.length}`);
r = parseRoster("lv 06-Dec-26 – 11-Dec-26", O);
check("código antes: lv en minúsculas son 6 días", r.events.length === 6, `ev=${r.events.length}`);
r = parseRoster("SBY 06-Dec-26 – 11-Dec-26 08:00-16:00", O);
check("código antes: SBY con horas son 6 días con horas", r.events.length === 6 && r.events[0].startUtc.toISOString() === "2026-12-06T04:00:00.000Z" && r.events[0].endUtc.toISOString() === "2026-12-06T12:00:00.000Z", `ev=${r.events.length}`);
r = parseRoster("AJA1 16-Dec-26 – 17-Dec-26", O);
check("código antes: AJA1 en rango no inventa horas (2 sin interpretar)", r.events.length === 0 && r.unparsed.length === 2 && r.unparsed.every((u) => String(u.reason || u.text || "").includes("AJA1")), `ev=${r.events.length} unp=${r.unparsed.length}`);
r = parseRoster("LV 01-Dec-26 to 31-Dec-26", O);
check("código antes: LV todo el mes son 31 días", r.events.length === 31, `ev=${r.events.length}`);
r = parseRoster("LV 28-Dec-26 – 03-Jan-27", O);
check("código antes: LV cruza el año son 7 días", r.events.length === 7 && r.events[6].date === "2027-01-03", `ev=${r.events.length}`);
r = parseRoster("TOIL 06-Dec-26 – 08-Dec-26", O);
check("código antes: TOIL son 3 días", r.events.length === 3 && r.events.every((e) => e.code === "TOIL"), `ev=${r.events.length}`);
r = parseRoster("LV 28-02 Jan 27", O);
check("código antes: LV 28-02 Jan 27 cruza de mes son 6 días", r.events.length === 6 && r.events[0].date === "2026-12-28" && r.events[5].date === "2027-01-02", `ev=${r.events.length}`);
r = parseRoster("06-Dec-26 – 11-Dec-26 LV", O);
check("código después: sigue funcionando (6 días)", r.events.length === 6, `ev=${r.events.length}`);

// 2) Año de 4 cifras en rangos: "6-Dec-2026 - 11-Dec-2026 LV" daba 1
// evento (el 11) porque rangeRe2/rangeRe usaban (?:\d{2}|\d{4}) y el
// año se partía en "20" + "26": el día final caía en 2020 y el rango
// no se expandía. Ahora el año va como \d{4}|\d{2}, como ya se hizo en
// rangeSharedHeadRe en el ciclo 20.
r = parseRoster("6-Dec-2026 - 11-Dec-2026 LV", O);
check("año 4 cifras: 6-Dec-2026 - 11-Dec-2026 LV son 6 días", r.events.length === 6 && r.events[0].date === "2026-12-06", `ev=${r.events.length}`);
r = parseRoster("06-Dec-2026 to 11-Dec-2026 LV", O);
check("año 4 cifras: con to son 6 días", r.events.length === 6, `ev=${r.events.length}`);
r = parseRoster("LV 06-Dec-2026 - 11-Dec-2026", O);
check("año 4 cifras: código antes son 6 días", r.events.length === 6, `ev=${r.events.length}`);
r = parseRoster("06-Dec-26 - 11-Dec-26 LV", O);
check("año 2 cifras: sigue funcionando (6 días)", r.events.length === 6, `ev=${r.events.length}`);
r = parseRoster("01-Dec-2026 to 31-Dec-2026", O);
check("año 4 cifras: encabezado del mes sin código no crea días", r.events.length === 0, `ev=${r.events.length}`);
r = parseRoster("01-Dec-2026 - 31-Dec-2026", O);
check("año 4 cifras: encabezado con guion no crea días", r.events.length === 0, `ev=${r.events.length}`);

// 3) Rango mes-primero ("December 6 - 11, 2026"): ningún regex lo
// entendía; con código detrás solo se importaba el último día, y con
// código delante nada. Ahora se pasa a día-primero antes de expandir,
// solo para rangos de duty (con código delante o detrás): una cabecera
// de viaje mes-primero no se toca.
r = parseRoster("December 6 - 11, 2026 LV", O);
check("mes-primero: December 6 - 11, 2026 LV son 6 días", r.events.length === 6 && r.events[0].date === "2026-12-06" && r.events[5].date === "2026-12-11", `ev=${r.events.length}`);
r = parseRoster("LV December 6 - 11, 2026", O);
check("mes-primero: LV December 6 - 11, 2026 son 6 días", r.events.length === 6, `ev=${r.events.length}`);
r = parseRoster("LV December 28 - January 3, 2027", O);
check("mes-primero: cruza el año son 7 días", r.events.length === 7 && r.events[0].date === "2026-12-28" && r.events[6].date === "2027-01-03", `ev=${r.events.length}`);
r = parseRoster("Dec 6 - 11, 2026 LV", O);
check("mes-primero: Dec 6 - 11, 2026 LV son 6 días", r.events.length === 6, `ev=${r.events.length}`);
r = parseRoster("December 6 - 11, 2026", O);
check("mes-primero: sin código no se expande (0 eventos, sin fantasma)", r.events.length === 0, `ev=${r.events.length}`);
r = parseRoster("LV December 6 - 11, 26", O);
check("mes-primero: año de 2 cifras son 6 días", r.events.length === 6, `ev=${r.events.length}`);
r = parseRoster("December 6 to 11, 2026 LV", O);
check("mes-primero: con to son 6 días", r.events.length === 6, `ev=${r.events.length}`);

// 4) Etiquetas Dep/Arr DELANTE del número: "Dep 08:15 Arr 12:50 EK185
// DXB BCN" salía DXB→DXB con la llegada en hora de Dubái, porque el
// primer aeropuerto tras "Arr" es el origen (viene tras el número).
// Ahora la llegada es el primer aeropuerto tras la etiqueta que NO es
// el origen; el paréntesis sigue mandando si existe.
r = parseRoster("Dep 08:15 Arr 12:50 EK185 DXB BCN 13-Dec-26", O);
check("Dep/Arr delante: DXB→BCN con horas correctas", flights(r).length === 1 && flights(r)[0].origin === "DXB" && flights(r)[0].destination === "BCN" && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `ev=${r.events.length} ${flights(r)[0]?.origin}->${flights(r)[0]?.destination}`);
r = parseRoster("13-Dec-26 Dep 08:15 Arr 12:50 EK185 DXB BCN", O);
check("Dep/Arr delante: con fecha primero DXB→BCN", flights(r).length === 1 && flights(r)[0].destination === "BCN" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `ev=${r.events.length}`);
r = parseRoster("Dep 08:15 Arr 12:50 EK185 DXB-BCN 13-Dec-26", O);
check("Dep/Arr delante: con ruta con guion DXB→BCN", flights(r).length === 1 && flights(r)[0].destination === "BCN", `ev=${r.events.length}`);
r = parseRoster("Departure 08:15 Arrival 12:50 EK185 DXB BCN 13-Dec-26", O);
check("Dep/Arr delante: palabras completas DXB→BCN", flights(r).length === 1 && flights(r)[0].destination === "BCN" && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("Dep 08:15 Arr 12:50 EK185 DXB BCN 13-Dec-26 Report 06:45", O);
check("Dep/Arr delante: con report detrás empieza 02:45Z", flights(r).length === 1 && flights(r)[0].destination === "BCN" && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z", `ev=${r.events.length}`);
r = parseRoster("Dep 08:15 EK185 DXB BCN\nArr 12:50 13-Dec-26", O);
check("Dep/Arr delante: en dos líneas DXB→BCN", flights(r).length === 1 && flights(r)[0].destination === "BCN" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `ev=${r.events.length}`);
r = parseRoster("EK185 DXB Dep 08:15 Arr 12:50 BCN 13-Dec-26", O);
check("Dep/Arr clásico: sigue DXB→BCN", flights(r).length === 1 && flights(r)[0].destination === "BCN", `ev=${r.events.length}`);
r = parseRoster("Dep 15:30 Arr 01:00 EK186 BCN DXB 14-Dec-26", O);
check("Dep/Arr delante: vuelta a DXB (destino = origen) BCN→DXB", flights(r).length === 1 && flights(r)[0].origin === "BCN" && flights(r)[0].destination === "DXB" && iso(flights(r)[0].depUTC) === "2026-12-14T14:30:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-14T21:00:00.000Z", `ev=${r.events.length}`);
r = parseRoster("EK185 DXB-BCN\nDeparture: 13 Dec 2026, 08:15\nArrival: 13 Dec 2026, 12:50", O);
check("Trip multilínea: ruta arriba + etiquetas DXB→BCN", flights(r).length === 1 && flights(r)[0].destination === "BCN" && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("DXB-BCN\nDeparture: 13 Dec 2026, 08:15 EK185\nArrival: 13 Dec 2026, 12:50", O);
check("Trip multilínea: número en la línea de salida DXB→BCN", flights(r).length === 1 && flights(r)[0].destination === "BCN", `ev=${r.events.length}`);

// 5) Controles: cabeceras de viaje, encabezado del mes y formas que ya
// funcionaban no se tocan con estos arreglos.
r = parseRoster("Trip 6185 DXB-BCN 13-14 Dec 2026\nEK185 DXB 08:15 BCN 12:50", O);
check("control: cabecera de viaje conserva el vuelo del día 13", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", `ev=${r.events.length}`);
r = parseRoster("Dec 13 - 14, 2026 EK185 DXB-BCN 08:15-12:50", O);
check("control: cabecera mes-primero con vuelo no pierde la fecha", flights(r).length === 1 && flights(r)[0].date === "2026-12-13" && flights(r)[0].destination === "BCN", `ev=${r.events.length}`);
r = parseRoster("01-31 Dec 2026", O);
check("control: encabezado 01-31 Dec 2026 no crea días", r.events.length === 0, `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 SBY 08:00-16:00", O);
check("control: SBY con horas 04:00Z→12:00Z", r.events.length === 1 && iso(r.events[0].startUtc) === "2026-12-13T04:00:00.000Z" && iso(r.events[0].endUtc) === "2026-12-13T12:00:00.000Z", `ev=${r.events.length}`);
r = parseRoster("EK185 13-14 Dec 2026", O);
check("control: EK185 13-14 Dec no es un rango de duty (0 eventos)", r.events.length === 0, `ev=${r.events.length}`);
r = parseRoster("December 2026\n13 EK185 DXB 08:15 BCN 12:50", O);
check("control: cabecera de mes December 2026 + fila pelada", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", `ev=${r.events.length}`);
r = parseRoster("Flight EK185\nDeparture: 13 Dec 2026, 08:15\nArrival: 13 Dec 2026, 12:50\nDXB-BCN", O);
check("control: ruta DESPUÉS de las etiquetas ya se resuelve (ciclo 44)", r.events.length === 1 && flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z" && r.unparsed.length === 0, `ev=${r.events.length} unp=${r.unparsed.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00", O);
check("control: vuelta sin fecha cae en el día de la ida", r.events.length === 3 && flights(r).length === 2 && iso(flights(r)[1].depUTC) === "2026-12-13T14:30:00.000Z", `ev=${r.events.length}`);

// 6) Diciembre 2026 (regresión) y .ics con la versión del ciclo.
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

console.log(failures === 0 ? "CICLO 28 (PARSER): TODAS LAS COMPROBACIONES PASAN" : `CICLO 28 (PARSER): ${failures} FALLOS`);
process.exit(failures === 0 ? 0 : 1);
