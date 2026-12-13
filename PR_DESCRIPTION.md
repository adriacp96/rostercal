# RosterCal v3.27: reescritura privada, segura y probada

> ⚠️ **Cambio que rompe la compatibilidad en privacidad (a propósito):** se elimina Supabase y el panel de admin. Quien dependiera de ese panel dejará de recibir datos — que es justo lo que se quiere, porque ese panel exponía los rosters de todas las usuarias.

## Lo más grave que tenía la v2 (y por qué hay que fusionar esto)

- **La app subía cada roster a un servidor externo de Supabase** (número de staff, códigos, orígenes/destinos, horas UTC y el texto crudo), en cada parseo, sin pedir permiso — pese al distintivo “🔒 100% Client-Side Private” de la propia interfaz y al README (“Your schedule and personal data are never uploaded”).
- **`dashboard.html` mostraba los rosters de todas las personas que usaban la app** (búsqueda por Staff No., por mes, borrado masivo “Reset All”).
- **La contraseña del “Admin Portal” estaba escrita en el propio `index.html`**, visible para cualquiera que abriera el código fuente.

**La v3.27 elimina todo eso: cero llamadas de red, sin CDN, sin cuentas, sin subir el roster. Todo ocurre en el teléfono.** Tras fusionar, hay que **revocar la clave de Supabase** del proyecto antiguo, porque la v2 publicada sigue subiendo rosters hasta que se actualice el despliegue.

## Novedades de la v3.27 (ciclo 28)

- **El código antes del rango ya se lee:** `"LV 06-Dec-26 – 11-Dec-26"` (y `XX`, `TOIL`, `SBY` con horas, `lv` en minúsculas, con `to`, sin espacios, el mes entero, cruzando el año, `LV 28-02 Jan 27`) se perdía entero: 0 eventos, "No se encontró ninguna fecha". El código solo se buscaba en la cola del rango; delante, los marcadores se quitaban como si fueran el encabezado del mes. Ahora el código se mueve a la cola del rango (validado contra la tabla: `LV`, `XX`, `SBY`, `AJA1`, `TOIL` sí; `EK185`, `6185`, `TRIP` no). `AJA1` en rango sigue sin inventar horas (2 días sin interpretar).
- **El rango mes-primero ya se lee:** `"December 6 - 11, 2026 LV"` y `"LV December 6 - 11, 2026"` solo importaban el último día (o nada, con el código delante). El rango se pasa a día-primero antes de expandir, solo para rangos de duty con código; un rango pelado sin código sigue sin crear días, y una cabecera de viaje mes-primero (`"Dec 13 - 14, 2026 EK185 DXB-BCN 08:15-12:50"`) no se toca.
- **El año de 4 cifras ya no parte el rango:** `"6-Dec-2026 - 11-Dec-2026 LV"` daba 1 evento (el 11). Los regex de rangos usaban `\d{2}|\d{4}` y el año se partía en "20" + "26", así que el día final caía en 2020 y el rango no se expandía — el mismo desliz que el ciclo 20 ya había cazado en otro regex. Ahora el año va como `\d{4}|\d{2}` en los regex de rangos.
- **Las etiquetas Dep/Arr delante del número ya se leen bien:** `"Dep 08:15 Arr 12:50 EK185 DXB BCN 13-Dec-26"` (también con fecha primero, ruta con guion, palabras completas, con report, en dos líneas) salía como un vuelo falso **DXB→DXB** con la llegada en hora de Dubái: el primer aeropuerto tras "Arr" es el origen, no el destino. Ahora la llegada es el primer aeropuerto tras la etiqueta que no es el origen (el paréntesis sigue mandando si existe), y la vuelta a DXB (`BCN→DXB`) también sale bien.
- **El marcador "Roster → Calendario" ya no manda a un botón que no existe:** decía "Abre RosterCal y pulsa Pegar roster y generar", pero esa pantalla ya no es la cara de la app. Ahora dice "Abre RosterCal y pégalo en la tarjeta, en «¿No llegó el roster? Pégalo a mano»" (en `ui.js` y en `bookmarklet.js`, mismo código). El flujo de 1 toque sigue siendo el marcador Magic de rostercal.click; este es el plan B.
- **El cuadro de pegado manual de Magic ya se limpia tras generar:** quedaba el texto viejo en el cuadro y se podía volver a importar el mismo roster por despiste. Ahora se vacía y se cierra al generar.
- **Pruebas:** 2351 comprobaciones en 54 suites, 0 fallos (78 nuevas en este ciclo: 52 del parser + 26 de la interfaz).

## Novedades de la v3.26 (ciclo 27)

- **Las horas con `local` ya se leen:** `"13-Dec-26 EK185 DXB 08:15 local BCN 12:50 local"` perdía el vuelo entero. Ahora se quita el `local` (también `(local)`, `local time` y `LOCAL`) cuando va tras una hora; `"08:15 locality"` no se toca y la cabecera `"All times are in local"` tampoco.
- **La frase from/to con las dos horas peladas ya se lee:** `"Flight EK185 from DXB to BCN 13-Dec-26 08:15 12:50"` (fecha numérica, ISO o con mes en letras; fecha antes o después de las horas, con `on` opcional; también sin `from`) perdía el vuelo. Y la fecha al final de la línea de departs/arrives (`"DXB to BCN, EK185, departs 08:15, arrives 12:50, 13-Dec-26"`) salía "No se encontró ninguna fecha": la forma pareada borraba la fecha de llegada cuando era la única del vuelo; ahora solo la borra si está en otra línea que la salida. El par pareado de dos líneas sigue sin crear día fantasma.
- **La fecha numérica con ruta con guion ya se lee bien:** `"13/12/26 08:15 EK185 DXB-BCN 12:50"` (igual con `13-12-26` y `2026-12-13`) se leía al revés, la 12:50 como salida. Y si solo trae una hora (`"13-Dec-26 EK185 DXB-BCN 12:50"`), el aviso ya no afirma que falta la llegada: dice "solo trae una hora (12:50 BCN)" — en el EK185 real esa 12:50 ES la llegada. El vuelo no se importa sin las dos horas.
- **`"Dep 08:15"` delante del número ya se lee:** `"Dep 08:15. EK185 DXB BCN 12:50 13-Dec-26"` perdía el vuelo entero. Con punto o sin él, y con `Departure`. Si tras el origen viene otra hora, la de `Dep` es el report, no la salida.
- **La vista Magic ya no se queda con el roster anterior tras Limpiar:** la tarjeta seguía mostrando 24 eventos con Importar activado, pero al pulsarlo no pasaba nada — un botón muerto. Ahora tras Limpiar (o convertir con el cuadro vacío) las estadísticas vuelven a 0, el título a "Esperando tu roster…", el destino a INTL/Global Network y el botón de importar se desactiva. Y el subtítulo pluraliza bien ("1 evento de calendario verificado", antes "1 eventos…").
- **Pruebas:** 2273 comprobaciones en 52 suites, 0 fallos (77 nuevas en este ciclo: 41 del parser + 36 de la interfaz).

## Novedades de la v3.25 (ciclo 26)

- **El rango `Duty HH:MM-HH:MM` ya se lee como report y fin de servicio:** `"Duty 06:45-13:20"` antes del vuelo, tras el vuelo o en la misma línea se perdía en silencio y el evento quedaba de salida a llegada. Ahora el evento empieza al report (02:45Z) y termina al fin de servicio (12:20Z). Solo vale con la palabra `Duty` delante y si cada hora cae en su ventana (report 30 min–4 h antes de la salida; fin de servicio hasta 3 h tras la llegada): un rango que no encaja, uno de `Training`/`SBY` o uno pelado sin `Duty` siguen sin asignarse, y no se cuela al vuelo siguiente del mismo día.
- **Las horas de transporte y hotel ya no se leen como fin de servicio:** `"Pick-up 15:00"`, `"Transport 15:00"` / `"15:00 Transport"` y `"Holiday Inn Dubai 15:00"` terminaban el evento hasta 2 h 10 min tarde. Ahora se ignoran como fin de servicio; y `"15:00 Holiday Inn"` / `"15:00 Hotel Melia"` (hotel en la misma línea tras la hora) es el check-in, no el servicio. El hotel en la línea siguiente tras un fin de servicio real (`13:20` + `Hotel Melia Sky`) se mantiene, igual que el pin del ciclo 11 (`13:20 Layover 25:05 Hotel Melia Sky`).
- **`ETD/ETA/STD/STA` ya no se leen como report ni fin de servicio:** `"ETD 13:20"` tras la llegada alargaba el evento, y `"STD 08:15"` antes del vuelo se tomaba como report (el evento empezaba 1 h antes). La hora de llegada repetida (`"STA 12:50"`, `"Arr 12:50"`, `"12:50"`) tampoco: en `"12:50 13:20"` el fin de servicio real 13:20 ya gana a la llegada repetida.
- **`Scheduled/Estimated` ya se leen como STD/ETD:** `"Scheduled 08:15 Estimated 08:45"` se ignoraba sin aviso de retraso. Ahora marca DELAYED como con ETD, y la estimada de llegada no alarga el evento.
- **Oporto (OPO) ya está en la tabla** (Emirates vuela DXB–OPO desde julio de 2019, zona `Europe/Lisbon`; la tabla queda en **238 destinos**). KBL (Kabul) se comprobó y no se añade (Emirates no vuela).
- **`?roster=` del Atajo de iOS ya actualiza la vista Magic:** abrir la app con `?roster=<texto>` parseaba el mes (24 filas, .ics con EK185) pero la tarjeta mostraba 0 eventos y el botón de importar seguía desactivado, así que la usuaria no podía importar nada. Ahora `convert()` actualiza las estadísticas y el botón siempre, venga de donde venga el texto (ROSTER_DATA, pegado manual, `?roster=`, o "Generar calendario" en Revisar eventos). Y el toast de confirmación ya no queda tapado por la tarjeta (z-index 200, por encima de la Magic).
- **Pruebas:** 2196 comprobaciones en 50 suites, 0 fallos (98 nuevas en este ciclo: 53 del parser + 45 de la interfaz). Nota: las 48 suites anteriores miden 2098, no 2058 como se documentó en la v3.24 — el mismo desliz de recuento ya señalado en el ciclo 25; el total nuevo es el medido de nuevo, suite por suite.

## Novedades de la v3.24 (ciclo 25)

- **La vista Magic es ahora LA vista principal, siempre.** La usuaria avisó de que la vista estándar de pegar el roster era su web de pruebas y se había quedado como cara de la app por accidente: lo que se ve al abrir la app — con `?magic=true` desde el bookmarklet y también al abrirla directamente — es la vista Magic, la que se abre al pulsar el marcador. La vista estándar ya no es la pantalla principal: solo se llega a ella con "Revisar eventos". El pegado manual queda discreto dentro de la tarjeta Magic ("¿No llegó el roster? Pégalo a mano"), nunca como pantalla principal.
- **Restaurado el diseño antiguo de la vista Magic de la v2, el que le gustaba:** tarjeta de cristal oscura con fondo blur, instrumento de aviación animado (arco de vuelo, estela, avión, anillos de radar, beacon), barra de waypoints DXB → destino, título "Roster Ready" y bento de 6 estadísticas (Vuelos, Horas, Layovers, Turns, Libres, Eventos) con los botones "Importar al calendario" y "Revisar eventos →" y la etiqueta "🔒 100% en tu teléfono". Adaptado al motor v3 (parser, vista previa con deselección, .ics) sin perder su aspecto: las estadísticas ahora separan layovers y turnarounds, y el botón de exportar da el feedback de la v2 (verde + "¡Exportado al calendario!" 2,4 s).
- **El protocolo Magic no cambia** (`ROSTERCAL_BOOTED` / `ROSTER_DATA` / `ROSTERCAL_MAGIC_READY` / `ROSTERCAL_CLOSE`, `?magic=true`). Al abrir directamente sin datos, la vista Magic explica el flujo real (ir a rostercal.click, instalar el marcador, abrir el roster y pulsarlo), no el pegado como si fuera el producto. Y dos fallos que dejaban a la usuaria atascada están arreglados: si el texto no llega, la tarjeta se muestra igual a los 2 s (antes quedaba invisible en opacidad 0) y el plan B de pegar a mano funciona dentro del iframe.
- **Más formatos de pegado cazados con sondas** (49 + 12 casos): caracteres invisibles (zero-width, BOM, word joiner) que perdían el vuelo entero; ruta con guion + Dep/Arr (`EK185 DXB-BCN Dep 08:15 Arr 12:50`); frase en prosa (`Flight EK185 from DXB to BCN departs 08:15 arrives 12:50 on 13 Dec 2026`); destino tras la hora de llegada; y la hora del autobús detrás de su etiqueta (`15:00 Bus to hotel` alargaba el servicio 2 h 10 min) — espejo del caso "Bus 15:00" del ciclo 17, que ya se filtraba.
- **Pruebas:** 2058 comprobaciones en 47 suites, 0 fallos (158 nuevas en este ciclo: 83 del parser + 75 de la interfaz; la suite del ciclo 24 creció de 52 a 58 con la apertura directa sin `?magic`). Nota: el recuento de las suites anteriores mide 1900, no 1934 como se documentó en la v3.23 — los conteos por suite se habían quedado desactualizados en varios ciclos; el total nuevo es el medido de nuevo, suite por suite.

## Novedades de la v3.23 (ciclo 24)

- **Restaurado el modo Magic (el flujo de 1 toque de verdad):** la reescritura v3 había perdido entero el protocolo que usa el bookmarklet "🪄 Magic Roster" de rostercal.click (magicroster): con la v3.22 el iframe quedaba vacío y el texto del roster se perdía. Ahora la app, con `?magic=true`, avisa `ROSTERCAL_BOOTED` al cargar, recibe el texto con `ROSTER_DATA`, lo parsea con el parser actual, muestra la vista compacta con estadísticas (vuelos, horas de servicio, layovers, días libres, eventos, destinos, mes) y avisa `ROSTERCAL_MAGIC_READY`; Escape o clic fuera de la tarjeta manda `ROSTERCAL_CLOSE`. "Revisar eventos" abre la vista estándar completa y "← Volver a Magic" vuelve a la compacta; "Importar al calendario" comparte el .ics como siempre. Sin iframe también funciona (vista lista sin avisar a nadie) y sin `?magic` no cambia nada.
- **El parser ya leía el texto del bookmarklet:** el payload es el innerText del modal Print (cabecera "My Roster", rango de fechas, fila de columnas) y su cromo (Print/Email/Close, "Trip No. 6185", cabecera de staff) se ignora en silencio; un doble pegado no duplica eventos (24, no 48). Queda fijado con pruebas para que no se rompa más.
- **Pruebas:** 1934 comprobaciones en 46 suites, 0 fallos (73 nuevas en este ciclo: 21 del parser + 52 de la interfaz, incluido el handshake completo con un padre simulado: BOOTED → ROSTER_DATA con diciembre 2026 → MAGIC_READY, estadísticas 6 vuelos / 75h / 2 layovers / 14 libres / 24 eventos, Escape y clic fuera → CLOSE, Revisar ↔ Volver, export Magic por Web Share).

## Novedades de la v3.22 (ciclo 23)

- **La ruta con la ciudad entre paréntesis ya se lee:** `"13-Dec-26 EK185 DXB (Dubai) 08:15 BCN (Barcelona) 12:50"` perdía el vuelo entero (el paréntesis tras el código IATA rompía el regex; la forma inversa, `"Dubai (DXB)"`, ya funcionaba). Ahora se importa (04:15Z→11:50Z); `"DXB (Terminal 3)"` también se lee, y un código desconocido con paréntesis no se toca.
- **La STD con fecha ya se lee:** `"STD 13 Dec 2026, 08:15 DXB BCN 12:50 EK185"` (la hora de salida tras la fecha, antes que los aeropuertos, con el número al final) perdía el vuelo entero. Ahora se importa; también `"DEP"`/`"DEPARTURE"` con fecha y la STD con su report y STA/ETA.
- **RECURRENT ya es formación:** `"16-Dec-26 RECURRENT 08:00-16:00"` quedaba como código no reconocido aunque REC y TRAINING ya estaban en la tabla. Ahora es un evento de formación (04:00Z→12:00Z); sin horas queda como no interpretado, nunca con horas inventadas.
- **El año ya no se come el número de vuelo:** `"EK185 13 Dec 2026 DXB 08:15 BCN 12:50"` se importaba como **EK2026** (el regex, con prefijo EK opcional, casaba el 2026 pelado antes de DXB). Ahora se importa como EK185, y sin llegada queda como tramo incompleto EK185 con su aviso; `"EK0185"` sigue normalizando a EK185 y un año pelado en otros órdenes (`"13 Dec 2026 EK185..."`, `"185 13 Dec 2026..."`) tampoco se lee como vuelo.
- **Tres bugs graves cazados al verificar los arreglos:** `"XXX"` se leía como día libre (el patrón XX casaba el marcador de aeropuerto desconocido; `"STD ... XXX YYY ... EK185"` creaba un falso "Día libre (XXX)" — ahora el patrón XX solo casa XX + dígito); una STD sola caía como "sin asignación" en silencio (ahora avisa "parece un vuelo" y nunca crea evento); y los controles confirman que RST/GND siguen sin interpretarse por diseño, que una ruta tras Departure/Arrival no se lee y que un vuelo sin número no se inventa.
- **Pruebas:** 1861 comprobaciones en 44 suites, 0 fallos (86 nuevas en este ciclo: 39 del parser + 47 de la interfaz).

## Novedades de la v3.21 (ciclo 22)

- **El duty de tierra (DUTY) ya se lee:** `"13-Dec-26 DUTY"` solo o `"DUTY 08:00"` (una sola hora) se tragaban en silencio como "sin asignación" — la palabra estaba en la lista de palabras que no son códigos por la cabecera Print "Duty End" — y `"DUTY 08:00-16:00"` quedaba como código no reconocido. Un día de duty podía parecer un día disponible. Ahora `"DUTY 08:00-16:00"` es un evento con horas en Dubái (04:00Z→12:00Z) y `"Office Duty 08:00-16:00"` y los rangos (`"06-Dec-26 to 11-Dec-26 DUTY 08:00-16:00"`, 6 eventos) también se leen; sin horas suficientes, el día queda como no interpretado con su aviso, nunca como disponible. Y la cabecera Print ya no se lee como duty: `"Duty End"` con el día siguiente en XX sigue siendo día libre.
- **El aviso de ruta por ciudad ya no inventa un aeropuerto con la tilde:** `"13 Dec 2026 EK185 Dubái 08:15 Barcelona 12:50"` avisaba "parece un vuelo (aeropuerto DUB...)": el límite de palabra ASCII veía un límite entre la B y la Á de "DUBÁI" y casaba DUB (Dublín). Ahora la detección de aeropuertos en el aviso corre sobre texto sin tildes, así que "DUBAI" son 5 letras y no casa; el aviso genérico (sin inventar la ruta) se mantiene, y un aeropuerto real como DXB sí se menciona en el aviso.
- **2 aeropuertos nuevos de Emirates** (FIH Kinshasa, `Africa/Kinshasa`, UTC+1 todo el año — el servicio empieza el 3 feb 2027 — y NBJ Luanda, `Africa/Luanda`, UTC+1, aeropuerto nuevo Dr. António Agostinho Neto; la tabla queda en **237 destinos**). Verificados con tzdata. PEN (Penang, solo KUL en Malasia), BJL (Banjul) y los aeropuertos indios NAG, VTZ, IXB, GAU, DIB, RPR, BBI, AJL, SHL, IMF, LKO, PAT, IXC, JAI y UDR se comprobaron y no se añadieron (no son destinos actuales de Emirates).
- **Controles que ya estaban bien (la sonda se equivocaba, no el parser):** `"DXB 22:00 JFK 03:00 +1"` sí se importa (14 h, 18:00Z→08:00Z); el `+1` a Barcelona (32 h) y el `+2` a Sídney (36 h) se rechazan bien.
- **Pruebas:** 1775 comprobaciones en 42 suites, 0 fallos (81 nuevas en este ciclo: 35 del parser + 46 de la interfaz).

## Novedades de la v3.20 (ciclo 21)

- **El rango de horas primero ya se lee:** `"13 Dec 2026 08:15-12:50 DXB-BCN EK185"` (el resumen con el rango antes de la ruta y el número al final) perdía el vuelo entero y el día quedaba como "parece un vuelo". Ahora se importa (04:15Z→11:50Z) — pero solo si los dos aeropuertos están en la tabla y las dos horas son válidas; si no, el texto queda como está y la red de seguridad lo marca.
- **El weekday + día pelado ya se lee:** `"Sat 13 XX"` / `"Sat 13 EK185 DXB 08:15 BCN 12:50"` (como resume a veces la vista mensual, sin mes) rechazaba el texto entero como "sin fechas". Ahora el mes y el año se heredan del contexto. Y `"Sat 13 Dec"` sigue mandando el mes explícito, sin duplicar el día.
- **La cabecera de mes ya se lee:** `"December 2026"` y luego `"13 EK185..."` / `"14 XX"` (la vista mensual con el mes solo en la cabecera) rechazaba el texto entero como "sin fechas": el mes venía solo del campo de la interfaz y un roster de enero pegado en diciembre se fechaba en diciembre. Ahora la cabecera (completa, abreviada o en español: `December 2026`, `Dec 2026`, `Diciembre 2026`) manda sobre el mes por defecto; las fechas completas del texto siguen mandando siempre, y el cambio de año funciona (31 dic → 1 ene 2027).
- **El SBY / Reserve sin horas ya es un día completo de reserva:** `"13-Dec-26 SBY"`, `"SBY DXB"` y `"Reserve"` quedaban como no interpretados, aunque el día sí es un standby. Ahora se importa como día completo, sin hora de fin inventada, con nota de confirmar las horas en el roster oficial (igual que S17 sin horas desde el ciclo 1). Solo la reserva genérica: SL21 (standby de alta calidad, cuyos dígitos no son una hora de inicio) y las formaciones sin horas (AJA1) siguen sin interpretarse.
- **La STD con su ETD ya se lee:** `"DXB STD 08:15 ETD 08:15 BCN STA 12:50 ETA 12:50"` (programada + estimada juntas, como resume a veces la app) perdía el vuelo entero: el "ETD" se leía como aeropuerto de destino. Ahora la estimada duplicada se quita; si la ETD es posterior a la STD, se convierte en "DELAYED" y salta el aviso de retraso (se importan las horas del roster); si es anterior, se borra; la ETA se borra siempre que haya STA. Solo actúa cuando la STD/STA está en la misma línea: un "ETD" a secas sigue resolviéndose como antes.
- **5 aeropuertos nuevos de Emirates** (DKR Dakar, RAK Marrakech, ULH Al Ula, MBA Mombasa, OKA Naha/Okinawa; la tabla queda en **235 destinos**). RAK en diciembre es UTC+0 (Marruecos vuelve a +0 en invierno), verificado con tzdata e ICU. BKI, AGA y OUD se comprobaron y no se añadieron (destinos Emirates no confirmados).
- **Pruebas:** 1694 comprobaciones en 40 suites, 0 fallos (107 nuevas en este ciclo: 48 del parser + 59 de la interfaz).

## Novedades de la v3.19 (ciclo 20)

- **Las etiquetas STD/STA/ETD/ETA ya se leen:** `"DXB STD 08:15 BCN STA 12:50"` (y ETD/ETA, y la forma par `"STD 13 Dec 2026, 08:15"`) perdían el vuelo entero. Ahora se importan con sus horas.
- **"Check-in closes" y "Boarding" ya no se leen como report:** `"Check-in closes 07:15"` detrás del vuelo empezaba el evento a las 03:15Z (el cierre del check-in se tomaba por la hora de presentarse). Ahora el evento empieza en la salida (04:15Z); el `"Check-in 06:45"` a secas sigue siendo el report.
- **"Reserve" ya es standby** (código nuevo; la tabla queda en 109). `"Reserve 08:00-16:00"` quedaba como no interpretado.
- **La ida y vuelta en una línea ya se lee:** `"EK185/186 DXB-BCN 08:15-12:50 / 15:30-01:00"` (y dos vuelos en una línea, con Duty End en la segunda pata) solo importaba la ida. Ahora se importan las dos patas; la vuelta sin fecha propia cae en el día del bloque, no se inventa el día siguiente.
- **El número de vuelo al final ya se lee:** `"DXB 08:15 BCN 12:50 EK185"` (sin guiones) perdía el vuelo entero. Ahora se importa — pero solo con guion en la ruta o con el número al final: `"06:45 DXB 08:15 BCN EK185"` sin guion sigue sin leerse, porque la primera hora sería el report y se leería mal como salida.
- **"Operated by Emirates" y la fecha con mes en letras + hora pegada ya se leen:** `"EK185 operated by Emirates DXB 08:15 BCN 12:50"` y `"13 Dec 2026 08:15 EK185 DXB BCN 12:50"` perdían el vuelo entero.
- **Los rangos con el mes una sola vez ya se leen:** `"13-14 Dec LV"` solo dejaba libre el 14 y `"Trip 6185 DXB-BCN 13-14 Dec 2026"` fechaba el vuelo el 14. Ahora el rango se expande a sus días y la cabecera de viaje fecha el vuelo el primer día. Y `"01-31 Dec 2026"` solo ya no lista el 31 dic como "sin asignación" (era un día fantasma del encabezado del mes).
- **La ruta por nombre de ciudad sigue sin inventarse a propósito:** el primer intento de este ciclo (un mapa ciudad → IATA) rompía 4 suites y la ambigüedad es real para Emirates (Londres es LHR y STN, Nueva York JFK y EWR, Tokio HND y NRT): un aeropuerto equivocado en el título podría mandar a la tripulación al aeropuerto que no es. El mapa se quitó entero y los pines volvieron a verde.
- **Pruebas:** 1587 comprobaciones en 38 suites, 0 fallos (108 nuevas en este ciclo: 60 del parser + 48 de la interfaz).

## Novedades de la v3.18 (ciclo 19)

- **La fecha año-mes-día con mes en letras ya se lee:** `"2026-Dec-13"`, `"2026/Dec/13"`, `"2026.Dec.13"` y `"2026 December 13"` rechazaban el roster entero como si no trajera fechas. Ahora se leen y el año viene del texto (verificado contra un contexto de otro año).
- **"Departs at / Arrives at" ya se leen:** `"DXB Departs at 08:15 BCN Arrives at 12:50"` (y `"Dep. at"` / `"Arr. at"`, y la forma par `"Departure at 13 Dec 2026, 08:15"`) perdían el vuelo entero. Ahora la etiqueta con "at" se quita y el vuelo se importa.
- **"to" entre la hora de salida y el destino ya se lee:** `"EK185 DXB 08:15 to BCN 12:50"` (y en la segunda pata, y en escalas intermedias) perdía el vuelo entero y el día quedaba como "parece un vuelo". Ahora se importa.
- **Las horas antes que los aeropuertos ya se leen:** `"08:15 DXB - 12:50 BCN EK185"` (columnas reordenadas al copiar de un PDF) perdía el vuelo entero. Ahora se importa — pero solo con el guion entre el origen y la hora de llegada: sin él, `"06:45 DXB 08:15 BCN EK185"` sería el report (06:45) + la salida (08:15) y la primera hora se leería mal como salida; mejor dejarlo como "parece un vuelo" que importar un vuelo con la hora equivocada.
- **La fecha ISO con hora pegada ya se lee:** `"2026-12-13T08:15 EK185 DXB BCN 12:50"` (también con `t` minúscula, con segundos y con espacio) perdía el vuelo entero: la hora de salida venía antes del número de vuelo y el vuelo no traía hora tras el origen. Ahora se reescribe a la forma compacta. Y `"2026-12-13 06:45 EK185 DXB 08:15 BCN 12:50"` sigue empezando en el report (02:45Z): el report no se reescribe como salida.
- **RST, LOA y GND siguen sin interpretarse a propósito** (sin base verificada de qué son en el roster de Emirates); AJA1 sin horas sigue sin inventar horas; un vuelo sin fecha sigue rechazándose con "no dates".
- **Pruebas:** 1479 comprobaciones en 36 suites, 0 fallos (117 nuevas en este ciclo: 72 del parser + 45 de la interfaz).

## Novedades de la v3.17 (ciclo 18)

- **Las fechas con coma y el ISO con puntos ya se leen:** `"13 Dec, 2026"` perdía el año (se heredaba en silencio — pegar en enero un roster de diciembre de 2026 lo fechaba en diciembre de 2027) y `"2026.12.13"` rechazaba el roster entero como si no trajera fechas. Ahora ambas se leen y el año viene del texto.
- **El segundo vuelo del mismo día ya trae su report:** al pegar dos filas del mismo día, el EK186 empezaba en la salida (14:30Z) en vez de en su report (13:25Z). Ahora cada fila usa su propio report (el texto después de su fecha), sin colar el fin de servicio del tramo anterior.
- **Las horas de autobús, hotel y duraciones ya no se leen como report ni como fin de servicio:** `"Time Away 02d 05h30"`, `"Bus 05:15"`, `"Hotel 05:15"`, `"Pickup 05:15"`, `"Transfer 05:15"` o `"Shuttle 05:15"` detrás de un vuelo empezaban el evento 3 h antes, y `"Hotel Melia Sky Barcelona 15:00"` o `"Accommodation ... 15:00"` lo terminaban 2 h 10 min tarde. Ahora las horas con etiqueta de duración, autobús, hotel, recogida, traslado, lanzadera o puerta no cuentan como report ni como fin de servicio (la etiqueta vale para la hora que tiene justo detrás, así que `"Duration 07:35 13:20"` no borra el fin de servicio).
- **El check-in es el report (como en Emirates):** `"Check-in 06:45"` antes del vuelo ya era el report desde el ciclo 14; ahora `"Check-in 05:15"` detrás del vuelo también lo es. Solo el check-in después de la llegada es el del hotel y no alarga el servicio.
- **Dos horas peladas tras el vuelo ya se resuelven:** `"... BCN 12:50 06:45 13:20"` (como reordena las columnas una extracción de PDF) perdía el report en silencio y empezaba en la salida. Ahora la primera es el report y la segunda el fin de servicio; dos horas sin fin válido no inventan report.
- **Pruebas:** 1362 comprobaciones en 34 suites, 0 fallos (113 nuevas en este ciclo).

## Novedades de la v3.16 (ciclo 17)

- **Los sufijos de zona pegados ya se leen:** `"08:15 GMT+4"`, `"12:50 UTC+04:00"`, `"08:15Z"` y `"08:15 LT"` perdían el vuelo entero. Ahora el offset pegado a la abreviatura se quita con ella; con espacio (`"GMT +1"`) no se toca, porque ese `+1` es el cambio de día de la llegada.
- **La hora del autobús y del hotel ya no se lee como fin de servicio:** `"... BCN 12:50 Bus 15:00"` y `"... Hotel check-in 15:00"` terminaban el evento 2 h 10 min tarde. Ahora las horas con etiqueta de autobús, hotel, check-in, recogida, traslado, lanzadera o puerta no cuentan como fin de servicio.
- **"Duración + fin de servicio + autobús" ya se resuelve:** `"... 07:35 13:20 Bus 15:00"` terminaba en la llegada con aviso (limitación del ciclo 6). Ahora la duración se excluye porque se conoce por las horas de salida y llegada, y la hora del autobús se salta por su etiqueta: el fin de servicio 13:20 sí se aplica.
- **El eGate ya no se lee como report:** `"E-Gate 06:15 EK185..."` empezaba el evento a las 02:15Z en vez de a la salida (04:15Z). Ahora las horas con etiqueta de puerta se saltan al buscar el report; el eGate queda en la descripción.
- **Código nuevo SDO** (Scheduled Day Off, día libre programado; la tabla queda en 108). LDO no se añade (sin base para saber qué es) y el tope de layover se mantiene en 7 días (una escala de más de 7 días son dos viajes distintos).
- **Pruebas:** 1249 comprobaciones en 32 suites, 0 fallos (96 nuevas en este ciclo).

## Novedades de la v3.15 (ciclo 16)

- **Un vuelo cancelado ya no se importa como si volara (lo más grave del ciclo):** `"13-Dec-26 EK185 DXB 08:15 BCN 12:50 CANCELLED"` (y con `CANCELLED` antes, `Cancelado` o `CNX`) se importaba como un vuelo normal, sin ningún aviso. Ahora no se importa: sale en su propia caja gris ("Vuelos cancelados (N) — no se importan"), no bloquea el resto del mes y el día no se lista como "sin asignación". Un "Training CANCELLED" al final del día no cancela el vuelo, y si el cancelado es el segundo tramo de un turnaround, el primero vuela igual.
- **El retraso ya se avisa:** `"... DELAYED 09:30"` se importaba con las horas viejas en silencio. Ahora se importa con las horas del roster y sale un aviso ámbar: verifica la hora real de salida antes de ir al aeropuerto.
- **Las horas con sufijo de zona ya se leen:** `"08:15 GST"`, `"12:50 CET"`, `"08:15 +04"` y `"12:50 (GMT+1)"` perdían el vuelo entero. Ahora el sufijo se quita y la hora es la local. `IST` no se quita a propósito (es Estambul) y el `+1` de día siguiente se conserva.
- **La fecha numérica sin año ya se lee:** `"13/12 EK185..."` y `"13.12 EK185..."` rechazaban el roster entero como "sin fechas". Ahora el año se hereda del contexto; una "Duración 03.05" no crea un 3 de mayo fantasma.
- **El cruce a enero sin año ya cae en 2027:** `"01/01 EK188..."` y `"01-Jan EK188..."` caían en 2026. El preajuste del mes ponía enero antes de comprobar el cambio de año; se quita (era redundante).
- **La ruta primero y los guiones como separadores ya se leen:** `"DXB→BCN 08:15-12:50 EK185"` y `"13-Dec-26 — EK185 — DXB 08:15 — BCN 12:50"` se perdían enteros. La ruta sin número EK sigue sin interpretarse (no se inventa).
- **Un rango de horas ya no se lee como fin de servicio:** `"Training 14:00-16:00"` detrás de un vuelo terminaba el evento 1 h 10 min tarde. Ahora las horas de un rango no cuentan como fin de servicio.
- **4 códigos nuevos** (ANL, SIC, VAC, TOIL: día completo libre; la tabla queda en 107) y **2 aeropuertos** (CKG Chongqing, SSH Sharm el-Sheij con su +2 en invierno y +3 en verano; la tabla queda en 230). MAT, PAT, HOL, SAB, OF y RST siguen sin interpretarse a propósito.
- **Pruebas:** 1153 comprobaciones en 30 suites, 0 fallos (108 nuevas en este ciclo).

## Novedades de la v3.14 (ciclo 15)

- **Un falso día de vacaciones, eliminado:** los patrones de `codeMetaFor` aceptaban cualquier palabra que empezara por `AL` o `LV` (`/^(AL|LV)/`). La línea del hotel de la página Trip (`"14-Dec-26 Alojamiento Hotel Melia Sky Barcelona"`) se importaba como vacaciones anuales, y también `"ALWAYS"` o `"LVIV"`. Ahora los prefijos exigen dígitos detrás (`AL1`, `LV2`, `SBY12`) o, en `XX`, una sola letra o dígito (`XX1`): los códigos exactos ya los cubre la tabla. Un número suelto de 3 cifras (`"382"`, el nº de viaje) tampoco se lee ya como formación.
- **El código de formación con espacio ya se lee:** `"16-Dec-26 AJA 1 ART OF SERVICE 06:45-15:30"` (como lo parte a veces una extracción de PDF) se importaba como código no reconocido; ahora `AJA 1`/`AYA 2` se recomponen igual que `SL 21` o `SQA 0030`.
- **La línea del hotel ya no asusta:** un día que solo trae el hotel (`"14-Dec-26 Hotel Melia Sky Barcelona"`) se ignora en silencio: no es un duty, ni un libre, ni "sin asignación". Con horas detrás, sí se revisa como duty.
- **La fecha partida en dos líneas ya se lee:** `"13\nDec-26 EK185..."` rechazaba el texto entero como si no trajera fechas. Ahora el día y el mes se juntan solo si la línea siguiente empieza por un mes y tras él viene un año o el final del texto.
- **El report antes de la fecha ya no se pierde:** `"06:45 13-Dec-26 EK185 DXB 08:15 BCN 12:50"` empezaba el evento en la salida; ahora empieza en el report (02:45Z). La ventana de 30 min–4 h sigue protegiendo: una hora que no sea el report no se cuela.
- **27 aeropuertos de Emirates que faltaban** (AGP, PMI, IBZ, MRS, OTP, SOF, BEG, KEF, GYD, KZN, MRV, OVB, KUF, AER, UFA, SVX, MCX, VOG, ESB, DLM, ADB, LPA, TFS, FUE, SVQ, FAO, VKO): un vuelo a cualquiera de ellos se perdía por aeropuerto desconocido. La tabla queda en **228 destinos**, cada uno verificado con su zona IANA (p. ej. KEF +0, OVB +7, BEG +1).
- **El cambio de hora, documentado con pruebas:** los vuelos del día del cambio duran una hora menos o más según el lado (BCN 29 mar 2026: 6:35 en CEST frente a 7:35 en CET; LHR 29 mar: 7:00 en BST frente a 8:00 en GMT). La hora que no existe o que ocurre dos veces (LHR 01:30 el 29 mar, JFK 02:30 el 8 mar, SYD 02:30 el 5 abr) se resuelve con la primera interpretación de Node, sin error: la hora local es ambigua en el roster y no hay forma de saber cuál es la buena.

## Novedades de la v3.13 (ciclo 14)

- Las horas con `h` como separador ya se leen: `"08h15"`, `"12h50"` y `"06h45"` de report se convierten a 24 h al normalizar el texto. Antes el vuelo se perdía y el día quedaba como "parece un vuelo". `"08:15 HKG"` no se toca (la H es de Hong Kong) y el `"11h17"` de "Time Away 03d 11h17" no se cuela como fin de servicio.
- El código `SL` solo ya es baja por enfermedad (día completo). Antes quedaba como código no reconocido y el día no se importaba. La tabla queda en 103 códigos.
- **"SL 21" sigue siendo SL21 (standby):** al añadir `SL` a la tabla, el código partido dejaba de recomponerse y el standby se leía como baja. Ahora la unión se prueba antes de aceptar el token solo, y solo si el token siguiente son dígitos puros (`"SL 08:00"` no se convierte en un standby SL0800).
- El fin de servicio ya no depende de que venga el último: con duración y fin de servicio en orden inverso (`"... BCN 12:50 13:20 07:35"`), el evento terminaba en la llegada. Ahora vale la primera hora que cae en la ventana llegada..llegada+3 h. El caso del autobús (`"... 07:35 13:20 Bus 15:00"`, 3 horas) sigue terminando en la llegada, sin adivinar.
- Las etiquetas `Departs`/`Arrives`, `Dep.`/`Arr.` y `Salida`/`Llegada` entre el aeropuerto y la hora ya no rompen la ruta: `"DXB Departs 08:15 BCN Arrives 12:50"` se importa entero (04:15Z). La forma etiquetada `"Departure: 13 Dec 2026, 08:15"` no se toca.
- Las casillas "Incluir" de la vista previa pasan de ~13 px a 24 px: antes eran casi imposibles de tocar en el iPhone con un mes entero de filas.

## Novedades de la v3.12 (ciclo 13)

- Las horas en formato de 12 h ya se leen: `\"08:15 PM\"`, `\"8:15pm\"`, `\"08:15 a. m.\"` y `\"8 PM\"` se convierten a 24 h al normalizar el texto. Antes el vuelo se perdía y el día quedaba como \"parece un vuelo\" sin importar nada (el propio motivo ya mencionaba AM/PM como posible causa). `\"12:00 AM\"` es medianoche y `\"12:00 PM\"` es mediodía; `\"15:30 PM\"` se lee como 15:30 (el sufijo contradictorio se quita, no borra el vuelo); `\"DAY 1 (AM)\"` no se toca.
- El resumen y los avisos de la vista previa ahora se anuncian a los lectores de pantalla (`aria-live="polite"`), y la pista de formatos menciona el AM/PM.
- Dos pines antiguos de los ciclos 10 y 11 fijaban que el AM/PM NO se leyera; se actualizaron al nuevo comportamiento (eran pins de la versión anterior, no regresiones), igual que los pines de versión v3.11 → v3.12 en todas las suites.

## Novedades de la v3.11 (ciclo 12)

- El **correo de confirmación y la app de Emirates** ya se leen: el detalle con `Departure/Arrival` (también `Dep/Arr`, `Salida/Llegada`), la ruta con `Dep/Arr` y Report en una línea, y el resumen con la ciudad entre paréntesis (`"Dubai (DXB) 08:15 → Barcelona (BCN) 12:50"`). El detalle Trip multilínea (`"Trip 6185 / DXB-BCN / EK185 / Departure: 13 Dec 2026, 08:15 / Arrival: 13 Dec 2026, 12:50 / Report: 06:45"`) ya se importa entero, con el report (02:45Z→11:50Z) y sin día fantasma al día siguiente.
- **Dos pérdidas silenciosas menos:** el correo en lenguaje natural (`"Your flight EK185 from Dubai to Barcelona departs 13 December 2026 at 08:15..."`) ya no desaparece como "sin asignación": avisa "parece un vuelo" y el botón Importar queda desactivado. La ruta por nombre de ciudad sigue sin interpretarse a propósito (Londres puede ser LHR, LGW o STN), pero ahora la usuaria lo ve en vez de perderlo.
- La ruta con `Dep/Arr` y Report ya no se duplica: el evento empieza en el report (02:45Z), no en la salida.
- **14 códigos nuevos:** ANN, ML, PL, COMP, PH, UL (día completo); CBT, ELRN, LPC, OPC, REC, CHK (formación); FAM, OBS (duty). Y un código con dos horas sueltas (`"CBT 08:00 12:00"`, sin guion) ya se lee como inicio y fin; con 3 horas o sin horas, sigue sin interpretarse sin adivinar.
- MED sigue siendo Medina, no una cita médica: un día con MED solo queda como sin asignación, y con horas se marca como "parece un vuelo". La tabla queda en 102 códigos.
- `"Report time:"`, `"Duty End time:"` y `"E-Gate closes"` ya se leen con la palabra extra tras la etiqueta, y la cabecera de la tabla Print no se adjunta como vuelo.

## Novedades de la v3.10 (ciclo 11)

- Las horas con sufijo `"hrs"`/`"hr"`/`"h"` (`"08:15 hrs BCN"`, `"08:15h"`) ya no borran el vuelo entero: el sufijo se quita al normalizar el texto y el vuelo se lee. `"08:15 HKG"` no se toca (la H es de Hong Kong).
- La fecha al final de la fila (`"185 DXB 08:15 BCN 12:50 13-Dec-26"`, columnas reordenadas al copiar de un PDF) ya no pierde el vuelo en silencio: el texto anterior a la primera fecha se añade a ese día. La cabecera (`"My Roster"`, `"Staff No. ..."`) se ignora para que no salga `"MY"` como código desconocido.
- Adelaida (ADL) verificada con su DST de media hora: enero (+10:30) y julio (+9:30) dan las horas UTC exactas.
- Vuelos de 1 y 2 cifras (`EK1`, `EK85`) ya se leían, y también el avión tras la llegada, el asterisco de "previous day", el layover con hotel en la fila, dos patas separadas por `"/"` o bajo una sola fecha (página Trip) y el rango con guion cruzando el año.
- Cambio deliberado respecto a la v3.9: `"0815h"` ya se lee (es una hora de 24 h sin ambigüedad, no un AM/PM). El AM/PM sigue sin leerse y los códigos ambiguos SAB y HOL siguen sin interpretarse.

## Novedades de la v3.9 (ciclo 10)

- Una fecha con ordinal (`"13th Dec 26"`) ya no crea el vuelo el 26 de diciembre: el vuelo cae el 13, como toca. Las fechas con punto (`"13. Dec 26"`, `"13 Dec. 26"`, `"Dec. 13, 2026"`) también se leen, y los rangos con fechas con punto (`"06. Dec 26 - 11. Dec 26 LV"`).
- Los rangos con guion (`"06-Dec-26 - 11-Dec-26 LV"`) y los rangos cortos (`"06 to 11 Dec 26 LV"`) ya no importan solo el último día: se expanden a un día por día (6 días de vacaciones, no 1). La cabecera con guion (`"01-Dec-26 - 31-Dec-26"`) sigue sin crear días falsos.
- El avión sin prefijo (`"77W"`, `"(77W)"`, `"A359"`), el vuelo con guion (`"EK-185"`) y con sufijo (`"EK185A"`, que se conserva) ya no pierden el vuelo; `"EK0185"` se normaliza a EK185.
- `"RPT 0645"` detrás del vuelo con Duty End ya no pierde el report: el evento empieza al report (02:45Z), no a la salida. Y la ruta con espacios (`"DXB - BCN 08:15 - 12:50"`) ya se lee.
- **Red de seguridad:** lo que parece un vuelo y no se puede leer (destino con el nombre de la ciudad, `"Barcelona"` en vez de `BCN`; horas `"8:15 AM"`) ya no desaparece en silencio como "sin asignación": queda como no interpretado, con el motivo, y la interfaz lo avisa con el botón Importar desactivado. Los nombres de ciudad no se interpretan a propósito (Londres puede ser LHR, LGW o STN), y los códigos ambiguos SAB y HOL quedan sin interpretar sin inventar nada.

## Novedades de la v3.8 (ciclo 9)

- Fechas con guion largo de PDF (`"13–Dec–26"`) ya no rechazan el roster entero: los guiones Unicode se normalizan y la ruta con guion largo o con flecha (`"DXB–BCN 08:15–12:50"`, `"DXB 08:15 → BCN 12:50"`) ya se lee.
- El avión entre paréntesis (`"EK185 (B77W) DXB..."`) ya no borra el vuelo, y `"A350-1000"` ya no se lee como un vuelo fantasma EK1000.
- Fechas sin separadores (`"13DEC26"`, `"13DEC"`) ya se leen; códigos standby partidos (`"SQA 0030"`, `"S 17"`, `"SO 21"`) se recomponen, y los códigos de solo letras desconocidos (MAT, LO, SB) quedan como no interpretados en vez de tragarse como "sin asignación".
- Fechas imposibles (`"31-Apr-26"`, `"29-Feb-27"`) ya no crean un evento en el mes siguiente: quedan como no interpretadas con el motivo.
- Rangos con código (`"06-Dec-26 to 11-Dec-26 LV"`) ya no desaparecen: se expanden a un día por día (también cruzando el año) y una fila real de un día manda sobre el rango.

## Novedades de la v3.7 (ciclo 8)

- El report, el fin de servicio y el eGate sin dos puntos (`"Report 0645"`, `"Duty End 1320"`, `"E-Gate 0615"`, columna Rep `"0645"`) ya no se pierden en silencio: el evento empieza en el report (02:45Z) y termina en el fin de servicio (12:20Z) aunque la extracción del PDF quite los dos puntos.
- Un vuelo con escala intermedia en una línea (`"EK001 DXB 08:00 LHR 12:00 JFK 15:00"`) ya no termina a la hora de JFK: la primera pata termina en su llegada (12:00Z) y la segunda queda como no interpretada si falta su salida; si trae su salida (`"... 13:00 JFK 15:00"`), se crea como vuelo propio (LHR→JFK 13:00Z→20:00Z). Y `"07:35 BCN 13:20"` detrás del vuelo sigue siendo duración + fin de servicio, no una segunda pata.
- Cancelar la hoja Compartir ya no descarga un archivo no pedido: solo un fallo real de compartir cae a la descarga.

## Novedades de la v3.6 (ciclo 7)

- El avión en la línea del vuelo (`"EK185 B77W DXB 08:15 BCN 12:50"`, como pega la página Trip) ya no borra el vuelo entero: se acepta B77W, B777, A380, A350-900 y B777-300ER. Y un número pelado nunca se confunde con un avión: `"26 185"` ya no se lee como vuelo 26.
- El pegado en CSV, con pipes o con punto y coma ya se lee (antes el vuelo se perdía en silencio y el día quedaba como "sin asignación"). Las horas con segundos (`"08:15:00"`) también.
- RDO, GDO, "Día libre" y "Vacaciones" en español ya son días libres de día completo (antes se tragaban como "sin asignación"), y LAYOVER/REST sin horas ya son días de layover/descanso.
- TRG, CRM, REFRESHER, TRAINING y DH ya existen como códigos; DH sin horas sigue como no interpretado, sin inventar nada.
- Un report sin etiqueta detrás del vuelo (`"... BCN 12:50 06:45"`) ya se recoge; la duración sola detrás (`"07:35"`) no se confunde con un report.
- Botones "Seleccionar todos" y "Ninguno" en la vista previa.

## Novedades de la v3.5 (ciclo 6)

- Una hora extra detrás de la fila del vuelo (p. ej. la hora del autobús) ya no se cuela como fin de servicio: con más horas de las esperadas, el evento termina en la llegada y sale un **aviso ámbar** — antes esos avisos se generaban pero no se veían en ningún sitio.
- El formato antiguo `"01 Mon"` (sin mes ni año) ya no se fecha con el mes actual en silencio: la interfaz tiene un campo **Mes del roster** que solo se usa si el texto no trae mes ni año.
- `"13-Sept-27"` ya no se lee como 2026: "Sept" de 4 letras ya se reconoce con su año.
- Un report a 3 h 30 min de la salida ya no se descarta (la ventana es de 4 h, como la del report etiquetado).
- `"S12 08:00-16:00"` ya no se titula "Standby desde las 12:00": con rango explícito, el título es genérico.
- Las escalas de hasta 7 días ya generan su evento de layover (antes el tope era de 72 h y una escala de 5 días desaparecía en silencio).
- 4 aeropuertos nuevos de Emirates (CCJ, DAD, SAI, DAM; 201 en total) y el resumen de la vista previa por fin cuenta los standby y los otros duties.

## Novedades de la v3.4 (ciclo 5)

- El Report y el eGate de la página Trip, que vienen DESPUÉS del vuelo (`"EK185 DXB 08:15 BCN 12:50 Report 06:45"`), ya no se pierden: el evento empieza al report (02:45Z), no a la salida. Y el report del segundo tramo de un turnaround ya no se le pega al primero.
- `"EK0185"` ya es el EK185 (y `"EK001"` el EK1): el número se normaliza y el mismo vuelo con y sin cero ya no se duplica.
- Meses en español: `"13-dic-26"`, `"13-ene-27"`, `"13 de diciembre de 2026"` ya se leen.
- El botón "Limpiar" ya descarta de verdad el .ics anterior: antes dejaba el archivo viejo listo para importar con el botón activado.
- 14 aeropuertos nuevos de Emirates (NKG, CGO, WUH, YNT, SHE, TAO, FOC, XMN, MUX, CGP, KGL, COO, TIF, SVO; 197 en total).

## Novedades de la v3.3 (ciclo 4)

- Tres formatos de fecha que rechazaban el roster entero (`13.12.2026`, `Dec 13, 2026`, `2026/12/13`) ahora se leen.
- El año ya no se come una hora (`"31-Dec 12:50 187..."` perdía el vuelo entero).
- La palabra `Duration` ya no crea un vuelo fantasma "EK15 BCN → DUR".
- Un vuelo a un aeropuerto desconocido ya no desaparece en silencio ni deja el día como "sin asignación".
- El encabezado `01-Dec-26 to 31-Dec-26` ya no crea días falsos sin asignación.
- Ruta con guion (`EK185 DXB-BCN 08:15-12:50`) y la palabra `Standby` ya se reconocen.
- 10 aeropuertos nuevos de Emirates (CTU, TFU, SZX, RGN, SCL, YVR, HGH, XIY, KMG, SKG; 183 en total).
- Vista previa con casillas para incluir/excluir cada evento, botón "Copiar .ics" y modo claro según el iPhone.

## Otros fallos corregidos

- **AJA1/AJA2 no existían** (la formación real del 16–17 dic 2026 caía en un fallback con horas inventadas 08:00–16:00). Ahora existen, con sus títulos.
- **Se inventaban horas**: formación/standby sin horas, avión “A380” por defecto (el EK185 es un B777), NPA (“Sin asignación”) tratado como día libre. Ahora nunca se inventa una hora: sin llegada, el tramo queda como “sin interpretar”.
- **El parser exigía el formato `01 Mon`**: con el pegado tabular real de la vista Print devolvía 0 eventos.
- **Días en blanco convertidos en libres**: ahora son “sin asignación” y no generan evento.
- **.ics con plegado incorrecto** (70 caracteres en vez de 75 octetos, sin CRLF final, alarma de 2 h hasta en los días libres). Ahora RFC 5545 correcto, alarma 3 h solo en vuelos.
- **iOS/PWA**: Tailwind por CDN (sin conexión, sin estilos), un solo icono, exportar solo por descarga (en Safari se ignora), app solo en inglés. Ahora CSS local, iconos 180/192/512, Web Share API con descarga como plan B, interfaz en español, botones de 48–56 px.

## Novedades de la v3.2 (ciclo 3)

- El año ya no se come el número de vuelo (`"13 Dec 185..."` creaba eventos en el año 185 o los perdía sin avisar).
- Una coincidencia falsa del regex ya no consume la fila entera.
- En un turnaround en una sola fila, el fin de servicio del primer tramo ya no se cuela como report del segundo.
- El fin de servicio sin etiqueta (`"... BCN 12:50 07:35 13:20"`) ya se aplica: el evento termina 12:20Z, no en la llegada.
- Fechas `13/Dec/26` y meses completos (`13 December 2026`, `13 January 2027`) reconocidos.
- Standby `0600-1800` sin dos puntos, códigos desconocidos marcados como no interpretados (nunca como libres), 24 aeropuertos nuevos (KTM, NAP, AYT…; 173 en total).
- El marcador espera de verdad a que el portapapeles termine; con el cuadro vacío ya no queda un .ics viejo listo para importar.

## Pruebas: 2351 comprobaciones, 0 fallos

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

Diciembre 2026 verificado en UTC contra el roster real: EK215 04:45Z→22:14Z (llega el mismo día calendario pese a 17:29), EK216 00:03Z→16:02Z 3 dic, EK185 04:15Z→11:50Z, EK186 14:30Z→21:00Z (01:00 DXB 15 dic), EK220 01:20Z→15:10Z 28 dic, EK188 19:40Z 1 ene 2027→02:10Z 2 ene (cruce de año), AJA1 02:45Z→11:30Z. 8 días XX y 6 LV de día completo; 15, 20 y 24 dic sin evento; EK538/566/219/187 sin llegada inventada.

## Archivos

- **Sustituidos:** `index.html`, `ui.js`, `app.js`, `airports.js`, `event_codes.js`, `styles.css`, `manifest.json`, `sw.js`, `icon.svg`, `icon-180/192/512.png`, `README.md`.
- **Nuevos:** `bookmarklet.js`, `INFORME.md` (auditoría completa), `PR_DESCRIPTION.md` (este archivo), `.gitignore`, pruebas (`test-*.mjs`), `roster-ejemplo-dic2026.ics`.
- **Borrados:** `dashboard.html` (panel de admin), `calendar.png`, `rostercalapp.png`, `rosty.png`, `rostyicon.png`, `success.gif` (imágenes antiguas de 2,8 MB en total).
- **No se publica:** `test-output.ics` (lo generan las pruebas; está en `.gitignore`).

> ⚠️ **Ojo al publicar:** un push por snapshot no admite borrados. Hay que borrar `dashboard.html` y las imágenes con las herramientas de escritura de GitHub (o desde la web). Si solo se suben los archivos nuevos, el panel antiguo seguiría publicado en GitHub Pages.

## Cómo probar en el iPhone (2 pasos)

1. Abre `index.html`, pulsa **“Probar con diciembre 2026”** y luego **“Importar al calendario”**. Comprueba el EK215 del 30 de noviembre y el EK186 del 14–15 de diciembre.
2. Con el roster real: Print/email → copiar → **“Pegar roster y generar”** → **“Importar al calendario”**, revisando los tramos “sin interpretar” antes de importar.

Para instalarla: Safari → Compartir → **Añadir a pantalla de inicio**. Después funciona sin conexión.
