// Ciclo 20 — parser: etiquetas STD/STA/ETD/ETA, "Check-in closes" y
// "Boarding" (que NO son report), código Reserve, ida y vuelta en una
// línea ("EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00" y dos vuelos en
// una línea), número de vuelo al final sin guiones, "operated by
// Emirates", fecha con mes en letras + hora pegada, y rangos cortos con
// el mes una sola vez ("13-14 Dec 2026" como cabecera de viaje y
// "13-14 Dec LV" como rango de duty).
// Fallos reales cazados con una sonda de 51 + 25 casos antes de arreglarlos:
//  1) "DXB STD 08:15 BCN STA 12:50" (y ETD/ETA) perdía el vuelo entero.
//  2) "Check-in closes 07:15" se leía como report (el evento empezaba
//     03:15Z en vez de 04:15Z): el cierre del check-in es una hora
//     límite, no la hora de presentarse.
//  3) "Reserve 08:00-16:00" quedaba como no interpretado (falta el
//     código de reserva en la tabla).
//  4) "EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00" solo leía la ida.
//  5) "DXB 08:15 BCN 12:50 EK185" (número al final, sin guiones) perdía
//     el vuelo entero.
//  6) "EK185 operated by Emirates DXB 08:15 BCN 12:50" perdía el vuelo.
//  7) "13 Dec 2026 08:15 EK185 DXB BCN 12:50" perdía el vuelo entero.
//  8) "Trip 6185 DXB-BCN 13-14 Dec 2026 EK185..." fechaba el vuelo el 14
//     en vez del 13 (solo se marcaba el segundo día del rango).
//  9) "13-14 Dec LV" solo dejaba libre el 14 (el 13 se perdía).
// 10) "13-14 Dec 2026" solo listaba el 13 como "sin asignación" (una
//     cabecera sin contenido no es un día sin asignar).
// Bugs cazados AL ARREGLAR (no por la sonda): la reescritura del número
// al final se comía la ruta de la primera pata en "DXB 08:15 BCN 12:50
// EK186 BCN 15:30 DXB 01:00" (el EK185 desaparecía) y, al ponerle el
// lookahead, el número se truncaba a "EK18" (el regex retrocedía para
// que el lookahead casara). Los dos se corrigieron y se cubren con
// pruebas (C4/C5 y el control del número completo).
// Reevaluaciones documentadas (la sonda se equivocaba, no el parser):
//  - Dos vuelos en una línea sin fecha propia para la vuelta: la vuelta
//    cae en el día del bloque (13 dic, salida 14:30Z), no se inventa
//    el 14. Igual para "Next:" / "Return:" sin fecha.
//  - La ruta por nombre de ciudad NO se inventa (decisión de los ciclos
//    10/12/14, que se mantiene): "Dubai to Barcelona, 08:15-12:50" da
//    0 eventos + aviso "parece un vuelo". El primer intento de este
//    ciclo fue un mapa de ciudad -> IATA, pero rompía 4 suites (el
//    aviso de destino "Barcelona", el correo natural, "Sat 13 Dec 2026
//    EK185 Departs Dubai..." y el hotel con horas, que pasaba a
//    marcarse como vuelo) y la ambigüedad es real para Emirates
//    (Londres es LHR y STN, Nueva York JFK y EWR, Tokio HND y NRT):
//    un aeropuerto equivocado en el título podría mandar a la
//    tripulación al aeropuerto que no es. El mapa se quitó entero y
//    los pines volvieron a verde.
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

// 1) STD/STA/ETD/ETA.
r = parseRoster("13-Dec-26 EK185 DXB STD 08:15 BCN STA 12:50", O);
check("STD/STA: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `n=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB ETD 08:15 BCN ETA 12:50", O);
check("ETD/ETA: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `n=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB STD 08:15 BCN STA 12:50 Report 06:45", O);
check("STD/STA + Report: 02:45Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z", `inicio=${iso(flights(r)[0]?.startUtc)}`);
r = parseRoster("Flight EK185\nSTD 13 Dec 2026, 08:15 Dubai (DXB)\nSTA 13 Dec 2026, 12:50 Barcelona (BCN)", O);
check("Forma par STD/STA con ciudades: 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `n=${flights(r).length}`);

// 2) "Check-in closes" y "Boarding" NO son report (controles: el
// "Check-in" a secas SIGUE siendo report).
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Check-in closes 07:15", O);
check("'Check-in closes 07:15': NO es report, empieza 04:15Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z", `inicio=${iso(flights(r)[0]?.startUtc)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nCheck-in closes 07:15", O);
check("'Check-in closes 07:15' en línea siguiente: empieza 04:15Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z", `inicio=${iso(flights(r)[0]?.startUtc)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Boarding 07:35", O);
check("'Boarding 07:35': NO es report, empieza 04:15Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z", `inicio=${iso(flights(r)[0]?.startUtc)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBoarding 07:35", O);
check("'Boarding 07:35' en línea siguiente: empieza 04:15Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z", `inicio=${iso(flights(r)[0]?.startUtc)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Gate closes 07:15", O);
check("'Gate closes 07:15': NO es report, empieza 04:15Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z", `inicio=${iso(flights(r)[0]?.startUtc)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Check-in 06:45", O);
check("'Check-in 06:45' detrás: SIGUE siendo report, 02:45Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z", `inicio=${iso(flights(r)[0]?.startUtc)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Check-in 05:15", O);
check("'Check-in 05:15' detrás: SIGUE siendo report, 01:15Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T01:15:00.000Z", `inicio=${iso(flights(r)[0]?.startUtc)}`);

// 3) Reserve.
r = parseRoster("13-Dec-26 Reserve 08:00-16:00", O);
check("'Reserve 08:00-16:00': standby 04:00Z->12:00Z", r.events.length === 1 && r.events[0].category === "standby" && iso(r.events[0].startUtc) === "2026-12-13T04:00:00.000Z" && iso(r.events[0].endUtc) === "2026-12-13T12:00:00.000Z", `n=${r.events.length} cat=${r.events[0]?.category}`);
r = parseRoster("13-Dec-26 Reserve", O);
check("'Reserve' sin horas (ciclo 21): día completo de reserva, sin horas inventadas", r.events.length === 1 && r.events[0].category === "standby" && r.events[0].isAllDay && r.unparsed.length === 0, `eventos=${r.events.length} unparsed=${r.unparsed.length}`);
r = parseRoster("13-Dec-26 Standby in Dubai 08:00-16:00", O);
check("'Standby in Dubai 08:00-16:00': standby 04:00Z->12:00Z", r.events.length === 1 && r.events[0].category === "standby" && iso(r.events[0].startUtc) === "2026-12-13T04:00:00.000Z", `n=${r.events.length} cat=${r.events[0]?.category}`);

// 4) Ida y vuelta en una línea.
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00", O);
check("Dos vuelos en una línea: 2 vuelos, EK186 sale 14:30Z 13 dic", flights(r).length === 2 && iso(flights(r)[1].depUTC) === "2026-12-13T14:30:00.000Z" && iso(flights(r)[1].arrUTC) === "2026-12-13T21:00:00.000Z", `n=${flights(r).length}`);
check("Dos vuelos en una línea: números completos EK185/EK186", flights(r)[0]?.flightNum === "EK185" && flights(r)[1]?.flightNum === "EK186", `${flights(r).map((f) => f.flightNum).join(",")}`);
r = parseRoster("13-Dec-26 EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00", O);
check("'EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00': 2 vuelos", flights(r).length === 2 && flights(r)[0].flightNum === "EK185" && flights(r)[1].flightNum === "EK186", `n=${flights(r).length} ${flights(r).map((f) => f.flightNum).join(",")}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 EK186 BCN 15:30 DXB 01:00 Duty End 01:30", O);
check("Dos vuelos en una línea + Duty End 2ª pata: EK186 termina 21:30Z 13 dic", flights(r).length === 2 && iso(flights(r)[1].endUtc) === "2026-12-13T21:30:00.000Z", `fin2=${iso(flights(r)[1]?.endUtc)}`);
r = parseRoster("13-Dec-26 EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00 Duty End 01:30", O);
check("'EK185/186' + Duty End: EK186 termina 21:30Z 13 dic", flights(r).length === 2 && iso(flights(r)[1].endUtc) === "2026-12-13T21:30:00.000Z", `fin2=${iso(flights(r)[1]?.endUtc)}`);

// 5) Número de vuelo al final, sin guiones (y el control sin guion).
r = parseRoster("13-Dec-26 DXB 08:15 BCN 12:50 EK185", O);
check("Número al final 'DXB 08:15 BCN 12:50 EK185': 1 vuelo 04:15Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && flights(r)[0].flightNum === "EK185", `n=${flights(r).length} ${flights(r)[0]?.flightNum}`);
r = parseRoster("13-Dec-26 06:45 DXB 08:15 BCN EK185", O);
check("Sin guion: report+salida NO se lee como salida (seguro)", flights(r).length === 0 && r.unparsed.length >= 1, `vuelos=${flights(r).length} unparsed=${r.unparsed.length}`);
r = parseRoster("13-Dec-26 DXB-BCN 08:15-12:50 EK185", O);
check("Ruta primero con guion (pin ciclo 16): 1 vuelo 04:15Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `n=${flights(r).length}`);

// 6) "Operated by" y fecha con mes en letras + hora pegada.
r = parseRoster("13-Dec-26 EK185 operated by Emirates DXB 08:15 BCN 12:50", O);
check("'operated by Emirates': 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `n=${flights(r).length}`);
r = parseRoster("13 Dec 2026 08:15 EK185 DXB BCN 12:50", O);
check("'13 Dec 2026 08:15 EK185 DXB BCN 12:50': 1 vuelo 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z", `n=${flights(r).length}`);
r = parseRoster("13 Dec 2026 06:45 EK185 DXB 08:15 BCN 12:50", O);
check("Fecha con mes + hora + report: NO se reescribe mal, empieza 02:45Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z", `inicio=${iso(flights(r)[0]?.startUtc)}`);

// 7) Rangos cortos con el mes una sola vez.
r = parseRoster("Trip 6185 DXB-BCN 13-14 Dec 2026 EK185 DXB 08:15 BCN 12:50", O);
check("Cabecera 'Trip 6185 DXB-BCN 13-14 Dec 2026': 1 vuelo el 13 dic", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", `n=${flights(r).length} ${flights(r)[0]?.date}`);
r = parseRoster("13-14 Dec LV", O);
check("'13-14 Dec LV': 2 días libres (13 y 14)", r.events.filter((e) => e.isAllDay && e.code === "LV").length === 2, `n=${r.events.length} ${r.events.map((e) => e.date).join(",")}`);
r = parseRoster("06-11 Dec 26 SBY 08:00-16:00", O);
check("'06-11 Dec 26 SBY 08:00-16:00': 6 días standby, nunca libres", r.events.filter((e) => e.category === "standby").length === 6 && r.events.filter((e) => e.category === "off").length === 0, `standby=${r.events.filter((e) => e.category === "standby").length}`);
r = parseRoster("28-02 Jan 27 LV", O);
check("'28-02 Jan 27 LV': 6 días libres cruzando de año", r.events.filter((e) => e.isAllDay && e.code === "LV").length === 6, `n=${r.events.filter((e) => e.isAllDay).length} ${r.events.map((e) => e.date).join(",")}`);
r = parseRoster("13-14 Dec 2026", O);
check("'13-14 Dec 2026' solo: 0 eventos, sin días fantasmas", r.events.length === 0 && r.unassignedDays.length === 0, `eventos=${r.events.length} sinAsignar=${r.unassignedDays.length}`);
r = parseRoster("01-31 Dec 2026", O);
check("'01-31 Dec 2026' (encabezado del mes): 0 eventos, sin días fantasmas", r.events.length === 0 && r.unassignedDays.length === 0, `eventos=${r.events.length} sinAsignar=${r.unassignedDays.length}`);
r = parseRoster("Trip 6185 DXB-BCN 13-14 Dec 2026\nEK185 DXB 08:15 BCN 12:50", O);
check("Cabecera de viaje + vuelo en la línea siguiente: 1 vuelo el 13 dic", flights(r).length === 1 && flights(r)[0].date === "2026-12-13", `n=${flights(r).length} ${flights(r)[0]?.date}`);
r = parseRoster("01-31 Dec 2026\n13-Dec-26 EK185 DXB 08:15 BCN 12:50", O);
check("Encabezado del mes + día con vuelo: 1 vuelo, sin día 31 fantasma", flights(r).length === 1 && r.unassignedDays.length === 0, `n=${flights(r).length} sinAsignar=${r.unassignedDays.length}`);

// 8) Pines de la sonda que ya pasaban (no deben romperse).
r = parseRoster("EK185 departs Dubai (DXB) at 08:15 on Sunday 13 December 2026, arrives Barcelona (BCN) at 12:50", O);
check("Prosa con IATA entre paréntesis: 04:15Z->11:50Z", flights(r).length === 1 && iso(flights(r)[0].depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r)[0].arrUTC) === "2026-12-13T11:50:00.000Z", `n=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Hotel Melia Sky check-in 14:00", O);
check("Hotel check-in 14:00: NO alarga el servicio, fin 11:50Z", flights(r).length === 1 && iso(flights(r)[0].endUtc) === "2026-12-13T11:50:00.000Z", `fin=${iso(flights(r)[0]?.endUtc)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nBus 05:15", O);
check("'Bus 05:15' en línea siguiente: NO es report, empieza 04:15Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z", `inicio=${iso(flights(r)[0]?.startUtc)}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nE-Gate 06:15", O);
check("'E-Gate 06:15' en línea siguiente: NO es report, empieza 04:15Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T04:15:00.000Z", `inicio=${iso(flights(r)[0]?.startUtc)}`);
r = parseRoster("13-Dec-26 SBY DXB 08:00-16:00", O);
check("'SBY DXB 08:00-16:00': standby 04:00Z->12:00Z", r.events.length === 1 && iso(r.events[0].startUtc) === "2026-12-13T04:00:00.000Z" && iso(r.events[0].endUtc) === "2026-12-13T12:00:00.000Z", `n=${r.events.length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nNext: EK186 BCN 15:30 DXB 01:00", O);
check("'Next: EK186...' sin fecha: 2º vuelo el 13 dic 14:30Z (no se inventa el 14)", flights(r).length === 2 && iso(flights(r)[1].depUTC) === "2026-12-13T14:30:00.000Z", `n=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nReturn EK186 BCN 15:30 DXB 01:00", O);
check("'Return EK186...' sin fecha: 2º vuelo el 13 dic 14:30Z (no se inventa el 14)", flights(r).length === 2 && iso(flights(r)[1].depUTC) === "2026-12-13T14:30:00.000Z", `n=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover Barcelona 25h05\n14-Dec-26 EK186 BCN 15:30 DXB 01:00", O);
check("'Layover Barcelona 25h05' entre vuelos: layover hasta la salida 14:30Z", r.events.some((e) => e.kind === "layover" && iso(e.endUtc) === "2026-12-14T14:30:00.000Z"), r.events.map((e) => `${e.kind} ${iso(e.endUtc)}`).join(" | "));
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nHotel Melia Sky Barcelona", O);
check("Hotel con nombre de ciudad en la línea siguiente: 1 vuelo, sin día fantasma", flights(r).length === 1 && r.unparsed.length === 0 && r.unassignedDays.length === 0, `unparsed=${r.unparsed.length} sinAsignar=${r.unassignedDays.length}`);
r = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00 (+1 day)", O);
check("'(+1 day)': 14:30Z->21:00Z", flights(r).length === 1 && iso(flights(r)[0].arrUTC) === "2026-12-14T21:00:00.000Z", `n=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50, Report 06:45, Duty End 13:20", O);
check("Etiquetas con comas: 02:45Z->12:20Z", flights(r).length === 1 && iso(flights(r)[0].startUtc) === "2026-12-13T02:45:00.000Z" && iso(flights(r)[0].endUtc) === "2026-12-13T12:20:00.000Z", `n=${flights(r).length}`);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Duty End 13:20\n14-Dec-26 EK186 BCN 15:30 DXB 01:00 Duty End 01:30", O);
check("Dos patas con Duty End: EK186 termina 21:30Z 14 dic", flights(r).length === 2 && iso(flights(r)[1].endUtc) === "2026-12-14T21:30:00.000Z", `fin2=${iso(flights(r)[1]?.endUtc)}`);

// 9) Decisiones documentadas (lo que NO se cambia).
r = parseRoster("13 December 2026, EK185, Dubai to Barcelona, 08:15–12:50", O);
check("Ruta por ciudad SIN IATA: 0 eventos + aviso 'parece un vuelo' (decisión ciclos 10/12/14)", flights(r).length === 0 && r.unparsed.length === 1 && /parece un vuelo/.test(r.unparsed[0]?.reason || "") && r.unassignedDays.length === 0, `n=${flights(r).length} unparsed=${r.unparsed.length}`);
r = parseRoster("Your flight EK185 from Dubai to Barcelona departs 13 December 2026 at 08:15 and arrives at 12:50.", O);
check("Correo natural por ciudad: 0 eventos + aviso (pin ciclo 12)", r.events.length === 0 && r.unparsed.length === 1 && /parece un vuelo/.test(r.unparsed[0]?.reason || ""), `n=${r.events.length}`);
r = parseRoster("Sat 13 Dec 2026 EK185 Departs Dubai 08:15 Arrives Barcelona 12:50", O);
check("'Departs Dubai / Arrives Barcelona' sin IATA: 0 eventos + aviso (pin ciclo 14)", flights(r).length === 0 && r.unparsed.length >= 1, `n=${flights(r).length}`);
r = parseRoster("13-Dec-26 185 DXB 08:15 Barcelona 12:50", O);
check("Destino 'Barcelona' sin IATA: 0 eventos + aviso (pin ciclo 10)", r.events.length === 0 && r.unparsed.length === 1 && /parece un vuelo/.test(r.unparsed[0]?.reason || ""), `n=${r.events.length}`);
r = parseRoster("14-Dec-26 Hotel Melia Sky Barcelona 08:00-16:00", O);
check("Hotel CON horas: se revisa como duty (pin ciclo 15)", r.unparsed.length === 1 && r.unparsed[0].reason.includes("HOTEL"), JSON.stringify(r.unparsed.map((u) => u.reason)));
r = parseRoster("13-Dec-26 RST", O);
check("RST: sigue sin interpretarse a propósito", r.events.length === 0 && r.unparsed.length === 1);
r = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50\nLayover 25h05", O);
check("Layover 25h05 solo: no crea un evento de layover por sí sola", r.events.length === 1 && flights(r).length === 1);

// 10) La tabla de códigos tiene 109 (RESERVE es el 109).
{
  const { EVENT_CODES } = await import("/home/hatch/workspace/rostercal-mejorado/event_codes.js");
  check("La tabla tiene 117 códigos (RESERVE dentro)", Object.keys(EVENT_CODES).length === 117, `códigos=${Object.keys(EVENT_CODES).length}`);
}

// 11) Regresión diciembre 2026 + .ics v3.45.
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
