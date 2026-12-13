// Ciclo 7 — sonda de fallos que la v3.5 no había visto.
// Cada caso se reproduce ANTES de arreglarlo (como en los ciclos 3-6):
//  1) Avión entre el número y el origen ("EK185 B77W DXB 08:15 BCN
//     12:50", como pega la página Trip): el vuelo desaparecía entero y
//     el día salía como código "EK185" no reconocido. Y el primer intento
//     de arreglo (token de avión = número pelado) fue peor: "26 185" se
//     leía como vuelo 26 con avión "185" y se comía el vuelo real, igual
//     que el "45" de las 06:45. El token de avión exige letra o guion.
//  2) Pegado CSV / con pipes / con punto y coma: el vuelo se perdía en
//     silencio y el día quedaba como "sin asignación".
//  3) Horas con segundos ("08:15:00"): el vuelo se perdía en silencio.
//  4) RDO/GDO, "Día libre" y "Vacaciones" en español, y LAYOVER/REST
//     sin horas: se tragaban como "sin asignación" en silencio.
//  5) TRG, CRM, REFRESHER, TRAINING y DH: no existían como códigos.
//  6) Report sin etiqueta DETRÁS del vuelo ("... BCN 12:50 06:45",
//     como puede reordenar las columnas una extracción de PDF): el
//     evento empezaba en la salida y el report se perdía en silencio.
//     Pero la duración sola detrás ("07:35") NO es un report.
//  7) Ventana de códigos de 8 a 16 tokens: un prefijo largo empujaba
//     el código fuera y el día caía como "sin asignación".
import { parseRoster, generateICS } from "/home/hatch/workspace/rostercal-mejorado/app.js";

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
const ev = (r) => r.events;

// --- 1) Avión entre número y origen ---
let a = parseRoster("13-Dec-26 06:45 EK185 B77W DXB 08:15 BCN 12:50");
check("A1 B77W: EK185 existe, empieza al report 02:45Z", iso(flights(a)["EK185"]?.startUtc) === "2026-12-13T02:45:00.000Z", iso(flights(a)["EK185"]?.startUtc));
check("A1 B77W: EK185 termina en la llegada 11:50Z", iso(flights(a)["EK185"]?.endUtc) === "2026-12-13T11:50:00.000Z", iso(flights(a)["EK185"]?.endUtc));
check("A1 B77W: nada sin interpretar", a.unparsed.length === 0, JSON.stringify(a.unparsed));
a = parseRoster("13-Dec-26 06:45 EK185 B777-300ER DXB 08:15 BCN 12:50");
check("A2 B777-300ER: EK185 existe", !!flights(a)["EK185"], JSON.stringify(a.unparsed));
a = parseRoster("13-Dec-26 06:45 EK185 A350-900 DXB 08:15 BCN 12:50");
check("A3 A350-900: EK185 existe", !!flights(a)["EK185"], JSON.stringify(a.unparsed));
a = parseRoster("13-Dec-26 EK185 B77W DXB-BCN 08:15-12:50");
check("A4 Ruta con guion y avión: EK185 04:15Z→11:50Z", iso(flights(a)["EK185"]?.startUtc) === "2026-12-13T04:15:00.000Z" && iso(flights(a)["EK185"]?.endUtc) === "2026-12-13T11:50:00.000Z", `${iso(flights(a)["EK185"]?.startUtc)}→${iso(flights(a)["EK185"]?.endUtc)}`);
// --- 1b) Regresión: el número pelado NO es avión ---
a = parseRoster("13-Dec-26 06:45 185 DXB 08:15 BCN 12:50");
check("A5 Sin avión: sigue siendo EK185 (no EK45 ni EK26)", !!flights(a)["EK185"] && !flights(a)["EK45"] && !flights(a)["EK26"], Object.keys(flights(a)).join(","));
check("A5 Sin avión: empieza al report 02:45Z", iso(flights(a)["EK185"]?.startUtc) === "2026-12-13T02:45:00.000Z", iso(flights(a)["EK185"]?.startUtc));
a = parseRoster("31-Dec-26 12:50 187 DXB 14:20 BCN");
check("A6 Año 26 + vuelo 187: no hay vuelo fantasma EK26 ni EK12", !flights(a)["EK26"] && !flights(a)["EK12"], Object.keys(flights(a)).join(","));
check("A6 Año 26 + vuelo 187: EK187 queda sin interpretar (falta la llegada)", a.unparsed.some((u) => u.reason.includes("EK187")), JSON.stringify(a.unparsed));
a = parseRoster("18-Dec-26 21:20 EK538 B77W DXB 22:50 AMD");
check("A7 Incompleto con avión: EK538 sin interpretar, sin evento", a.unparsed.some((u) => u.reason.includes("EK538")) && !flights(a)["EK538"], JSON.stringify(a.unparsed));

// --- 2) Separadores CSV / pipes / punto y coma ---
a = parseRoster("13-Dec-26,06:45,185,DXB,08:15,BCN,12:50");
check("B1 CSV con comas: EK185 02:45Z→11:50Z", iso(flights(a)["EK185"]?.startUtc) === "2026-12-13T02:45:00.000Z" && iso(flights(a)["EK185"]?.endUtc) === "2026-12-13T11:50:00.000Z", `${iso(flights(a)["EK185"]?.startUtc)}→${iso(flights(a)["EK185"]?.endUtc)}`);
a = parseRoster("13-Dec-26 | 06:45 | 185 | DXB | 08:15 | BCN | 12:50");
check("B2 Pipes: EK185 existe", !!flights(a)["EK185"], JSON.stringify(a.unparsed));
a = parseRoster("13-Dec-26;06:45;185;DXB;08:15;BCN;12:50");
check("B3 Punto y coma: EK185 existe", !!flights(a)["EK185"], JSON.stringify(a.unparsed));
a = parseRoster("Fri, 13-Dec-26 06:45 185 DXB 08:15 BCN 12:50");
check("B4 'Fri, 13-Dec-26': EK185 existe (la coma no rompe la fecha)", !!flights(a)["EK185"], JSON.stringify(a.unparsed));
a = parseRoster("Dec 13, 2026 06:45 185 DXB 08:15 BCN 12:50");
check("B5 'Dec 13, 2026': EK185 el 13 dic 2026", flights(a)["EK185"]?.date === "2026-12-13", flights(a)["EK185"]?.date);

// --- 3) Horas con segundos ---
a = parseRoster("13-Dec-26 06:45 185 DXB 08:15:00 BCN 12:50:00");
check("C1 Segundos: EK185 02:45Z→11:50Z", iso(flights(a)["EK185"]?.startUtc) === "2026-12-13T02:45:00.000Z" && iso(flights(a)["EK185"]?.endUtc) === "2026-12-13T11:50:00.000Z", `${iso(flights(a)["EK185"]?.startUtc)}→${iso(flights(a)["EK185"]?.endUtc)}`);

// --- 4) Códigos de día libre / layover que se tragaban ---
a = parseRoster("04-Dec-26 RDO");
check("D1 RDO: día libre de día completo", ev(a).length === 1 && ev(a)[0].isAllDay && ev(a)[0].summary.includes("Día libre de roster"), ev(a).map((e) => e.summary).join("|"));
a = parseRoster("04-Dec-26 GDO");
check("D2 GDO: día libre garantizado de día completo", ev(a).length === 1 && ev(a)[0].isAllDay && ev(a)[0].summary.includes("garantizado"), ev(a).map((e) => e.summary).join("|"));
a = parseRoster("04-Dec-26 Día libre");
check("D3 'Día libre' en español: día libre, no 'sin asignación'", ev(a).length === 1 && ev(a)[0].isAllDay, `${ev(a).length} eventos, sin asignación=${a.unassignedDays.length}`);
a = parseRoster("06-Dec-26 Vacaciones");
check("D4 'Vacaciones' en español: vacaciones de día completo", ev(a).length === 1 && ev(a)[0].isAllDay && ev(a)[0].summary.includes("Vacaciones"), ev(a).map((e) => e.summary).join("|"));
a = parseRoster("26-Dec-26 LAYOVER");
check("D5 LAYOVER sin horas: evento de layover de día completo, sin ubicación Dubái", ev(a).length === 1 && ev(a)[0].isAllDay && ev(a)[0].kind === "layover" && ev(a)[0].location === "", `${ev(a).map((e) => e.summary + " loc=" + e.location).join("|")} sin asignación=${a.unassignedDays.length}`);
a = parseRoster("26-Dec-26 REST");
check("D6 REST sin horas: descanso de día completo", ev(a).length === 1 && ev(a)[0].isAllDay && ev(a)[0].kind === "layover", ev(a).map((e) => e.summary).join("|"));

// --- 5) Códigos de formación y deadhead ---
a = parseRoster("16-Dec-26 TRG 08:00-16:00");
check("E1 TRG con horas: formación 04:00Z→12:00Z", ev(a).length === 1 && iso(ev(a)[0].startUtc) === "2026-12-16T04:00:00.000Z" && iso(ev(a)[0].endUtc) === "2026-12-16T12:00:00.000Z", ev(a).map((e) => iso(e.startUtc)).join("|"));
a = parseRoster("16-Dec-26 CRM 09:00-13:00");
check("E2 CRM con horas: formación 05:00Z→09:00Z", ev(a).length === 1 && iso(ev(a)[0].startUtc) === "2026-12-16T05:00:00.000Z", ev(a).map((e) => iso(e.startUtc)).join("|"));
a = parseRoster("16-Dec-26 REFRESHER 08:00-12:00");
check("E3 REFRESHER con horas: formación", ev(a).length === 1 && ev(a)[0].category === "training", ev(a).map((e) => e.summary).join("|"));
a = parseRoster("16-Dec-26 DH 08:00-16:00");
check("E4 DH con horas: duty de traslado con horas", ev(a).length === 1 && ev(a)[0].category === "general", ev(a).map((e) => e.summary).join("|"));
a = parseRoster("16-Dec-26 DH");
check("E5 DH sin horas ni vuelo: no interpretado, nunca 'sin asignación' ni libre", a.unparsed.length === 1 && a.unassignedDays.length === 0, JSON.stringify(a.unparsed));
a = parseRoster("16-Dec-26 SEP 08:00-12:00");
check("E6 SEP con horas: formación 04:00Z→08:00Z (ciclo 41: la guarda de findCode distingue el código del mes)", ev(a).length === 1 && ev(a)[0].category === "training" && iso(ev(a)[0].startUtc) === "2026-12-16T04:00:00.000Z" && iso(ev(a)[0].endUtc) === "2026-12-16T08:00:00.000Z", ev(a).map((e) => e.summary).join("|"));

// --- 6) Report sin etiqueta detrás del vuelo ---
a = parseRoster("13-Dec-26 185 DXB 08:15 BCN 12:50 06:45");
check("F1 Rep detrás sin etiqueta: empieza al report 02:45Z", iso(flights(a)["EK185"]?.startUtc) === "2026-12-13T02:45:00.000Z", iso(flights(a)["EK185"]?.startUtc));
a = parseRoster("13-Dec-26 185 DXB 08:15 BCN 12:50 07:35");
check("F2 Duración sola detrás: NO es report, empieza en la salida 04:15Z", iso(flights(a)["EK185"]?.startUtc) === "2026-12-13T04:15:00.000Z", iso(flights(a)["EK185"]?.startUtc));
a = parseRoster("13-Dec-26 185 DXB 08:15 BCN 12:50 07:35 13:20");
check("F3 Fin de servicio detrás: termina 12:20Z (no se rompe con el arreglo F1)", iso(flights(a)["EK185"]?.endUtc) === "2026-12-13T12:20:00.000Z", iso(flights(a)["EK185"]?.endUtc));

// --- 7) Ventana de códigos ampliada ---
a = parseRoster("13-Dec-26 ART OF SERVICE BUSINESS CLASS DAY 1 (AM) EXTRA WORDS HERE AJA1 06:45-15:30");
check("G1 AJA1 en el token 13: formación 02:45Z→11:30Z", ev(a).length === 1 && iso(ev(a)[0].startUtc) === "2026-12-13T02:45:00.000Z", ev(a).map((e) => e.summary).join("|"));

// --- 8) Diciembre 2026 sigue igual + .ics regenerado ---
import { readFileSync } from "node:fs";
const dec = parseRoster(readFileSync("/home/hatch/workspace/rostercal-mejorado/test-roster-dic2026.txt", "utf8"), { defaultYear: 2026, defaultMonth: 11 });
check("H1 Diciembre: EK185 sigue 02:45Z→12:20Z", iso(flights(dec)["EK185"]?.startUtc) === "2026-12-13T02:45:00.000Z" && iso(flights(dec)["EK185"]?.endUtc) === "2026-12-13T12:20:00.000Z", `${iso(flights(dec)["EK185"]?.startUtc)}→${iso(flights(dec)["EK185"]?.endUtc)}`);
check("H2 Diciembre: 24 eventos en el .ics", (generateICS(dec.events).match(/BEGIN:VEVENT/g) || []).length === 24);
const ics = generateICS(dec.events);
check("H3 .ics v3.45: PRODID v3.45", ics.includes("PRODID:-//RosterCal v3.45//"));
check("H3 .ics: CRLF, máx. 75 octetos por línea", ics.endsWith("\r\n") && !/(?<!\r)\n/.test(ics) && Math.max(...ics.split("\r\n").map((l) => new TextEncoder().encode(l).length)) <= 75);

console.log(failures === 0 ? "\nTODAS LAS PRUEBAS DEL CICLO 7 PASAN" : `\n${failures} PRUEBAS DEL CICLO 7 FALLAN`);
process.exit(failures === 0 ? 0 : 1);
