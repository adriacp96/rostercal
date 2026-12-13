// Ciclo 5 — sonda de formatos que la v3.3 no había visto.
// Cada caso se reproduce ANTES de arreglarlo (como en los ciclos 3 y 4):
//  1) Report DESPUÉS del vuelo (formato de la página Trip):
//     "EK185 DXB 08:15 BCN 12:50 Report 06:45 Duty End 13:20" — el report
//     debe empezar el evento a las 02:45Z, no a la salida (04:15Z).
//  2) Llegada con "+1": "EK186 BCN 15:30 DXB 01:00+1".
//  3) Número de vuelo con cero a la izquierda: "EK0185" debe ser EK185.
//  4) Cabecera real de la vista Print (My Roster, Staff No., rango de mes):
//     no debe crear días fantasma ni comerse el vuelo.
//  5) Meses en español: "13-dic-26", "13-ene-27", "13 de diciembre de 2026".
//  6) Vuelo de una sola pata de la página Trip con el report detrás:
//     "EK567 BLR 20:20 DXB 23:00 Report 19:30".
//  7) Horas con punto: "08.15" en vez de "08:15".
//  8) Llegada a medianoche ("00:00") y salida 23:55 con llegada 00:30.
//  9) Destinos reales de Emirates que faltaban en la tabla (14 nuevos).
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";
import { AIRPORTS } from "/home/hatch/workspace/rostercal-mejorado/airports.js";

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
  if (!cond) failures++;
}
function iso(d) { return d ? d.toISOString() : "null"; }
const flights = (r) => {
  const m = {};
  for (const e of r.events) if (e.flightNum) m[e.flightNum] = e;
  return m;
};

// --- 1) Report después del vuelo (página Trip) ---
const t = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06:45 Duty End 13:20");
check("T Report detrás: el evento empieza al report 02:45Z", iso(flights(t)["EK185"]?.startUtc) === "2026-12-13T02:45:00.000Z", iso(flights(t)["EK185"]?.startUtc));
check("T Report detrás: termina al fin de servicio 12:20Z", iso(flights(t)["EK185"]?.endUtc) === "2026-12-13T12:20:00.000Z", iso(flights(t)["EK185"]?.endUtc));
const t2 = parseRoster("13-Dec-26 EK185 DXB 08:15 BCN 12:50 Report 06:45 E-Gate 06:15 Duty End 13:20");
check("T2 eGate detrás: la descripción lo trae", (flights(t2)["EK185"]?.description || "").includes("eGate 06:15"), flights(t2)["EK185"]?.description || "");

// --- 2) Llegada con "+1" ---
const p = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00+1");
check("P '+1': EK186 llega 21:00Z 14 dic", iso(flights(p)["EK186"]?.arrUTC) === "2026-12-14T21:00:00.000Z", iso(flights(p)["EK186"]?.arrUTC));
const p2 = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 01:00 +1");
check("P2 '+1' con espacio: EK186 llega 21:00Z 14 dic", iso(flights(p2)["EK186"]?.arrUTC) === "2026-12-14T21:00:00.000Z", iso(flights(p2)["EK186"]?.arrUTC));

// --- 3) Cero a la izquierda en el número de vuelo ---
const z = parseRoster("13-Dec-26 06:45 EK0185 DXB 08:15 BCN 12:50");
check("Z 'EK0185' se normaliza a EK185", !!flights(z)["EK185"] && !flights(z)["EK0185"], Object.keys(flights(z)).join(","));

// --- 3b) El mismo vuelo con y sin cero no se duplica ---
const z2 = parseRoster("15-Jul-27 06:00 EK001 DXB 07:45 LHR 12:15\n15-Jul-27 06:00 EK1 DXB 07:45 LHR 12:15");
check("Z2 'EK001' + 'EK1' el mismo día: 1 solo evento", z2.events.filter((e) => e.kind === "flight").length === 1, `vuelos=${z2.events.filter((e) => e.kind === "flight").length}`);
const h = parseRoster("My Roster\nStaff No. 497247\nName: Adria Casanovas Pozo\nGrade: GR1\nDecember 2026\n01-Dec-26 to 31-Dec-26\nDate Type Rep. time Departure Flight Station Time Arrival Station Time Dur. Duty End\n13-Dec-26 06:45 185 DXB 08:15 BCN 12:50 07:35 13:20");
check("H cabecera: 1 vuelo EK185 y nada más", Object.keys(flights(h)).length === 1 && !!flights(h)["EK185"], `vuelos=${Object.keys(flights(h))} eventos=${h.events.length}`);
check("H cabecera: 0 días sin asignación y 0 sin interpretar", h.unassignedDays.length === 0 && h.unparsed.length === 0, `unassigned=${JSON.stringify(h.unassignedDays)} unparsed=${h.unparsed.length}`);

// --- 5) Meses en español ---
const s1 = parseRoster("13-dic-26 06:45 185 DXB 08:15 BCN 12:50");
check("S1 '13-dic-26' se lee", iso(flights(s1)["EK185"]?.depUTC) === "2026-12-13T04:15:00.000Z", iso(flights(s1)["EK185"]?.depUTC));
const s2 = parseRoster("13-ene-27 06:45 185 DXB 08:15 BCN 12:50");
check("S2 '13-ene-27' es 2027-01-13", flights(s2)["EK185"]?.date === "2027-01-13", flights(s2)["EK185"]?.date);
const s3 = parseRoster("13 de diciembre de 2026 06:45 185 DXB 08:15 BCN 12:50");
check("S3 '13 de diciembre de 2026' se lee", iso(flights(s3)["EK185"]?.depUTC) === "2026-12-13T04:15:00.000Z", iso(flights(s3)["EK185"]?.depUTC));
const s4 = parseRoster("13-abr-27 06:45 185 DXB 08:15 BCN 12:50");
check("S4 '13-abr-27' es 2027-04-13", flights(s4)["EK185"]?.date === "2027-04-13", flights(s4)["EK185"]?.date);
const s5 = parseRoster("13-ago-27 06:45 185 DXB 08:15 BCN 12:50");
check("S5 '13-ago-27' es 2027-08-13", flights(s5)["EK185"]?.date === "2027-08-13", flights(s5)["EK185"]?.date);

// --- 6) Pata suelta de la página Trip, report detrás ---
const u = parseRoster("21-Dec-26 EK567 BLR 20:20 DXB 23:00 Report 19:30");
check("U EK567 empieza al report 19:30 BLR = 14:00Z", iso(flights(u)["EK567"]?.startUtc) === "2026-12-21T14:00:00.000Z", iso(flights(u)["EK567"]?.startUtc));
check("U EK567 llega 23:00 DXB = 19:00Z", iso(flights(u)["EK567"]?.arrUTC) === "2026-12-21T19:00:00.000Z", iso(flights(u)["EK567"]?.arrUTC));

// --- 7) Horas con punto ---
const d = parseRoster("13-Dec-26 06.45 185 DXB 08.15 BCN 12.50");
check("D '08.15' con punto: dep 04:15Z y arr 11:50Z", iso(flights(d)["EK185"]?.depUTC) === "2026-12-13T04:15:00.000Z" && iso(flights(d)["EK185"]?.arrUTC) === "2026-12-13T11:50:00.000Z", iso(flights(d)["EK185"]?.depUTC));

// --- 8) Medianoche ---
const m0 = parseRoster("14-Dec-26 EK186 BCN 15:30 DXB 00:00");
check("M llegada 00:00: EK186 llega 20:00Z 14 dic", iso(flights(m0)["EK186"]?.arrUTC) === "2026-12-14T20:00:00.000Z", iso(flights(m0)["EK186"]?.arrUTC));
const m1 = parseRoster("13-Dec-26 EK841 DXB 23:55 DOH 00:30");
check("M2 salida 23:55, llegada 00:30: dep 19:55Z, arr 21:30Z", iso(flights(m1)["EK841"]?.depUTC) === "2026-12-13T19:55:00.000Z" && iso(flights(m1)["EK841"]?.arrUTC) === "2026-12-13T21:30:00.000Z", `${iso(flights(m1)["EK841"]?.depUTC)} -> ${iso(flights(m1)["EK841"]?.arrUTC)}`);

// --- 9) Destinos nuevos de Emirates (salida DXB 09:00 = 05:00Z, llegada 20:30 local) ---
const newAirports = [
  ["NKG", "2027-01-15T12:30:00.000Z"], ["CGO", "2027-01-15T12:30:00.000Z"],
  ["WUH", "2027-01-15T12:30:00.000Z"], ["YNT", "2027-01-15T12:30:00.000Z"],
  ["SHE", "2027-01-15T12:30:00.000Z"], ["TAO", "2027-01-15T12:30:00.000Z"],
  ["FOC", "2027-01-15T12:30:00.000Z"], ["XMN", "2027-01-15T12:30:00.000Z"],
  ["MUX", "2027-01-15T15:30:00.000Z"], ["CGP", "2027-01-15T14:30:00.000Z"],
  ["KGL", "2027-01-15T18:30:00.000Z"], ["COO", "2027-01-15T19:30:00.000Z"],
  ["TIF", "2027-01-15T17:30:00.000Z"], ["SVO", "2027-01-15T17:30:00.000Z"],
];
for (const [code, arrUTC] of newAirports) {
  const r = parseRoster(`15-Jan-27 123 DXB 09:00 ${code} 20:30`);
  check(`${code} en la tabla (llegada ${arrUTC})`, iso(flights(r)["EK123"]?.arrUTC) === arrUTC, iso(flights(r)["EK123"]?.arrUTC));
}
check("Tabla de aeropuertos: 237 destinos", Object.keys(AIRPORTS).length === 237, `n=${Object.keys(AIRPORTS).length}`);

// --- 10) El report del segundo tramo NO se le pega al primero ---
// "566 DXB 13:35 ... Duty End 18:05 Report 19:30 567 ..." — el 19:30 es
// el report del EK567, no del EK566: la ventana de 30 min–4 h antes de
// la salida lo rechaza para el primero (cae 18 h antes) y lo acepta
// para el segundo (19:30 BLR = 14:00Z).
const w = parseRoster("21-Dec-26 566 DXB 13:35 BLR 17:35 Duty End 18:05 Report 19:30 567 BLR 20:20 DXB 23:00");
check("W EK566 NO coge el report del EK567: empieza a la salida 09:35Z", iso(flights(w)["EK566"]?.startUtc) === "2026-12-21T09:35:00.000Z", iso(flights(w)["EK566"]?.startUtc));
check("W EK567 sí coge su report 19:30 BLR = 14:00Z", iso(flights(w)["EK567"]?.startUtc) === "2026-12-21T14:00:00.000Z", iso(flights(w)["EK567"]?.startUtc));

// --- 11) Espacios duros (non-breaking space) en las fechas ---
const nb = parseRoster("13 Dec 26 06:45 185 DXB 08:15 BCN 12:50".replace(/ /g, " "));
check("NBSP '13 Dec 26' con espacios duros se lee", iso(flights(nb)["EK185"]?.depUTC) === "2026-12-13T04:15:00.000Z", iso(flights(nb)["EK185"]?.depUTC));

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 5 PASAN" : `\n${failures} PRUEBAS DEL CICLO 5 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
