// Ciclo 24 — parser: el payload exacto que manda el bookmarklet Magic.
// El bookmarklet de magicroster (rostercal.click) clona #PrintRosterDiv-
// ModalBody, quita el SVG y los <style>, y manda su innerText (líneas no
// vacías) con postMessage {type:'ROSTER_DATA', text}. La v3.22 perdió el
// modo Magic entero, así que este ciclo lo restaura; el parser ya leía
// bien ese texto, y aquí queda fijado para que no se rompa nunca más:
//  1) El txt de diciembre 2026 YA ES ese innerText (cabecera "My Roster",
//     rango de fechas y fila de columnas): 24 eventos, 6 vuelos completos,
//     4 tramos sin interpretar (llegadas no verificadas, sin inventar).
//  2) Cromo extra del modal (botones Print/Email/Close, "Trip No. 6185",
//     "Trip Detail", cabecera de staff): se ignora en silencio, sin crear
//     eventos falsos ni líneas sin interpretar.
//  3) Doble pegado del mismo mes: no duplica eventos (24, no 48).
//  4) El texto con el rango "01-Dec-26 to 31-Dec-26" no crea un día 31
//     fantasma ni un evento por el "31" del rango.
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

// 1) Payload del bookmarklet tal cual: 24 eventos, 6 vuelos completos.
let r = parseRoster(base, O);
check("Payload Magic: 24 eventos", r.events.length === 24, `n=${r.events.length}`);
check("Payload Magic: 6 vuelos completos", flights(r).length === 6, `n=${flights(r).length}`);
check("Payload Magic: EK185 04:15Z->11:50Z", iso(flights(r).find((f) => f.flightNum === "EK185")?.depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(r).find((f) => f.flightNum === "EK185")?.arrUTC) === "2026-12-13T11:50:00.000Z");
check("Payload Magic: EK186 14:30Z->21:00Z", iso(flights(r).find((f) => f.flightNum === "EK186")?.depUTC) === "2026-12-14T14:30:00.000Z" && iso(flights(r).find((f) => f.flightNum === "EK186")?.arrUTC) === "2026-12-14T21:00:00.000Z");
check("Payload Magic: 4 tramos sin interpretar (llegadas sin verificar)", r.unparsed.length === 4, JSON.stringify(r.unparsed.map((u) => u.line)));
check("Payload Magic: 15/20/24 dic sin evento", !r.events.some((e) => ["2026-12-15", "2026-12-20", "2026-12-24"].includes(e.date)));
check("Payload Magic: layovers LAX y BCN", r.events.some((e) => e.kind === "layover" && e.location?.includes("LAX")) && r.events.some((e) => e.kind === "layover" && e.location?.includes("BCN")));
check("Payload Magic: 3 días sin asignación (15, 20, 24)", r.unassignedDays.length === 3, JSON.stringify(r.unassignedDays.map((d) => d.date)));

// 2) Cromo del modal alrededor del texto: nada cambia.
const chrome = "Print\nEmail\nClose\n" + base + "\nPrint\nEmail\n";
r = parseRoster(chrome, O);
check("Cromo Print/Email/Close: 24 eventos", r.events.length === 24, `n=${r.events.length}`);
check("Cromo Print/Email/Close: 4 sin interpretar, ni uno más", r.unparsed.length === 4, JSON.stringify(r.unparsed.map((u) => u.line)));
const staff = "My Roster\nAdria Test\nStaff No. 123456\n" + base;
r = parseRoster(staff, O);
check("Cabecera de staff: 24 eventos", r.events.length === 24, `n=${r.events.length}`);
check("Cabecera de staff: sin líneas sin interpretar nuevas", r.unparsed.length === 4, JSON.stringify(r.unparsed.map((u) => u.line)));
check("Cabecera de staff: el número 123456 no es un vuelo", !r.events.some((e) => (e.summary || "").includes("123456")));
const trip = base + "\nTrip No. 6185\nTrip Detail";
r = parseRoster(trip, O);
check("Trip No./Trip Detail: 24 eventos", r.events.length === 24, `n=${r.events.length}`);
check("Trip No./Trip Detail: 4 sin interpretar", r.unparsed.length === 4, JSON.stringify(r.unparsed.map((u) => u.line)));

// 3) Doble pegado del mismo mes: no duplica.
r = parseRoster(base + "\n" + base, O);
check("Doble pegado: 24 eventos, no 48", r.events.length === 24, `n=${r.events.length}`);
check("Doble pegado: 4 sin interpretar", r.unparsed.length === 4, JSON.stringify(r.unparsed.map((u) => u.line)));

// 4) El rango "01-Dec-26 to 31-Dec-26" no crea días fantasmas.
r = parseRoster("My Roster\n01-Dec-26 to 31-Dec-26\n13-Dec-26 06:45 185 DXB 08:15 BCN 12:50", O);
check("Rango de fechas: 1 vuelo, sin día 31 fantasma", flights(r).length === 1 && !r.events.some((e) => e.date === "2026-12-31"), `n=${r.events.length}`);

// 5) Regresión diciembre 2026 + .ics v3.45.
r = parseRoster(base, O);
const ics = generateICS(r.events);
check("ICS v3.45: 24 eventos, CRLF, PRODID v3.45", (ics.match(/BEGIN:VEVENT/g) || []).length === 24 && ics.includes("PRODID:-//RosterCal v3.45//") && ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics));
check("ICS v3.45: ninguna línea pasa de 75 octetos", Math.max(...ics.split("\r\n").map((l) => Buffer.byteLength(l, "utf8"))) <= 75);
const icsFile = readFileSync("/home/hatch/workspace/rostercal-mejorado/roster-ejemplo-dic2026.ics", "utf8");
check("ICS de ejemplo en disco: PRODID v3.45 y 24 eventos", icsFile.includes("PRODID:-//RosterCal v3.45//") && (icsFile.match(/BEGIN:VEVENT/g) || []).length === 24);

console.log(failures === 0 ? "TODAS LAS PRUEBAS DEL CICLO 24 PASAN" : `${failures} FALLOS EN EL CICLO 24`);
process.exit(failures === 0 ? 0 : 1);
