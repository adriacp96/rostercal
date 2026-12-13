# RosterCal v3.27 — Roster Emirates → Calendario

Convierte tu roster de Emirates en eventos de calendario para iPhone, en 1 toque.

## En 1 toque

**Con el marcador Magic (lo más rápido):** en [rostercal.click](https://rostercal.click) guarda el marcador **“🪄 Magic Roster”** una vez en favoritos. Cada mes, estando en la vista **Print/email** del roster, pulsa el marcador: el mes entra solo en la vista Magic y pulsa **“Importar al calendario”**.

**A mano (si el marcador no manda el texto):** abre RosterCal — verás la misma vista Magic — y pulsa **“¿No llegó el roster? Pégalo a mano”**: pega el texto copiado de la vista “My Roster” (Print/email) y pulsa **“Generar eventos”**. Luego revisa la vista previa y pulsa **“Importar al calendario”** → elige Calendario → **Añadir todo** al calendario **“Emirates Roster”**.

Cada mes, igual. Si el roster cambia (swap), repite y borra antes el calendario “Emirates Roster” del mes.

## Qué hace bien por dentro

- **Horas en UTC, siempre.** Cada hora local se convierte con su zona IANA real (salida en zona de origen, llegada en zona de destino), con horario de verano. Nada se mueve de día al cruzar husos.
- **Nunca inventa horas.** Si falta una hora de llegada, el tramo se marca como sin interpretar. Un día en blanco no es un día libre. “Sin asignación” (NPA) tampoco.
- **Cancelados y retrasos, a la vista:** un vuelo cancelado no se importa (sale en su propio aviso y no bloquea el resto del mes); si marca retraso, se importa con las horas del roster y se avisa en ámbar.
- **Avisos visibles:** si no se puede determinar un fin de servicio o un aeropuerto no está en la tabla, sale un aviso ámbar en vez de inventar nada. Y si el texto no trae mes ni año (formato antiguo), se usa el mes que elige la usuaria en el campo de mes.
- **Un evento por tramo**, que empieza a la hora de report y termina al fin de servicio (si se conocen). Alarma 3 h antes solo en vuelos.- **Privacidad real:** todo ocurre en tu teléfono. Cero llamadas de red, sin cuentas, sin subir el roster. La v2 enviaba cada roster a una base de datos externa: eso está eliminado.
- **Vista previa con control:** cada evento se puede incluir o excluir con una casilla antes de importar, y el .ics se puede copiar al portapapeles. Modo claro y oscuro según el iPhone.
- **Sin dependencias externas:** no hay CDN ni librerías remotas. Funciona sin conexión una vez instalada.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | La app (español, móvil primero) |
| `ui.js` | Interfaz: pegar, vista previa, compartir/descargar .ics |
| `app.js` | Parser del roster + generador .ics (RFC 5545) |
| `airports.js` | 238 aeropuertos → zona horaria IANA |
| `event_codes.js` | 111 códigos de duty exactos (XX, LV, AJA1/2, RDO/GDO, TRG, CRM, DH, standby, NPA, ANN, ML, PL, COMP, PH, UL, CBT, ELRN, LPC, OPC, REC, RECURRENT, CHK, FAM, OBS, SDO…) + patrones para códigos nuevos |
| `styles.css` | Estilos locales, sin CDN |
| `manifest.json`, `sw.js`, `icon.svg`, `icon-*.png` | PWA: instalar en pantalla de inicio, offline |
| `bookmarklet.js` | Marcador para copiar el roster desde la vista Print |
| `test-roster-dic2026.txt` | Roster real de diciembre 2026 (formato Print) |
| `test-rostercal.mjs`, `test-rostercal-edge.mjs`, `test-rostercal-ciclo2.mjs`, `test-rostercal-ciclo3.mjs`, `test-rostercal-ciclo4.mjs`, `test-rostercal-ciclo4-ui.mjs`, `test-rostercal-ciclo5.mjs`, `test-rostercal-ciclo5-ui.mjs`, `test-rostercal-ciclo6.mjs`, `test-rostercal-ciclo6-ui.mjs`, `test-rostercal-ciclo7.mjs`, `test-rostercal-ciclo7-ui.mjs`, `test-rostercal-ciclo8.mjs`, `test-rostercal-ciclo8-ui.mjs`, `test-rostercal-ciclo9.mjs`, `test-rostercal-ciclo9-ui.mjs`, `test-rostercal-ciclo10.mjs`, `test-rostercal-ciclo10-ui.mjs`, `test-rostercal-ciclo11.mjs`, `test-rostercal-ciclo11-ui.mjs`, `test-rostercal-ciclo12.mjs`, `test-rostercal-ciclo12-ui.mjs`, `test-rostercal-ciclo13.mjs`, `test-rostercal-ciclo13-ui.mjs`, `test-rostercal-ciclo14.mjs`, `test-rostercal-ciclo14-ui.mjs`, `test-rostercal-ciclo15.mjs`, `test-rostercal-ciclo15-ui.mjs`, `test-rostercal-ciclo16.mjs`, `test-rostercal-ciclo16-ui.mjs`, `test-rostercal-ciclo17.mjs`, `test-rostercal-ciclo17-ui.mjs`, `test-rostercal-ciclo18.mjs`, `test-rostercal-ciclo18-ui.mjs`, `test-rostercal-ciclo19.mjs`, `test-rostercal-ciclo19-ui.mjs`, `test-rostercal-ciclo20.mjs`, `test-rostercal-ciclo20-ui.mjs`, `test-rostercal-ciclo21.mjs`, `test-rostercal-ciclo21-ui.mjs`, `test-rostercal-ciclo22.mjs`, `test-rostercal-ciclo22-ui.mjs`, `test-rostercal-ciclo23.mjs`, `test-rostercal-ciclo23-ui.mjs`, `test-rostercal-ciclo24.mjs`, `test-rostercal-ciclo24-ui.mjs`, `test-rostercal-ciclo25.mjs`, `test-rostercal-ciclo25-ui.mjs`, `test-rostercal-ciclo26.mjs`, `test-rostercal-ciclo26-ui.mjs` | Pruebas automáticas (Node) |
| `roster-ejemplo-dic2026.ics` | .ics generado con diciembre 2026, para probar la importación |
| `.gitignore` | Excluye `test-output.ics` (se genera al probar) |

## Probarlo

```bash
node test-rostercal.mjs       # diciembre 2026: vuelos, husos, cruce de año (40)
node test-rostercal-edge.mjs  # horario de verano, standby, NPA, tabs, duplicados (17)
node test-rostercal-ciclo2.mjs  # tabs, LLV, vueltas sin llegada, sw.js (32)
node test-rostercal-ciclo3.mjs  # año que se comía el vuelo, turnaround, fin de servicio, códigos nuevos (46)
node test-rostercal-ciclo4.mjs  # fechas con puntos/mes primero, vuelo fantasma, ruta con guion, aeropuertos nuevos (58)
node test-rostercal-ciclo4-ui.mjs  # interfaz: casillas incluir/excluir, copiar .ics, cuadro vacío (22)
node test-rostercal-ciclo5.mjs  # report detrás del vuelo, meses en español, EK0185, 14 aeropuertos (37)
node test-rostercal-ciclo5-ui.mjs  # interfaz: Limpiar descarta el .ics, versión v3.4 (30)
node test-rostercal-ciclo6.mjs  # fin de servicio con hora extra, Sept, report 3h30m, escala 5 días, mes por defecto, 4 aeropuertos (25)
node test-rostercal-ciclo6-ui.mjs  # interfaz: resumen con standby, avisos visibles, mes por defecto, versión v3.5 (35)
node test-rostercal-ciclo7.mjs  # avión en la línea del vuelo, CSV/pipes, RDO/GDO, TRG/CRM/DH, report detrás, ventana de códigos (37)
node test-rostercal-ciclo7-ui.mjs  # interfaz: Seleccionar todos / Ninguno, versión v3.7 (34)
node test-rostercal-ciclo8.mjs  # report/fin de servicio/eGate sin dos puntos, escala en una línea, duración+destino+fin de servicio (30)
node test-rostercal-ciclo8-ui.mjs  # interfaz: cancelar Compartir no descarga, versión v3.7 (28)
node test-rostercal-ciclo9.mjs  # guiones largos de PDF, ruta con guion/flecha, avión entre paréntesis, A350-1000, fechas sin separadores, standby partido, códigos desconocidos, fechas imposibles, rangos con código (34)
node test-rostercal-ciclo9-ui.mjs  # interfaz: pegar con guiones largos, rango LV, fecha imposible, archivos del service worker, IDs, manifest, versión v3.11 (31)
node test-rostercal-ciclo10.mjs  # ordinales, fechas con punto, rangos con guion y cortos, avión 77W, EK-185/EK185A, RPT 0645, ruta con espacios, red de seguridad (36)
node test-rostercal-ciclo10-ui.mjs  # interfaz: pegar 13th Dec, rango con guion y corto, destino Barcelona (aviso), RPT 0645, pista de formatos, versión v3.11 (37)
node test-rostercal-ciclo11.mjs  # sufijo hrs, fecha al final, EK1/EK85, ADL ene/jul, dos patas, rango que cruza el año, controles SAB/AM/PM (28)
node test-rostercal-ciclo11-ui.mjs  # interfaz: pegar hrs, pegar fecha al final, pegar cabecera de mes, pista de formatos, versión v3.11 (35)
node test-rostercal-ciclo12.mjs  # correo Departure/Arrival, Trip multilínea, ciudad entre paréntesis, correo natural (aviso), códigos nuevos, MED es Medina, Report time / E-Gate closes, dos horas sueltas tras un código (44)
node test-rostercal-ciclo12-ui.mjs  # interfaz: pegar correo/Trip/natural/ruta+Dep/Arr, CBT con horas sueltas, cabecera Print, pista de formatos, versión v3.11 (43)
node test-rostercal-ciclo13.mjs  # horas AM/PM (con/sin espacio, a. m. con puntos, 12 AM/PM, 8 PM, report y duty con PM, etiquetado con PM, "15:30 PM", "185 PM", AJA con (AM), diciembre 2026, .ics v3.12 (29)
node test-rostercal-ciclo13-ui.mjs  # interfaz: pegar AM/PM, a. m. con puntos, 15:30 PM, correo natural con PM, pista AM/PM, aria-live en resumen y avisos, versión v3.13 (36)
node test-rostercal-ciclo14.mjs  # horas con h (08h15), código SL, fin de servicio en orden inverso, Departs/Dep./Arrives/Arr., diciembre 2026, .ics v3.13 (45)
node test-rostercal-ciclo14-ui.mjs  # interfaz: pegar Departs/08h15/SL/SL 21, casillas de 24 px, pista de formatos, versión v3.13 (37)
node test-rostercal-ciclo15.mjs  # AJA 1 con espacio, hotel solo, fecha partida en dos líneas, report antes de la fecha, cambio de hora (DST), 27 aeropuertos nuevos, prefijos AL/LV/XX/SBY, diciembre 2026, .ics v3.14 (100)
node test-rostercal-ciclo15-ui.mjs  # interfaz: pegar AJA 1/hotel/fecha partida/report antes/ALWAYS/ALOJAMIENTO, pista de formatos, versión v3.14 (39)
node test-rostercal-ciclo16.mjs  # cancelados, retrasos, horas con sufijo de zona, fechas 13/12 y 13.12, cruce a enero sin año, ruta primero, guiones, rangos que no son fin de servicio, ANL/SIC/VAC/TOIL, CKG/SSH con DST, diciembre 2026, .ics v3.15 (61)
node test-rostercal-ciclo16-ui.mjs  # interfaz: pegar cancelado (solo y con un vuelo válido), CANCELLED antes, GST/CET, 13/12, ruta primero, guiones, DELAYED, pista de formatos, versión v3.15 (47)
node test-rostercal-ciclo17.mjs  # sufijos de zona pegados (GMT+4, 08:15Z, LT), bus/hotel/puerta que no son fin de servicio ni report, SDO, layover de 8 días (tope 7 días), diciembre 2026, .ics v3.16 (53)
node test-rostercal-ciclo17-ui.mjs  # interfaz: pegar GMT+4/08:15Z/LT, bus/hotel, duración + fin + bus, eGate antes y detrás, SDO, cancelado (regresión), pista de formatos, versión v3.16 (43)
node test-rostercal-ciclo18.mjs  # fechas con coma (13 Dec, 2026) e ISO con puntos (2026.12.13), report de la segunda fila del mismo día, Time Away/Block Hours/Duration/Bus/Hotel/Pickup/Transfer/Shuttle/Accommodation que no son report ni fin de servicio, check-in como report, dos horas peladas tras el vuelo (report + fin), diciembre 2026, .ics v3.17 (67)
node test-rostercal-ciclo18-ui.mjs  # interfaz: pegar 13 Dec, 2026 / 2026.12.13, dos filas mismo día, Time Away/Bus/hotel largo/Check-in, dos horas peladas, +1 contradictorio, pista de formatos, versión v3.17 (46)
node test-rostercal-ciclo19.mjs  # fecha 2026-Dec-13, Departs at / Arrives at, "to BCN", horas antes que aeropuertos, ISO con T y hora, controles de seguridad, RST/LOA/GND sin interpretar, diciembre 2026, .ics v3.19
node test-rostercal-ciclo19-ui.mjs  # interfaz: pegar 2026-Dec-13 / Departs at / to BCN / horas antes / ISO con T, control sin guion, diciembre 2026, pista de formatos, versión v3.19
node test-rostercal-ciclo20.mjs  # STD/STA/ETD/ETA, "Check-in closes"/"Boarding" no son report, Reserve, ida y vuelta en una línea (EK185/186), número al final, "operated by", fecha con mes + hora, rangos 13-14 Dec y encabezado 01-31 Dec, decisiones (ruta por ciudad no se inventa), diciembre 2026, .ics v3.19
node test-rostercal-ciclo20-ui.mjs  # interfaz: pegar STD/STA / Check-in closes / Reserve / EK185/186 / número al final / 13-14 Dec LV / 01-31 Dec 2026, diciembre 2026, pista de formatos, versión v3.19
node test-rostercal-ciclo21.mjs  # rango de horas primero, weekday + día pelado, día pelado al inicio de línea, cabecera de mes (completa/abreviada/español, cambio de año), SBY/Reserve sin horas (y SL21/AJA1 sin interpretar), STD+ETD duplicados (iguales, ETD posterior con DELAYED, ETD anterior, ETA), 5 aeropuertos nuevos (DKR, RAK, ULH, MBA, OKA), diciembre 2026, .ics v3.22 (48)
node test-rostercal-ciclo21-ui.mjs  # interfaz: pegar rango primero / Sat 13 XX / Sat 13 EK185 / December 2026 + filas / SBY / Reserve / STD+ETD / ETD 08:45 / EK797 a DKR / SL21 (0 eventos), diciembre 2026, pista de formatos, versión v3.27 (55)
node test-rostercal-ciclo22.mjs  # DUTY con/sin horas, rango DUTY, guarda "Duty End", falso positivo DUB por la tilde de "Dubái", FIH/NBJ, controles PEN/BJL y +1/+2, diciembre 2026, .ics v3.22 (35)
node test-rostercal-ciclo22-ui.mjs  # interfaz: pegar DUTY / DUTY solo / cabecera + XX / Dubái-Barcelona (sin DUB) / FIH / NBJ, diciembre 2026, pista de formatos, versión v3.22 (46)
node test-rostercal-ciclo23.mjs  # ciudad entre paréntesis tras el código IATA, STD/DEP con fecha y ruta, RECURRENT, año que se comía como número de vuelo (EK2026), XXX como aeropuerto desconocido (no día libre), STD sola como "parece un vuelo", controles RST/GND y bare sin número, diciembre 2026, .ics v3.22 (39)
node test-rostercal-ciclo23-ui.mjs  # interfaz: pegar DXB (Dubai) / STD con fecha / RECURRENT / EK185 antes de la fecha (.ics EK185, no EK2026) / STD sola / STD con XXX, diciembre 2026, pista de formatos, versión v3.22 (47)
node test-rostercal-ciclo24.mjs  # payload exacto del bookmarklet Magic (24 eventos, 6 vuelos, EK185/EK186), cromo del modal, cabecera de staff, Trip No., doble pegado, rango sin día 31 fantasma, diciembre 2026, .ics v3.27 (21)
node test-rostercal-ciclo24-ui.mjs  # interfaz: handshake Magic con padre simulado (BOOTED → ROSTER_DATA → MAGIC_READY, estadísticas, Escape/clic fuera → CLOSE, Revisar ↔ Volver, export Magic, standalone, apertura directa sin ?magic), versión v3.27 (58)
node test-rostercal-ciclo25.mjs  # caracteres invisibles, ruta con guion + Dep/Arr, frase from/to, destino al final, hora de autobús detrás de su etiqueta, controles +1 y EK185A, diciembre 2026, .ics v3.27 (83)
node test-rostercal-ciclo25-ui.mjs  # interfaz: Magic como vista principal siempre, pegado manual, feedback de exportar, fallback de 2 s sin datos, revisar/volver directa, diseño v2 en HTML/CSS, versión v3.27 (75)
node test-rostercal-ciclo26.mjs  # rango Duty HH:MM-HH:MM, etiquetas Pick-up/Transport/Holiday Inn/ETD/ETA/STD/STA, llegada repetida como fin de servicio, Scheduled/Estimated, OPO, controles +1 y Training/SBY, diciembre 2026, .ics v3.27 (53)
node test-rostercal-ciclo26-ui.mjs  # interfaz: ?roster= del Atajo de iOS actualiza la Magic, convertir desde Revisar eventos actualiza la Magic, toast por encima de la tarjeta, versión v3.27 (45)
node test-rostercal-ciclo27.mjs  # "local" tras la hora, from/to con horas peladas, fecha al final con departs/arrives, fecha numérica + ruta con guion, una sola hora tras la ruta, "Dep 08:15" delante del número, SBY con horas, limitaciones documentadas, diciembre 2026, .ics v3.27 (41)
node test-rostercal-ciclo27-ui.mjs  # interfaz: Limpiar pone la Magic a cero, convertir 1 vuelo tras limpiar, convertir vacío, segundo ROSTER_DATA, ilegible, solo XX/LV, solo inbound EK186, cancelado, ?roster=+?magic, versión v3.27 (36)
node test-rostercal-ciclo28.mjs  # código antes del rango, año de 4 cifras en rangos, rango mes-primero, Dep/Arr delante del número, Trip multilínea, controles (cabecera de viaje, encabezado del mes, ruta tras etiquetas, vuelta sin fecha), diciembre 2026, .ics v3.27 (52)
node test-rostercal-ciclo28-ui.mjs  # interfaz: cuadro manual se limpia tras generar, marcador con el texto nuevo, ROSTER_DATA con rango y con Dep/Arr delante, diciembre 2026, pista de formatos, versión v3.27 (26)
# Total: 2351 comprobaciones, 0 fallos
```

En el iPhone: abre `index.html` (o la página publicada), pulsa **“Probar con diciembre 2026”** y luego **“Importar al calendario”**. Comprueba el EK215 del 30 de noviembre y el EK186 del 14–15 de diciembre.

## Publicar

Sube esta carpeta a GitHub Pages (o a cualquier hosting estático). No necesita servidor ni base de datos. Ver `INFORME.md` para la auditoría completa, los cambios y lo que queda por probar en un iPhone real.
