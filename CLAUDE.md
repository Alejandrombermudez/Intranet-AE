# Intranet AE

Next.js 16 (App Router) + React 19 + Tailwind 4 + Supabase (`lbxysovesmbgesxooghw`), auth Microsoft 365/Azure AD.
Es el hub del ecosistema: aquí viven **jurídica, SIG, expedientes, RAS/conservación, flota, ejecutivo** — y los
documentos maestros de arquitectura de todo el ecosistema (no solo de esta app).

## Antes de escribir código — orden de lectura

1. [`docs/EMPEZAR_AQUI.md`](docs/EMPEZAR_AQUI.md) — punto de entrada, qué leer y en qué orden.
2. [`docs/ARQUITECTURA_DATOS.md`](docs/ARQUITECTURA_DATOS.md) — ER completo, todas las tablas/PK/FK, estado por entidad. **La base para cualquier cambio de datos.**
3. [`docs/ARQUITECTURA_ECOSISTEMA.md`](docs/ARQUITECTURA_ECOSISTEMA.md) — las 4 vistas (proceso/dominios/apps/datos) y decisiones D1–D5.
4. [`docs/PENDIENTES_INTEGRACION.md`](docs/PENDIENTES_INTEGRACION.md) — lista de pendientes por módulo.
5. `SUPABASE_SCHEMAS.md` — introspección de producción. **Ojo:** desactualizado para `siembra.familias`/`evaluaciones_campo` tras el rediseño del 2026-07-07 (ver nota en `ARQUITECTURA_DATOS.md` §3.3).

## Reglas no negociables

- **Nunca ejecutar DDL contra Supabase.** Las migraciones son archivos en `docs/sql/` que **el usuario** corre en el SQL Editor. Tu trabajo es escribir/actualizar el `.sql` y, si hace falta verificar, hacerlo por **lectura** vía REST (patrón `_query.mjs` en `SUPABASE_SCHEMAS.md`), nunca DDL.
- **Dos dominios separados:** `siembra.*` (proceso Restauración) y `ras.*` (Conservación) no se fusionan — decisión cerrada (D3 descartada). No propongas unificarlos.
- **`core.*` es el núcleo canónico** (persona=`core.aliados`, predio=`core.predios`, proceso=`core.expedientes`). Jurídica ya escribe sobre `core`. Los demás módulos **referencian** `predio_id`/`aliado_id`/`expediente_id` — no copian nombre/municipio/vereda/etc. Si ves un módulo guardando esos campos por su cuenta, es deuda del rediseño, no el patrón a seguir.
- **Siempre especificar schema** en las queries: `supabase.schema('siembra').from('familias')...` (excepto `public`).
- **Municipio, vereda y zona AE se guardan normalizados** (`normalizarMunicipio` / `normalizarVereda` / `normalizarZonaAe` de `lib/veredas-caqueta.ts`, Tipo Título en español). Se hace **en el servidor**, en las rutas que escriben `core.predios`, no solo en el formulario: si se guarda el valor como llega, los filtros del tablero SIG vuelven a partir el mismo municipio en "MORELIA" y "Morelia" (pasó hasta el 2026-09-17, con 111 predios ya cargados).
  La vereda se compara sin mayúsculas, tildes **ni espacios**; lo que el DANE no trae va en `VEREDAS_AGREGADAS` y donde
  la escritura de aquí no es la del DANE, en `ESCRITURA_PROPIA` («Bocana Agua Caliente», «Campo Alegre», como el SIG y
  la mayoría de los predios). La ficha jurídica usa `app/components/SelectVereda.tsx`: lista del municipio + las que ya
  usan los predios (`/api/juridica/veredas`) + «Agregar vereda»; la que se agrega queda para todos al guardar el predio.
  El valor que ya tiene el predio se ofrece siempre: hasta el 2026-10-21, editar un predio de Guayabal (no estaba en la
  lista) le borraba la vereda.
- **Nunca hardcodear la service_role key ni ninguna key.** Se lee de `.env` (gitignored). Confirma que exista antes de escribir un script que la use — no la pidas ni la imprimas.
- **Toda API route identifica a quien llama por el token de sesión, nunca por un correo que manda el cliente.** En el servidor: `exigirSesion(req, supabase, PUEDE.xxx)` de `lib/auth-api.ts` (el correo para `created_by` sale de `sesion.perfil.email`). En el navegador: `fetchConSesion` de `lib/fetch-sesion.ts`. Hasta el 2026-09-14, 18 rutas autorizaban con `?email=`/`created_by`/`requesterEmail` y 3 no verificaban nada: sin iniciar sesión se podía leer todo jurídica, reporte y SIG, y darse administrador. No volver a copiar ese patrón.

## Sistema visual — Manual de Identidad de Marca 2024

Desde el 2026-10-15, a pedido del usuario: **Poppins para la interfaz y el cuerpo** (como los documentos de la
organización) **intercalada con Fraunces para los títulos** —una serif de trazo suave: `h1` y `h2` la toman solos
(menos los rótulos en mayúsculas) y en lo demás va con la clase `font-titulo`; `font-display` sigue siendo Poppins
porque también la usan cifras y rótulos diminutos—. Josefin Sans salió. Y **superficies de vidrio** sobre un fondo hueso con manchas de salvia, ámbar
y celeste y los anillos de la huella. Verde bosque sigue siendo el color firma. Dónde vive:

- **`app/globals.css`** — la paleta del manual con nombre propio (`bg-bosque`, `text-tenue`, `border-linea`…)
  y, ojo, **las familias estándar de Tailwind remapeadas a la marca**: `stone`/`gray` → neutros cálidos,
  `primary`/`emerald`/`teal`/`green` → verde bosque, `amber`/`yellow` → ámbar, `orange` → marrón,
  `red`/`rose` → arcilla, `sky`/`blue`/`cyan`/`indigo` → pizarra, `violet`/`purple` → musgo.
  **`bg-red-500` no es rojo.** También los radios (redondeados: `rounded-2xl` = 20 px), las sombras, el fondo
  (`body::before`/`::after`) y el vidrio: utilidades `vidrio` (claro) y `vidrio-oscuro` (sobre bosque o foto), y
  **toda tarjeta `bg-white` se vuelve translúcida por una regla global** —salvo dentro de `.fixed` (ventanas),
  `.absolute` (menús), `.sticky` y campos; para dejar una opaca, clase `sin-vidrio`—. Las raíces
  `min-h-screen bg-papel` quedan transparentes para que se vea el fondo. El `backdrop-filter` va solo en las
  utilidades, no en la regla global: haría de cada tarjeta el contenedor de las ventanas `fixed` que tenga adentro.
  `--font-josefin` es un alias de Poppins (lo piden Reporte y el mapa del sistema).
- **`app/components/marca/`** — las piezas: `Cabecera` (panel redondeado en verde bosque con cifras y pestañas
  en vidrio oscuro), `Contenido`,
  `Pestanas`, `Seccion`, `Boton`, `MarcaEstado`, `Aviso`, `Cargando`, `Vacio`, `Firma`. Una pantalla nueva
  empieza por `Cabecera` + `Contenido`. No escribas colores en hexadecimal: usa la paleta con nombre.
- **Los mapas no pasan por la paleta, a propósito.** Los colores de campo (confirmada, modificada, nueva,
  descartada) viven en `lib/colores-campo.ts` —sin Leaflet, para poder importarlos en el render del
  servidor— y los leen tanto `MapaCampo` como las leyendas. Tienen que leerse sobre el satelital.
- **Si cambias `globals.css` y no se ve el cambio:** Turbopack puede quedarse sirviendo el CSS de caché
  (pasó el 2026-09-11). Detén el servidor, borra `.next` y vuelve a arrancar.

## Rutas / módulos (`app/`)

| Ruta | Módulo | Schema |
|---|---|---|
| `/intranet/juridica` | Debida diligencia, antecedentes, análisis jurídico | `juridica` sobre `core` |
| `/intranet/juridica/alertas` | **Alertas de datos** (2026-10-21): lo que no cuadra en un predio y jurídica tiene que mirar — nombre de relleno o distinto del SIG, municipio «Por definir» o distinto, vereda = municipio, finca del SIG sin predio, posible duplicado. Las de **regla** (`lib/alertas-juridica.ts`) las crea y las cierra sola `GET /api/juridica/alertas` al abrir; las demás se cargan por SQL (las del cruce LDH, fuera del repo). Se aplican («Aplicar» escribe la sugerencia normalizada), se resuelven o se descartan con nota; no se borran. «Registrar predio» abre la ficha nueva con `?alerta=<id>` (los datos se piden por API, no viajan en la URL) y al guardar cierra la alerta | `juridica.alertas` (solo service_role) sobre `core` |
| `/intranet/sig` | Tablero por **fase cartográfica** (sin cartografía / falta zonificar / listo para campo / en campo) — las tarjetas son los filtros. Lo alimenta `/api/sig/worklist`. **Fusionar predios** arma *unidades de siembra* (varios predios, un solo polígono) vía `/api/sig/grupos`: agrupa, no funde — cada predio conserva matrícula, dueño y expediente, y el polígono total lo lleva el predio principal | `geo`, `core` |
| `/intranet/sig/[predioId]` | Ingesta de shapefile (por **lotes versionados**, no destructiva) + pestaña **"Resultados de campo"** (mapa antes/después, bitácora, formularios) vía `/api/sig/campo` —y, desde 2026-09-23, donde el SIG **decide** sobre cada zona: confirmar, editar (vértices sobre el satelital con leaflet-geoman, o límite cargado de un `.zip`) o eliminar, vía `geo.decidir_zonas`— + pestaña **"Nucleación"**: confirmar lotes de siembra y subir los núcleos (`/api/sig/lotes`, `/api/sig/nucleacion`). Descarga a `.shp` con `lib/exportar-zonas.ts` | `geo`, `siembra` |
| `/intranet/expedientes` | Tablero "¿en qué etapa va cada predio?" | `core.expedientes` |
| *(no hay módulo «Siembra», y es correcto)* | Siembra es el **proceso** —jurídica → SIG → campo → SIG II—, no una pantalla. Existía una lista de encuestas heredada en `/intranet/ras/siembra`: rota desde el rediseño del 2026-07-07 (pedía columnas que se movieron a `core`) y redundante. **Se borró el 2026-09-20** junto con `/intranet/ras/nueva` y las rutas `/api/ras/familias/*`, que pese al nombre escribían en `siembra.*`. La encuesta se ve en la pestaña «Resultados de campo» del predio y completa en el Reporte; el departamento `Siembra` entra por el **Reporte**. **La tabla `siembra.familias` NO se tocó**: ahí están las encuestas reales de terreno | — |
| `/intranet/ras`, `/intranet/ras/conservacion` | Conservación / Red de Árboles Semilleros | `ras` |
| `/intranet/ras/fenologia` | **Fenología** (2026-11-12, rediseñada el 2026-11-13): calendarios de floración y fructificación de los semilleros según el criterio técnico de restauración. Entra por **Especies**: todas en tarjetas, calendario lineal o mapa de calor, con buscador, «con flor o fruto / todas / sin actividad» (con abril–agosto de 2026, 40 de 79 especies no han mostrado nada), agrupadas por lo que tenían en la última ronda, por familia o por número de árboles, y **solo los meses monitoreados** salvo que se marque «Año completo». Luego Recolección (qué hay en la última ronda, ventanas de cosecha), Ficha de especie (calendario circular con clima), Predios, **Clima** e Índices y datos (Fournier, actividad, sincronía de Augspurger, sanidad, fauna, calidad de datos). **El clima sale de Open-Meteo por la coordenada de cada árbol** (`lib/clima-abierto.ts`, ruta aparte `/api/ras/fenologia/clima`): reanálisis de ~7 km, promedio 2016–2025 + lluvia real mes a mes; cada gráfico usa el promedio de las celdas de SUS árboles. Coordenadas redondeadas a 0,02°, una sola consulta y `unstable_cache` de 3 días con el resultado resumido — el cupo gratuito se agota si se pide sin agrupar o en dos consultas seguidas. Árbol sin coordenada: centro de su predio. PNG a 300 dpi y CSV en el formato largo que leen los scripts de R. Cálculos en `lib/fenologia.ts`; el mes es el de la **ronda**, y un mes sin monitoreo se dibuja con trama, no como «sin actividad». `PUEDE.ras`. `ras.arboles_monitoreo` es un puente (Solano no está en `ras.arboles_semilleros`, deuda en PENDIENTES); `ras.clima_*` quedó sin uso | `ras.monitoreos_semilleros`, `ras.arboles_monitoreo` + Open-Meteo |
| `/intranet/catalogo` | Catálogo de especies | `catalogo` |
| `/intranet/reporte`, `/intranet/reporte/[predioId]` | **Módulo Reporte**: expediente completo del predio en un solo documento (predial, jurídica, cartografía, correcciones de terreno, evaluación biofísica, encuesta). Se arma solo desde `/api/reporte/expediente`; diseñado sobre el Manual de Identidad de Marca 2024 (Josefin Sans + Poppins, paleta hueso/verde bosque) y pensado para imprimir | `core`, `juridica`, `geo`, `siembra` |
| `/intranet/sistema`, `/intranet/sistema/documentacion` | **Mapa del sistema**: el ecosistema completo (Siembra + Conservación + núcleo + soporte) como diagrama de tarjetas al estilo entidad-relación, con tres vistas: **Resumen** (la de entrada — cinco navcards con un conteo cada una: aplicaciones, módulos, **Siembra** y **Conservación** por separado —no una sola tarjeta de «etapas»: son dos dominios que no comparten tablas ni flujo, y un conteo común insinuaría lo contrario— y piezas del núcleo. Al tocar una, esa tarjeta pasa al centro y lo que contiene se abre en cuadros de colores; cada cuadro abre esa cosa: la app en su dirección, el módulo en su pantalla, y la etapa o la pieza en el centro de Explorar — `resumen.tsx`), **Explorar** (una tarjeta pasa al centro con lo que la toca alrededor, animado con transiciones de CSS, y se recorre de una en una — `escena.tsx`) y **Comparar** (se eligen varias y el panel dice cómo se comunican y qué comparten — `lienzo.tsx` + `panel.tsx`), y la **bitácora** (decisiones, cambios, frentes abiertos) con lector de los `docs/*.md`. El grafo vive en `lib/sistema/mapa.ts`; las líneas y el análisis de varias tarjetas se deducen de él en `lib/sistema/relaciones.ts` (no se escriben a mano); la posición de cada tarjeta está en `app/intranet/sistema/disposicion.ts` — **una etapa, app o pieza nueva necesita ahí su lugar o no se dibuja**; las cifras **no se escriben a mano** — salen de `/api/sistema/pulso`, que las cuenta en Supabase al abrir la página, y los conteos de las navcards del Resumen se derivan de las listas del mapa (`.length`), no se escriben; la dirección de despliegue de cada app está en `APLICACIONES[].url` de `lib/sistema/mapa.ts` y **se verifica antes de escribirla** —una app sin despliegue confirmado se deja sin `url` y el Resumen no ofrece el enlace—; los departamentos y su módulo viven en `lib/departamentos.ts`, que comparten el hub y el Resumen. Reemplaza a `docs/flujo-trabajo.html`/`.pdf`, que se desactualizó en tres semanas por llevar los números dentro del SVG. Se entra por el tab **Tecnología** del hub: lo ve todo admin (transversal, como Reporte) y quien tenga ese departamento llega directo | lee `core`, `geo`, `catalogo`, `siembra`, `ras`, `people` — solo conteos |
| `/intranet/ejecutivo`, `/intranet/ejecutivo/[slug]` | **Directivo: panel de proyectos** (2026-12-01, empezó de cero; las sesiones, tickets e indicaciones de mayo eran una prueba y salieron, con «Mis sesiones»). Un proyecto = siete botones centrados (`SECCIONES` de `lib/directivo.ts`) con puntos numerados; cada punto lleva documentos (y qué parte lo explica) y observaciones (quién lo dijo, cuándo, dónde). **El contenido nunca va en el repo, que es público**: la carga inicial de cada proyecto vive fuera, en `directivo_proyectos/`, y los archivos en el bucket privado `directivo`, con enlaces firmados de 10 minutos. `VisorDocumento.tsx` muestra PDF, Word (docx-preview dentro de un iframe sin permiso de ejecutar código), Excel, imagen, texto y shapefile, sin visores de terceros. Nada se borra: se archiva, y cada archivo subido es una versión nueva. `PUEDE.directivo` = administradores + departamento `Ejecutivo`. Rutas `/api/directivo/*`. Migración: `docs/sql/migration_directivo_proyectos.sql`. `ejecutivo.sesiones`/`indicaciones` siguen en la base, sin uso | `ejecutivo` (solo service_role) |
| `/intranet/administrativa` | **Administrativa y financiera** (departamento `Financiero`: administrativa, talento humano y logística son el mismo equipo; desde 2026-11-20 el departamento **`Logística`** —Katys— entra al mismo módulo solo a «Inventario y compras» y Vehículos, **sin los consolidados en pesos**: total comprado, valor en bodegas, costo de campo; `veTotales` de `useAccesoFinanciero`). Arriba, **un botón por área**: «Inventario y compras» (con sus pestañas adentro), «Talento humano», «Vehículos» (`/vehiculos`), «Tratamiento de datos» y **«Configuración»** (antes la subpestaña escondida «Plantillas»: razón social, NIT, quién firma y su firma —subida, con el fondo blanco quitado en el navegador, o hecha con el dedo—, enlace de cuentas de cobro y «Ver un ejemplo en PDF»). **Todos los PDF** (cuentas de cobro, certificados, actas) salen sobre la **hoja membrete** oficial, `public/membrete-ae.jpg` (de «Hoja Membrete AE.docx», 2026-11-20), vía `plantilla()`/`fondoMembrete()` de `lib/talento-pdf.ts`; una hoja nueva necesita `fondoMembrete` (en autoTable, `pintarMembrete` en `willDrawPage`). Al cargar un contrato se elige un solo **«Tipo de contrato»** (`TIPOS_CONTRATO`: término indefinido, término fijo, obra o labor, prestación de servicios, aprendizaje, práctica) que fija modalidad y vinculación; ya no arranca en «Contratista». Dentro de Inventario y compras: **Compras** (facturas; `/intranet/administrativa/facturas/nueva` lee en el navegador el `.zip`/`.xml` de la DIAN con `lib/factura-dian.ts` y clasifica cada línea en gasto o inventario, con factor de conversión y bodega), **Inventario** (saldo por bodega, envíos con aceptación, ajustes por conteo, kardex), **Salidas a campo** (2026-10-28, `salidas.tsx`/`salida-ficha.tsx`/`trabajadores.tsx`: una salida es una bodega con responsable; entrega, devolución contada y EPP con actas en PDF —`lib/acta-pdf.ts`—, justificación obligatoria de cada diferencia, cierre, y la hoja de conciliación calculada y en Excel; ver `docs/PLAN_SALIDAS_CAMPO.md`), **App de campo** (títulos y claves de `actividades_monitoreo_campo` + lo que registró campo), **Elementos y bodegas** (cada elemento con su clase). «Tratamiento de datos» lleva a `/intranet?modulo=financiero` (lo que el departamento tenía en el tablero; los vehículos salieron a `/vehiculos`). Rutas `/api/administrativa/*`, todas con `PUEDE.financiero`. **Talento humano** (solo departamentos `Financiero` y `Ejecutivo`, `PUEDE.talentoHumano`): personas, bandeja de cuentas de cobro (aprobar, devolver, pagar, descargar en `.zip` con relación para el banco); la ficha de cada persona en `/intranet/administrativa/personas/[id]` | `financiero`, `inventario`, `siembra.registros_actividad`, `people.personas` y compañía (solo service_role) |
| `/cuenta-cobro?c=<clave>` | **Cuenta de cobro por enlace** (2026-11-18), pública como `/vehiculos`: operarios y contratistas **sin correo** llenan sus datos, el cobro y la cuenta de pago, **firman con el dedo** (`app/components/talento/FirmaDedo.tsx`, también en Mi espacio) y envían: llega a la bandeja; el PDF es una copia opcional para la persona. **El proyecto es opcional**: si llega vacío, talento humano lo pone en la bandeja («Poner proyecto», acción `proyecto` del PATCH) y **sin proyecto no se aprueba**. Lo que protege es la clave del enlace (`people.config_talento.clave_enlace`, se copia y se cambia en Talento humano → Plantillas). `people.radicar_cuenta_enlace` busca o crea la persona **por cédula** (ficha sin correo) y **nunca sobrescribe la ficha**: lo que no coincide (banco, cuenta, nombre) queda en `datos.diferencias` y la bandeja lo avisa —así nadie cambia a dónde se le paga a otro sabiendo su cédula—. Sus datos se recuerdan solo en el celular (localStorage). La bandeja calcula avisos de valor con `lib/cuenta-cobro-valor.ts` (honorarios del contrato proporcionales al periodo, mes comercial de 30 días; sin contrato, la cuenta anterior) y muestra el total por pagar por estado. Migración: `docs/sql/migration_cuentas_cobro_enlace.sql` | `people` (solo service_role) |
| `/intranet/mi-perfil` | **Mi espacio** (la ruta conserva el nombre viejo): cualquier correo @amazoniaemprende.com, tenga o no departamento (se entra desde la página de inicio). Abre en **Mi área** —su departamento y el botón a su módulo, su vinculación, accesos rápidos y pendientes— y sigue con **Mi información**, con **foto** editable (`people.personas.foto`, recorte cuadrado; `m365.foto_propia` evita que la de Microsoft la reemplace; sale también en el inicio y en las tarjetas de talento humano). Las piezas viven en `app/components/talento/espacio.tsx`. Su ficha (llega con lo que trae Microsoft 365; exige la autorización de datos de la Ley 1581 para guardar), documentos, contratos, certificados laborales y —si tiene contrato de contratista vigente— cuentas de cobro: pide solo concepto y valor (por defecto sus honorarios). Rutas `/api/talento/*`, que toman la persona del token; los PDF los arma el navegador con `lib/talento-pdf.ts` desde la foto fija guardada | `people` |
| `/intranet/sistema/usuarios-geovisor` | **Cuentas del geovisor** (solo administradores): crear, desactivar, cambiar contraseña y borrar a quien puede iniciar sesión en el geovisor, vía `/api/geovisor-usuarios`. La contraseña se muestra una vez y solo se guarda su huella (`lib/clave-geovisor.ts`, mismo formato que verifica `GeoAE/lib/sesion.ts`). **No son usuarios de Supabase Auth, a propósito:** con las políticas `TO authenticated USING (true)` de este proyecto, darle una cuenta de Supabase a un externo le abre la intranet por REST | `people.usuarios_geovisor` |
| `/vehiculos` | **Vehículos** (2026-11-11), **aparte de la intranet a propósito**: misma app y despliegue, pero no la enlaza ni se le parece (layout y CSS propios bajo `.vh`, manifiesto `public/vehiculos.webmanifest`), porque la usan también personas **sin correo** y ver la intranet las confundiría. La portada `/` ya no muestra nada de vehículos: es solo para entrar a la intranet. Se entra **con Microsoft** (cuentas @amazoniaemprende.com; vuelve aquí por `ae:siguiente` en `/auth/callback`) **o con usuario de una lista + PIN de 4 dígitos**; el PIN que pone administración es de una sola vez (`pin_temporal`) y al entrar se crea el propio. Las dos vías terminan en la misma **cookie firmada** `ae_vehiculos` (`lib/vehiculos/sesion.ts`, ~1 año: el dispositivo no vuelve a preguntar); las rutas `/api/vehiculos/*` identifican por esa cookie, **no por Supabase Auth** (quien entra con PIN no tiene cuenta, a propósito). **Quien no administra ve una vista sencilla** (`Simple.tsx`, blanca y centrada, 2026-11-12): un botón «Recepción» —que cambia solo a «Devolución» cuando la persona tiene un vehículo en la mano, con «Documentos del vehículo» (`Documentos.tsx`: tarjeta de propiedad, SOAT y tecnomecánica con su vencimiento; SOAT y tecnomecánica pueden ser foto o PDF, se suben en Administrar → Vehículos y QR y, sin columna propia, son el archivo más reciente `<id>/soat-*` / `<id>/tecno-*` del bucket `flota`)— y «Calendario». Recepción pregunta el vehículo: lista con su estado ahora (`/api/vehiculos/disponibles`: tu reserva, libre, reservado, lo tiene alguien) o **lector de QR en la app** (`Escaner.tsx`, jsQR); sin reserva, pregunta hasta qué hora y para qué, y reserva y toma de una vez. **Administrar es manual**: lo da o lo quita un admin en «Personas y PIN» (`es_admin`); con Microsoft solo se vuelve admin solo el administrador de la intranet cuando todavía no hay ninguno. Los admin ven las pestañas Inicio, Calendario, Vehículos y tarjetas y Administrar (**Recepciones y devoluciones** —quién, hora de tomar y devolver, km, novedades y fotos—, Personas y PIN, Vehículos y QR) y un botón «Ver como usuario». Las inspecciones ya no se borran: se guardan siempre y solo se quitan las fotos pasadas las últimas 10 por vehículo y tipo. El QR pegado en cada vehículo abre `/vehiculos?qr=<id>` y `/api/vehiculos/tomar` registra la hora en que se tomó (`tomado_at`); sin reserva, ofrece reservarlo desde ese momento. Las inspecciones son las de siempre (`fleet.vehicle_inspections`, bucket `inspection-photos`); fotos de vehículos y tarjetas en el bucket **privado** `flota` con enlaces firmados de 1 hora. Migración: `docs/sql/migration_vehiculos.sql` | `fleet` (solo service_role) |
| `app/api/juridica/aliados/[id]/crear-en-siembra` | Paso SIG→Campo: valida SIG I obligatorio, crea `siembra.familias`, avanza expediente. Con `migration_campo_primero.sql` ya no es lo que habilita la app de campo (todo predio activo se ve allá desde que jurídica lo crea): solo avanza la etapa | `core`, `geo`, `siembra` |

## "Lote" significa UNA sola cosa (desde 2026-09-20)

- **Lote de siembra**: la zona que el SIG dio por buena después de campo (`geo.zonas.estado = 'definitiva'`),
  el pedazo de tierra donde se siembra y sobre el que va la nucleación. Es como le dice el equipo en campo.
- **Carga** (`geo.zonas_carga`, `abrir_carga`, `cerrar_carga`, `zonas.carga_id`): una **subida** del SIG con
  su versión, el mecanismo del versionado ("backup 1, backup 2…").

Hasta el 2026-09-20 las dos cosas se llamaban "lote". Se renombró la subida a *carga*
(`migration_renombrar_carga.sql`) antes de que la nucleación pusiera las dos acepciones en la misma
pantalla: la palabra del negocio gana y la maquinaria cede. **Si ves `zonas_lote`, `abrir_lote`,
`cerrar_lote` o `p_lote_id` en algún lado, es código viejo.**

Queda pendiente la misma cirugía con **"RAS"**, que todavía significa tres cosas: el schema `ras.*`
(Conservación), el equipo RAS en los diagramas del proceso, y el departamento/rutas `/intranet/ras/*`. El
El daño más visible ya se atendió: `/intranet/ras/siembra` servía datos de `siembra.*` protegido por
`department === 'RAS'`, y se borró con el resto de ese módulo el 2026-09-20 — igual que las rutas
`/api/ras/familias/*`, que se llamaban «ras» y escribían en `siembra.*`. Queda el schema, el departamento y
las rutas. Plan acordado: `ras` → `conservacion`, con vistas de compatibilidad porque **GeoAE también lee
`ras.*`** y está desplegado.

## El terreno verifica, el SIG decide (regla de negocio del SIG ↔ Campo)

Hasta el 2026-09-23 la regla era «el terreno tiene la última palabra». Lo que la cambió no fue un cambio de
criterio sino el final del recorrido, que faltaba: lo que vuelve de campo no entra solo al plan de siembra:
el SIG lo mira y responde si va. En «Resultados de campo» **confirma** cada zona (queda como lote,
`estado='definitiva'`, aunque campo la haya descartado), la **edita** (límite nuevo, también lote) o la
**elimina** (`vigente=false`, `'descartada'` — no se borra).

**Lo que no cambió: ninguna versión se destruye.** Cada subida del SIG es una **carga versionada**
(`geo.zonas_carga`) y lo reemplazado queda consultable; `geo.revisar_zona` **nunca falla** porque el SIG
haya cambiado algo (revive la zona retirada, o la recrea con la copia que manda el celular); `cerrar_carga`
no retira zonas que campo ya trabajó — las marca en `geo.v_zonas_conflicto`; y lo que hizo el técnico se
queda entero en `geo.zona_revision`, que es lo que leen el informe, el tablero y el pulso. La decisión de
oficina va aparte, en `geo.zona_decision`, guardando el estado y la geometría de ANTES. Si campo vuelve a
esa zona después, su revisión se aplica como siempre y vuelve a quedar pendiente de decisión.

El RPC es `geo.decidir_zonas`, **solo `service_role`** — pasa por `/api/sig/campo`, que exige sesión y saca
el correo del token. Se niega si la zona no tiene revisión de campo (una propuesta que nadie visitó no se
decide ahí) y si el lote ya tiene núcleos cargados. Detalle en `docs/ARQUITECTURA_DATOS.md` §2.2 y
`docs/CONTEXTO_MODULO_SIG.md`.

## Estado vivo — no lo memorices, verifícalo

**Antes de escribir una cifra en cualquier documento, míralo en `/intranet/sistema`.** Esa página cuenta
contra Supabase en el momento. Los documentos de `docs/` se han contradicho entre sí por llevar conteos a
mano: en septiembre de 2026, `ARQUITECTURA_DATOS.md` §4.2 daba `ras.arboles_semilleros` por construir,
`SUPABASE_SCHEMAS.md` decía 523 filas y la base tenía **2.115**. Si vas a dejar un número escrito, ponle
fecha o no lo pongas.

`docs/sql/pending.sql` lleva la lista de migraciones que **aún no se han corrido** en producción.
Al **2026-11-04** no queda ninguna de esquema pendiente: ese día se verificó por REST que corrieron
`migration_salidas_campo.sql`, las tres de consentimientos (cesión de imagen, firma, menor de edad) y
`migration_sitios_proyecto.sql` (antes, el 2026-10-21, `migration_campo_primero.sql` y
`migration_alertas_juridica.sql`; el 2026-10-14, las de geovisor, financiero/inventario, talento humano y
`fix_fechas_hora_colombia.sql`; la carga de Elegibilidad LDH `01`–`03` está fuera del repo). El `04` de ganadería sostenible (fuera del repo) ya
estaba cargado desde el 2026-10-28 (46 áreas GS-n, verificado por REST). El seed del piloto de La Guajira
y la limpieza de las tablas paralelas de `financiero` también corrieron (verificado). No queda SQL pendiente.

**Fechas «de hoy»:** `CURRENT_DATE` en Supabase es UTC (de 7 p. m. a medianoche ya es mañana). En SQL usar
`(now() AT TIME ZONE 'America/Bogota')::date`; en las rutas, `hoyColombia()` de `lib/administrativa.ts`.
Antes de asumir que una tabla/columna existe, verifica por REST en vez de confiar en un doc que puede estar desactualizado.
