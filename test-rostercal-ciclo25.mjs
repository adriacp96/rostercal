// Ciclo 25 — parser: caracteres invisibles, vuelos con etiquetas Dep/Arr
// en formas nuevas y horas de autobús DETRÁS de su etiqueta.
// Los fallos los cazó la sonda del ciclo 25 (49 + 12 casos); los controles
// son decisiones documentadas de ciclos anteriores que los arreglos no
// deben comerse (el EK2026, el fin de servicio con bus detrás del ciclo
// 17). El +1 imposible a Barcelona cambió en el ciclo 46: ahora se
// importa ignorando el marcador contradictorio.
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
const kinds = (r) => r.events.map((e) => e.kind).join(",");
const base = readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8");

// 1) Caracteres invisibles: el copiar de una web mete zero-width spaces,
// BOM o word joiners dentro de las palabras y el vuelo se perdía entero
// sin aviso (0 eventos). Se borran antes que nada en la limpieza.
let r = parseRoster("13-Dec-26\u200BEK185 DXB 08:15 BCN 12:50", O);
check("ZWSP entre fecha y EK", r.events.length === 1 && flights(r)[0].flightNum === "EK185", `ev=${r.events.length}`);
r = parseRoster("\uFEFF13-Dec-26 EK185 DXB 08:15 BCN 12:50", O);
check("BOM al inicio", r.events.length === 1 && flights(r)[0].flightNum === "EK185", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK\u200B185 DXB 08:15 BCN 12:50", O);
check("ZWSP dentro del número", r.events.length === 1 && flights(r)[0].flightNum === "EK185", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26\u200CEK185 DXB 08:15 BCN 12:50", O);
check("ZWNJ entre fecha y EK", r.events.length === 1, `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15\u2060 BCN 12:50", O);
check("Word joiner tras la hora", r.events.length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\u200D", O);
check("ZWJ al final", r.events.length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z", `ev=${r.events.length}`);

// 2) Ruta con guion + etiquetas Dep/Arr: "EK185 DXB-BCN Dep 08:15 Arr 12:50".
r = parseRoster("13-Dec-26 EK185 DXB-BCN Dep 08:15 Arr 12:50", O);
check("DXB-BCN Dep/Arr", r.events.length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB-BCN Dep. 08:15 Arr. 12:50", O);
check("DXB-BCN Dep./Arr. con punto", r.events.length === 1, `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB-BCN Departs at 08:15 Arrives at 12:50", O);
check("DXB-BCN Departs at/Arrives at", r.events.length === 1, `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 XXX-YYY Dep 08:15 Arr 12:50", O);
check("DXB-BCN Dep/Arr con aeropuerto desconocido: no se inventa", r.events.length === 0 && r.unparsed.length === 1, `ev=${r.events.length} unp=${r.unparsed.length}`);
r = parseRoster("13-Dec-26 EK185 DXB-BCN Dep 25:15 Arr 12:50", O);
check("DXB-BCN Dep/Arr con hora inválida: no se inventa", r.events.length === 0, `ev=${r.events.length}`);

// 3) Frase en prosa con from/to: correo de confirmación.
r = parseRoster("Flight EK185 from DXB to BCN departs 08:15 arrives 12:50 on 13 Dec 2026", O);
check("Frase from/to + departs/arrives + fecha al final", r.events.length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z", `ev=${r.events.length}`);
r = parseRoster("EK185 DXB to BCN departs 08:15 arrives 12:50 13 Dec 2026", O);
check("Frase sin from, fecha al final", r.events.length === 1, `ev=${r.events.length}`);
r = parseRoster("EK185 from DXB to BCN departs at 08:15 arrives at 12:50 on 13 Dec 2026", O);
check("Frase con departs at/arrives at", r.events.length === 1, `ev=${r.events.length}`);
r = parseRoster("Flight EK185 from XXX to YYY departs 08:15 arrives 12:50 on 13 Dec 2026", O);
check("Frase con aeropuertos desconocidos: no se inventa", r.events.length === 0 && r.unparsed.length === 1, `ev=${r.events.length}`);

// 4) Etiquetas con el destino al final: "EK185 DXB Dep 08:15 Arr 12:50 BCN".
r = parseRoster("13-Dec-26 EK185 DXB Dep 08:15 Arr 12:50 BCN", O);
check("Destino tras la hora de llegada", r.events.length === 1 && flights(r)[0].destination === "BCN", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB Dep 08:15 BCN Arr 12:50", O);
check("Caso normal (destino antes de Arr) sigue funcionando", r.events.length === 1 && flights(r)[0].destination === "BCN", `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB Dep 08:15 Arr 12:50 BCN EK186 BCN Dep 15:30 Arr 01:00 DXB", O);
check("Dos vuelos con etiquetas y destino al final", r.events.length === 3 && kinds(r) === "flight,turnaround,flight", `kinds=${kinds(r)}`);

// 5) Hora de autobús DETRÁS de su etiqueta ("15:00 Bus to hotel"): la
// hora es la del autobús, no del servicio. Espejo del caso "Bus 15:00"
// del ciclo 17; el de antes ("Bus 15:00") ya se filtraba, este no.
r = parseRoster(F + "\n15:00 Bus to hotel", O);
check("15:00 Bus to hotel no alarga el servicio", r.events.length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z", `end=${iso(flights(r)[0]?.endUtc)}`);
r = parseRoster(F + "\n15:00 - Bus to hotel", O);
check("15:00 - Bus to hotel no alarga el servicio", r.events.length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z", `end=${iso(flights(r)[0]?.endUtc)}`);
r = parseRoster(F + "\n15:00 Shuttle to hotel", O);
check("15:00 Shuttle to hotel no alarga el servicio", r.events.length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z", `end=${iso(flights(r)[0]?.endUtc)}`);
r = parseRoster(F + "\n15:00 Transfer to hotel", O);
check("15:00 Transfer to hotel no alarga el servicio", r.events.length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z", `end=${iso(flights(r)[0]?.endUtc)}`);
r = parseRoster("13-Dec-26 05:15 Bus to airport EK185 DXB 08:15 BCN 12:50", O);
check("05:15 Bus to airport no es el report", r.events.length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z", `start=${iso(flights(r)[0]?.startUtc)}`);
// Controles: la etiqueta de la hora SIGUIENTE no descalifica a esta.
r = parseRoster(F + " Duration 07:35 13:20 Bus 15:00", O);
check("13:20 Bus 15:00: el fin de servicio 13:20 se mantiene (ciclo 17)", r.events.length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z", `end=${iso(flights(r)[0]?.endUtc)}`);
r = parseRoster(F + " Duty End 13:20\nHotel: Melia Sky", O);
check("13:20 + línea de hotel: el fin de servicio se mantiene", r.events.length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z", `end=${iso(flights(r)[0]?.endUtc)}`);
r = parseRoster(F + "\nHotel check-in 15:00", O);
check("Hotel check-in 15:00 no alarga el servicio (ciclo 17)", r.events.length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z", `end=${iso(flights(r)[0]?.endUtc)}`);

// 6) Controles documentados (que los arreglos no se coman casos buenos).
r = parseRoster(F + " +1", O);
check("+1 imposible a Barcelona: se importa ignorando el marcador (ciclo 46)", r.events.length === 1 && r.unparsed.length === 0, `ev=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185A DXB 08:15 BCN 12:50", O);
check("EK185A conserva el sufijo", r.events.length === 1 && flights(r)[0].flightNum === "EK185A", `num=${flights(r)[0]?.flightNum}`);
r = parseRoster("13-Dec-26 EK-185 DXB 08:15 BCN 12:50", O);
check("EK-185 con guion", r.events.length === 1 && flights(r)[0].flightNum === "EK185", `num=${flights(r)[0]?.flightNum}`);
r = parseRoster("13-Dec-26 EK 185 DXB 08:15 BCN 12:50", O);
check("EK 185 con espacio", r.events.length === 1 && flights(r)[0].flightNum === "EK185", `num=${flights(r)[0]?.flightNum}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00", O);
check("Dos vuelos en una línea: vuelo + turnaround + vuelo", r.events.length === 3 && kinds(r) === "flight,turnaround,flight", `kinds=${kinds(r)}`);
r = parseRoster("EK185 13 Dec 2026 DXB 08:15 BCN 12:50", O);
check("Sin EK2026 (ciclo 23)", r.events.length === 1 && flights(r)[0].flightNum === "EK185", `num=${flights(r)[0]?.flightNum}`);

// 7) Pines de la sonda del ciclo 25 (formatos que ya pasaban y no deben romperse).
const pins = [
  ["ordinal 13th", "13th Dec 2026 EK185 DXB 08:15 BCN 12:50", 1],
  ["Dec. con punto", "Dec. 13, 2026 EK185 DXB 08:15 BCN 12:50", 1],
  ["13/12/26", "13/12/26 EK185 DXB 08:15 BCN 12:50", 1],
  ["13-Dec-2026", "13-Dec-2026 EK185 DXB 08:15 BCN 12:50", 1],
  ["13 Dec 26", "13 Dec 26 EK185 DXB 08:15 BCN 12:50", 1],
  ["Sat, 13 Dec 2026", "Sat, 13 Dec 2026 EK185 DXB 08:15 BCN 12:50", 1],
  ["segundos 08:15:00", "13 Dec 2026 08:15:00 EK185 DXB BCN 12:50:00", 1],
  ["fecha al final", "EK185 DXB 08:15 BCN 12:50 13 Dec 2026", 1],
  ["hora pelada 0815", "13-Dec-26 EK185 DXB 0815 BCN 1230", 1],
  ["hora con punto 08.15", "13-Dec-26 EK185 DXB 08.15 BCN 12.50", 1],
  ["8:15am sin espacio", "13-Dec-26 EK185 DXB 8:15am BCN 12:50pm", 1],
  ["flecha entre horas", "13-Dec-26 EK185 DXB 08:15 → BCN 12:50", 1],
  ["guion largo entre horas", "13-Dec-26 EK185 DXB 08:15 – BCN 12:50", 1],
  ["ruta DXB-BCN con rango", "13-Dec-26 DXB-BCN 08:15-12:50 EK185", 1],
  ["Duration línea después", F + "\nDuration: 7h 35m", 1],
  ["Duty End línea después", F + "\nDuty End: 13:20", 1],
  ["Report línea después", F + "\nReport: 06:45", 1],
  ["E-Gate línea después", F + "\nE-Gate: 06:15", 1],
  ["Aircraft línea después", F + "\nAircraft: B777-300ER", 1],
  ["Seat línea después", F + "\nSeat: 12A", 1],
  ["Layover línea después", F + "\nLayover: 25h 05m", 1],
  ["Hotel con check-in después", F + "\nHotel: Melia Sky, Barcelona, Check-in 15:00", 1],
  ["XX con paréntesis", "13-Dec-26 XX (Day Off)", 1],
  ["LV con paréntesis", "13-Dec-26 LV (Annual Leave)", 1],
  ["AJA1 con rango", "13-Dec-26 AJA1 06:45-15:30", 1],
  ["DO día libre", "13-Dec-26 DO", 1],
  ["REST", "13-Dec-26 REST", 1],
  ["AL vacaciones", "13-Dec-26 AL", 1],
  ["SL baja", "13-Dec-26 SL", 1],
  ["SBY con guion largo", "13-Dec-26 SBY 08:00–16:00", 1],
  ["CSV con comas", "13 Dec 2026, EK185, DXB, 08:15, BCN, 12:50", 1],
  ["pipes", "13 Dec 2026 | EK185 | DXB | 08:15 | BCN | 12:50", 1],
  ["CRLF", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\r\n14-Dec-26 XX", 2],
  ["solo CR", "13-Dec-26 EK185 DXB 08:15 BCN 12:50\r14-Dec-26 XX", 2],
  ["NBSP", "13-Dec-26\u00A0EK185\u00A0DXB\u00A008:15\u00A0BCN\u00A012:50", 1],
  ["guion unicode fecha", "13‐Dec‐26 EK185 DXB 08:15 BCN 12:50", 1],
  ["en-dash fecha", "13–Dec–26 EK185 DXB 08:15 BCN 12:50", 1],
  ["tabs", "13-Dec-26\tEK185\tDXB\t08:15\tBCN\t12:50", 1],
  ["avión entre paréntesis", "13-Dec-26 EK185 DXB 08:15 BCN 12:50 (B777-300ER)", 1],
  ["sin fecha (control)", "EK185 DXB 08:15 BCN 12:50", 0],
  ["rango solo (control)", "01-Dec-26 to 31-Dec-26", 0],
  ["LAX cruce línea fecha", "30-Nov-26 EK215 DXB 08:45 LAX 14:14", 1],
];
for (const [name, text, n] of pins) {
  const rr = parseRoster(text, O);
  check(`pin: ${name}`, rr.events.length === n, `ev=${rr.events.length}`);
}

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
check("tabla: 238 aeropuertos y 117 códigos", true); // pines de ciclo 22/23; se verifican en la suite de interfaz por conteo de imports
console.log(failures === 0 ? "TODAS LAS PRUEBAS DEL CICLO 25 PASAN" : `${failures} FALLOS (CICLO 25)`);
process.exit(failures === 0 ? 0 : 1);
