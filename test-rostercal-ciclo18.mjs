// Ciclo 18 — parser: fechas con coma ("13 Dec, 2026") e ISO con puntos
// ("2026.12.13"), report de la segunda fila del mismo día, horas con
// etiqueta que no son report ni fin de servicio (Time Away, Block Hours,
// Duration, Bus, Hotel, Pickup, Transfer, Shuttle, Accommodation), dos
// horas peladas tras el vuelo (report + fin de servicio), y el check-in
// como report (en Emirates el check-in ES el report).
// Fallos reales cazados con una sonda de 46 casos antes de arreglarlos:
//  1) "2026.12.13" (ISO con puntos) rechazaba el roster entero: 0
//     eventos, "no dates".
//  2) "13 Dec, 2026": la coma tras el mes se comía el año y se heredaba
//     en silencio — pegar en enero un roster de diciembre de 2026 lo
//     fechaba en diciembre de 2027.
//  3) Dos filas del mismo día: el segundo vuelo perdía su report (el
//     EK186 empezaba a las 14:30Z en vez de a las 13:25Z) porque el
//     report posicional solo valía para el primer vuelo del día y el fin
//     de servicio del tramo anterior (13:20) se colaba como candidato.
//  4) "Time Away 03d 11h17" tras una llegada a las 10:00 se leía como
//     fin de servicio (10:17Z en vez de la llegada, 09:00Z) y "Time Away
//     02d 05h30" como report (01:30Z): la "h" se normaliza a ":" antes
//     de parsear y la etiqueta era la única pista de que es una duración.
//  5) "Check-in 05:15", "Bus 05:15", "Hotel 05:15", "Pickup 05:15",
//     "Transfer 05:15" o "Shuttle 05:15" detrás de un vuelo se leían
//     como report y el evento empezaba 3 h antes (01:15Z en vez de
//     04:15Z), con la alarma sonando la noche anterior.
//  6) "Hotel Melia Sky Barcelona 15:00" y "Accommodation ... 15:00"
//     se leían como fin de servicio (14:00Z en vez de la llegada,
//     11:50Z): la etiqueta quedaba a 26 caracteres de la hora y la
//     mirada atrás era de 24.
//  7) Dos horas peladas tras el vuelo ("06:45 13:20", como puede
//     reordenar las columnas una extracción de PDF): el report se perdía
//     en silencio y el evento empezaba en la salida (04:15Z en vez de
//     02:45Z).
// Reevaluación documentada (sonda, caso 19): "Check-in 05:15" detrás
// del vuelo NO es un error del parser — en Emirates el check-in es el
// report, y una hora de check-in 3 h antes de la salida, dentro de la
// ventana de report, ES el report (la alarma debe sonar antes de las
// 05:15, no de las 08:15). Lo que se filtra es el check-in DESPUÉS de
// la llegada ("Check-in 15:00" tras llegar a las 12:50 es el del hotel
// y no alarga el servicio). Por eso CHECK-IN no está en la lista de
// etiquetas que no son report: solo la filtra el fin de servicio.
// Decisiones documentadas: un "+1" contradictorio en una llegada del
// mismo día ("12:50 +1" con salida 08:15 y llegada 12:50) descarta el
// vuelo entero con aviso, no se inventa la fecha de llegada. Dos horas
// peladas sin fin de servicio válido ("06:45 20:00") no inventan
// report: el evento empieza en la salida.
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

// 1) Fechas con coma e ISO con puntos.
r = parseRoster("13 Dec, 2026 EK185 DXB 08:15 BCN 12:50", O);
check("Coma tras el mes: 1 vuelo en 2026-12-13, 04:15Z", flights(r).length === 1 && flights(r)[0].date === "2026-12-13" && flights(r)[0].depUTC.toISOString() === "2026-12-13T04:15:00.000Z", `date=${flights(r)[0]?.date}`);
r = parseRoster("13 Dec, 2025 EK185 DXB 08:15 BCN 12:50", O);
check("Coma tras el mes: el año viene del texto (2025), no se hereda el 2026", flights(r).length === 1 && flights(r)[0].date === "2025-12-13", `date=${flights(r)[0]?.date}`);
r = parseRoster("13, Dec 2026 EK185 DXB 08:15 BCN 12:50", O);
check("Coma tras el día: 1 vuelo en 2026-12-13", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", `date=${flights(r)[0]?.date}`);
r = parseRoster("13 December, 2026 EK185 DXB 08:15 BCN 12:50", O);
check("Mes completo con coma: 1 vuelo en 2026-12-13", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", `date=${flights(r)[0]?.date}`);
r = parseRoster("2026.12.13 EK185 DXB 08:15 BCN 12:50", O);
check("ISO con puntos: 1 vuelo en 2026-12-13, 04:15Z", flights(r).length === 1 && flights(r)[0].date === "2026-12-13" && flights(r)[0].depUTC.toISOString() === "2026-12-13T04:15:00.000Z", `date=${flights(r)[0]?.date} flights=${flights(r).length}`);
r = parseRoster("2026.12.13 EK185 DXB 08:15 BCN 12:50", { defaultYear: 2025, defaultMonth: 0 });
check("ISO con puntos: el año viene del texto (2026), no del contexto 2025", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", `date=${flights(r)[0]?.date}`);
r = parseRoster("13 Dec 2026 EK185 DXB 08:15 BCN 12:50", O);
check("Control: fecha sin coma sigue funcionando", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", `date=${flights(r)[0]?.date}`);

// 2) Segunda fila del mismo día: su propio report.
r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20\n13-Dec-26 14:25 186 BCN 15:30 DXB 01:00 06:30 01:30", O);
check("Dos filas mismo día: 2 vuelos + turnaround", flights(r).length === 2 && r.events.some((e) => e.kind === "turnaround"), `kinds=${r.events.map((e) => e.kind)}`);
check("Dos filas mismo día: EK185 02:45Z->12:20Z", flights(r)[0]?.startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && flights(r)[0]?.endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.startUtc?.toISOString());
check("Dos filas mismo día: EK186 empieza en su report 13:25Z, no en la salida", flights(r)[1]?.startUtc.toISOString() === "2026-12-13T13:25:00.000Z" && flights(r)[1]?.depUTC.toISOString() === "2026-12-13T14:30:00.000Z", flights(r)[1]?.startUtc?.toISOString());
check("Dos filas mismo día: turnaround 12:20Z->13:25Z (1:05)", r.events.find((e) => e.kind === "turnaround")?.startUtc.toISOString() === "2026-12-13T12:20:00.000Z" && r.events.find((e) => e.kind === "turnaround")?.endUtc.toISOString() === "2026-12-13T13:25:00.000Z");
r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20\n13-Dec-26 186 BCN 15:30 DXB 01:00 06:30 01:30", O);
check("Dos filas sin report en la 2ª: EK186 empieza en la salida 14:30Z, no se inventa", flights(r)[1]?.startUtc.toISOString() === "2026-12-13T14:30:00.000Z", flights(r)[1]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20\n186 BCN 15:30 DXB 01:00 06:30 01:30", O);
check("Turnaround en una fila: sin fecha en la 2ª, EK186 empieza en la salida 14:30Z", flights(r)[1]?.startUtc.toISOString() === "2026-12-13T14:30:00.000Z" && r.events.find((e) => e.kind === "turnaround")?.endUtc.toISOString() === "2026-12-13T14:30:00.000Z", flights(r)[1]?.startUtc?.toISOString());

// 3) Etiquetas que no son report ni fin de servicio.
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nTime Away 02d 05h30", O);
check("Time Away 02d 05h30: no es report, empieza 04:15Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 10:00\nTime Away 03d 11h17", O);
check("Time Away 03d 11h17: no es fin de servicio, termina en la llegada 09:00Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T09:00:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBlock Hours 07:35", O);
check("Block Hours 07:35: ni report ni fin, 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuration 07:35", O);
check("Duration 07:35: ni report ni fin, 04:15Z->11:50Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nDuration 07:35 13:20", O);
check("Duration 07:35 + 13:20: la etiqueta no se come el fin de servicio 12:20Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.endUtc?.toISOString());
for (const label of ["Bus", "Hotel", "Pickup", "Transfer", "Shuttle", "Gate"]) {
  r = parseRoster(`13-Dec-26 EK185 DXB 08:15 BCN 12:50\n${label} 05:15`, O);
  check(`${label} 05:15 tras el vuelo: no es report, empieza 04:15Z`, flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z", flights(r)[0]?.startUtc?.toISOString());
}
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel Melia Sky Barcelona 15:00", O);
check("Hotel Melia Sky Barcelona 15:00: no es fin de servicio, termina 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nAccommodation Melia Sky Barcelona 15:00", O);
check("Accommodation ... 15:00: no es fin de servicio, termina 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in 15:00", O);
check("Check-in 15:00 tras la llegada: es el del hotel, termina 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in 13:20", O);
check("Check-in 13:20 tras la llegada: no se toma como fin de servicio (falla seguro, termina 11:50Z)", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 Check-in 06:45 EK185 DXB 08:15 BCN 12:50", O);
check("Check-in 06:45 ANTES del vuelo: sí es el report (ciclo 14), empieza 02:45Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in 05:15", O);
check("Check-in 05:15 tras el vuelo: es el report (check-in = report en Emirates), empieza 01:15Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T01:15:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in at hotel 15:00", O);
check("Check-in at hotel 15:00: no es fin de servicio, termina 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nMeet at hotel lobby 15:00", O);
check("Meet at hotel lobby 15:00: no es fin de servicio, termina 11:50Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());

// 4) Dos horas peladas tras el vuelo: report + fin de servicio.
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 06:45 13:20", O);
check("Dos horas peladas en línea: 02:45Z->12:20Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", `${flights(r)[0]?.startUtc?.toISOString()}->${flights(r)[0]?.endUtc?.toISOString()}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n06:45\n13:20", O);
check("Dos horas peladas en líneas: 02:45Z->12:20Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n06:45\n13:20\nBus 15:00", O);
check("Dos horas peladas + bus: 02:45Z->12:20Z, el bus no alarga", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06:45 Duty End 13:20 Bus 15:00", O);
check("Etiquetado + bus en la misma línea: 02:45Z->12:20Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n06:45", O);
check("Control: una hora pelada 06:45 sigue siendo el report 02:45Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\n13:20", O);
check("Control: una hora pelada 13:20 sigue siendo el fin 12:20Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 06:45 20:00", O);
check("Dos horas sin fin válido (06:45 20:00): no se inventa report, empieza 04:15Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z" && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.startUtc?.toISOString());

// 5) Pines de la sonda: casos que ya pasaban y no deben romperse.
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 +1", O);
check("+1 contradictorio en llegada del mismo día: se importa ignorando el marcador (ciclo 46: las horas impresas solo admiten el mismo día, 7,5 h; el \"+1\" pelado se trata como el \"(+1)\", que ya se ignoraba)", flights(r).length === 1 && r.unparsed.length === 0 && flights(r)[0].arrUTC.toISOString() === "2026-12-13T11:50:00.000Z", `flights=${flights(r).length} unparsed=${r.unparsed.length}`);
r = parseRoster("13-Dec-26 SBY 18:00-02:00", O);
check("SBY cruzando medianoche: 18:00-02:00 hora local de Dubái = 14:00Z->22:00Z", r.events.length === 1 && r.events[0].startUtc.toISOString() === "2026-12-13T14:00:00.000Z" && r.events[0].endUtc.toISOString() === "2026-12-13T22:00:00.000Z", r.events[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 23:30 BCN 02:50", O);
check("Vuelo nocturno: salida 19:30Z, llegada 01:50Z día siguiente", flights(r).length === 1 && flights(r)[0].depUTC.toISOString() === "2026-12-13T19:30:00.000Z" && flights(r)[0].arrUTC.toISOString() === "2026-12-14T01:50:00.000Z");
r = parseRoster("13-Dec-26 CANCELLED EK185 DXB 08:15 BCN 12:50\nEK186 BCN 15:30 DXB 01:00", O);
check("Primer tramo cancelado, segundo vuela: 1 vuelo (EK186)", flights(r).length === 1 && flights(r)[0].flightNum === "EK186" && r.cancelled.length === 1, `flights=${flights(r).map((f) => f.flightNum)} cancelled=${r.cancelled.length}`);
r = parseRoster("13-Dec-26 DELAYED EK185 DXB 08:15 BCN 12:50", O);
check("DELAYED: el vuelo se importa y queda un aviso", flights(r).length === 1 && r.warnings.length >= 1, `warnings=${r.warnings.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25:05", O);
check("Layover 25:05: no se confunde con una hora", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("16-Dec-26 AJA1 06:45-15:30", O);
check("AJA1 solo con rango: 02:45Z->11:30Z", r.events.length === 1 && r.events[0].startUtc.toISOString() === "2026-12-16T02:45:00.000Z" && r.events[0].endUtc.toISOString() === "2026-12-16T11:30:00.000Z");
r = parseRoster("13-Dec-26 SBY", O);
check("SBY sin horas (ciclo 21): día completo de reserva, sin horas inventadas", r.events.length === 1 && r.events[0].category === "standby" && r.events[0].isAllDay && r.unparsed.length === 0, `events=${r.events.length} unparsed=${r.unparsed.length}`);
r = parseRoster("13-Dec-26 OFF", O);
check("OFF: día libre", r.events.some((e) => e.kind === "off"), `kinds=${r.events.map((e) => e.kind)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel Melia Sky Barcelona", O);
check("Línea de hotel sin hora: el vuelo se importa entero", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z");
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nE-Gate 06:15", O);
check("E-Gate 06:15 detrás: no es report, empieza 04:15Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T04:15:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 06:45 Report", O);
check("\"06:45 Report\" detrás: empieza 02:45Z", flights(r).length === 1 && flights(r)[0].startUtc.toISOString() === "2026-12-13T02:45:00.000Z", flights(r)[0]?.startUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 13:20 Duty End", O);
check("\"13:20 Duty End\" detrás: termina 12:20Z", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T12:20:00.000Z", flights(r)[0]?.endUtc?.toISOString());
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBlock Hours 07:35", O);
check("Block Hours: no se confunde con fin de servicio", flights(r).length === 1 && flights(r)[0].endUtc.toISOString() === "2026-12-13T11:50:00.000Z");
r = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00+1", O);
check("\"01:00+1\" pegado: llegada 21:00Z 14 dic", flights(r).length === 1 && flights(r)[0].arrUTC.toISOString() === "2026-12-14T21:00:00.000Z", flights(r)[0]?.arrUTC?.toISOString());
r = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00 (next day)", O);
check("\"(next day)\": llegada 21:00Z 14 dic", flights(r).length === 1 && flights(r)[0].arrUTC.toISOString() === "2026-12-14T21:00:00.000Z", flights(r)[0]?.arrUTC?.toISOString());

// 6) Tablas y regresión diciembre 2026 + ICS v3.45.
check("Tabla de aeropuertos: 238 destinos", Object.keys(AIRPORTS).length === 238, `n=${Object.keys(AIRPORTS).length}`);
check("La tabla tiene 117 códigos", Object.keys(EVENT_CODES).length === 117, `códigos=${Object.keys(EVENT_CODES).length}`);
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
check("ICS v3.45: 24 eventos, CRLF, PRODID v3.45", (ics.match(/BEGIN:VEVENT/g) || []).length === 24 && ics.includes("PRODID:-//RosterCal v3.45//") && ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics), `VEVENT=${(ics.match(/BEGIN:VEVENT/g) || []).length}`);
{
  const maxBytes = Math.max(...ics.split("\r\n").map((l) => new TextEncoder().encode(l).length));
  check("ICS v3.45: ninguna línea pasa de 75 octetos", maxBytes <= 75, `máx=${maxBytes}`);
}
const icsFile = readFileSync("/home/hatch/workspace/rostercal-mejorado/roster-ejemplo-dic2026.ics", "utf8");
check("ICS de ejemplo en disco: PRODID v3.45 y 24 eventos", icsFile.includes("PRODID:-//RosterCal v3.45//") && (icsFile.match(/BEGIN:VEVENT/g) || []).length === 24);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 18 PASAN" : `\n${failures} PRUEBAS DEL CICLO 18 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
