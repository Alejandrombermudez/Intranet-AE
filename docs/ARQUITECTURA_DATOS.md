# Arquitectura de Datos — Amazonía Emprende

> **Documento maestro de entidad-relación y parámetros de TODO el ecosistema.** Consolida en un solo lugar: qué entidades existen, qué parámetros tiene cada una, sus llaves (PK/FK/UNIQUE) y cómo se relacionan. Base para **desarrollar**.
>
> **Fecha:** 2026-06-27 · Supabase: `lbxysovesmbgesxooghw`
> **Fuentes:** introspección real de producción ([`../SUPABASE_SCHEMAS.md`](../SUPABASE_SCHEMAS.md)) + parámetros de diseño de módulos por construir (antes en `parametros_ER.xlsx`, hoy aquí) + decisiones en [`ARQUITECTURA_ECOSISTEMA.md`](ARQUITECTURA_ECOSISTEMA.md).
>
> **Reemplaza** al Excel `parametros_ER.xlsx` y a los diagramas `.svg/.html` (eliminados 2026-06-27). Este `.md` es la **referencia vigente**; los diagramas son Mermaid embebidos.

## Cómo leer el estado

| Marca | Significado |
|---|---|
| En uso | En producción (tabla creada y en uso real) |
| De prueba | Existe pero son **datos de prueba**, no productivos (prueba de concepto exitosa) |
| En diseño | Diseñado / parcialmente construido — falta completar |
| Por construir | Por construir (no existe aún) |

**Llaves:** `PK` primaria · `FK→` foránea (apunta a) · `UQ` única (identificador natural).

---

## 1. Dos dominios + lo transversal

El sistema **no se fusiona** en un solo modelo (decisión D3 descartada, 2026-06-27). Son **dos dominios de negocio** que se apoyan en un **núcleo transversal compartido**.

```mermaid
flowchart TB
    subgraph CORE[Núcleo transversal compartido]
        AL[core.aliados]
        PR[core.predios]
        EX[core.expedientes]
        GEO[geo.zonas]
        CAT[catalogo.especies]
        AL --> PR --> EX
        PR --> GEO
    end

    subgraph SIE[Dominio · Siembra / Restauración &#40;PROCESO end-to-end&#41;]
        JUR[juridica.*] --> SIGI[SIG I · geo.zonas]
        SIGI --> CAMPO[siembra.* · evaluación/encuesta]
        CAMPO --> SIGII[SIG II · geo.zona_revision]
        SIGII --> PLAN[siembra.planes · receta×área]
        PLAN --> VIV[(vivero.* · producción)]
    end

    subgraph CONS[Dominio · Conservación / RAS]
        RF[ras.familias] --> RA[ras.arboles_semilleros]
        RF --> RC[ras.camaras_trampa]
    end

    subgraph ADMIN[Soporte · Administración]
        PEO[people.user_profiles]
        FLE[fleet.*]
        EJE[ejecutivo.*]
        PUB[public.*]
    end

    CORE --- SIE
    CORE --- CONS
    PLAN --> CAT
    RA --> CAT
```

- **Siembra (Restauración)** = el **proceso completo**: Jurídica → SIG I → Campo → SIG II → Plan → Vivero → Ejecución. Hoy `siembra.*` y la PWA de campo son **pruebas exitosas, no productivas**.
- **Conservación (RAS = Red de Árboles Semilleros)** = familias en conservación que **alojan** la red de árboles semilleros; el **árbol es la entidad central** (`ras.arboles_semilleros`, por construir).
- **Núcleo transversal** (`core`, `geo`, `catalogo`) lo comparten ambos. `catalogo.especies` es el maestro de especies que usan vivero, plan, ras y Ley del árbol.

> "RAS" tiene dos sentidos: en los diagramas del **proceso de restauración** = el equipo; como **schema/dominio** (`ras.*`) = Conservación / Red de Árboles Semilleros.

---

## 2. Núcleo transversal

### 2.1 `core` — persona / predio / proceso (en uso)

```mermaid
erDiagram
    aliados ||--o{ predios : "dueño principal"
    predios ||--o{ predio_propietarios : "copropiedad N-N"
    aliados ||--o{ predio_propietarios : ""
    predios ||--|| expedientes : "1:1 proceso"
    predio_grupos ||--o{ predio_grupo_miembros : "unidad de siembra"
    predios ||--o{ predio_grupo_miembros : "un polígono, varios predios"
```

**`core.aliados`** — persona natural o jurídica. (en uso)
| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| tipo_persona | text | | `natural` \| `juridica` |
| tipo_documento | text | | CC/NUIP/CE/TI/PP/NIT |
| numero_documento | text | UQ | identifica naturalmente a la persona |
| nombre_completo | text | | razón social si jurídica |
| telefono / email | text | | |
| created_by / created_at / updated_at | — | | auditoría |

**`core.predios`** — predio. (en uso)
| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| aliado_id | uuid | FK→ core.aliados | dueño principal (ON DELETE RESTRICT) |
| nombre_predio / departamento / municipio / vereda / zona_ae | text | | `zona_ae` ≈ núcleo |
| tipo_proyecto | text | FK→ catalogo.proyectos(codigo) | bajo qué programa entra (Conexión Biodiversa · Ley del Árbol). NULL = sin clasificar (en uso) |
| fuente_informacion | text | FK→ catalogo.fuentes_informacion(codigo) | cómo llegó el predio (socialización veredal/comunitaria, Lácteos del Hogar) (en uso) |
| matricula_inmobiliaria | text | UQ parcial | la principal del englobe |
| matriculas | text[] | | varias matrículas (englobe) |
| codigo_catastral | text | | |
| area_registral | numeric(12,4) | | hectáreas del folio |

**`core.predio_propietarios`** — copropiedad N—N. (en uso)
| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| predio_id | uuid | FK→ core.predios | ON DELETE CASCADE |
| aliado_id | uuid | FK→ core.aliados | |
| rol | text | | `principal` \| `copropietario` |
| cuota_pct | numeric(5,2) | | opcional |

**`core.predio_grupos`** + **`core.predio_grupo_miembros`** — unidad de siembra: varios predios, UN polígono. escrito, migración pendiente (`sql/migration_predio_grupos.sql`)

La parte predial y la cartográfica no van una a una: un polígono de siembra cae sobre varios predios
(englobes, herencias sin partir, fincas contiguas, vecinos que entran juntos). **Fusionar es agrupar, no
fundir registros:** cada predio conserva su matrícula, su dueño y su expediente jurídico — la debida
diligencia sigue siendo por predio. Lo que se comparte es la cartografía, y la lleva el **predio principal**
del grupo: el polígono total se sube contra él y queda marcado con `geo.zonas.grupo_id`.

| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| nombre | text | | cómo se llama la unidad; por defecto el nombre del predio principal |
| predio_principal_id | uuid | FK→ core.predios | el que lleva el polígono de la unidad |
| nota | text | | |
| disuelto_at / disuelto_por | — | | deshacer la fusión **no borra**: la unidad queda disuelta y consultable |

`predio_grupo_miembros(grupo_id, predio_id, activo)` — PK compuesta, y un **índice único parcial sobre
`predio_id WHERE activo`**: un predio no puede estar en dos unidades vigentes a la vez (sí en varias ya
disueltas). Vista de lectura: `core.v_predio_grupos` (una fila por unidad, con sus miembros y cuántos
municipios/propietarios toca). Se arma desde `/intranet/sig` con **Fusionar predios**.

> **Lo que esto NO cambia, a propósito:** `geo.zonas.predio_id` sigue NOT NULL apuntando al predio
> principal, así que `core.v_predios_campo`, `geo.zonas_de_predio`, el versionado por lotes y la
> sincronización de `app_campo` (en producción) ven exactamente lo mismo que antes. **Que los predios
> miembros también salgan a Campo con el polígono de la unidad es una decisión aparte, todavía sin tomar:
> hoy sale a campo el predio principal.**

**`core.expedientes`** — máquina de estados del proceso (1 por predio). (en uso)
| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| predio_id | uuid | FK→ core.predios · UQ | 1 expediente por predio |
| etapa | text | | `juridica`→`sig_i`→`campo`→`sig_ii`→`plan`→`juridica_ii`→`ejecucion`→`archivado` |
| estado | text | | `activo` \| `rechazado` \| `archivado` \| `completado` |
| linea | text | | `restauracion` \| `conservacion` \| `ambas` |
| proyecto_fase / responsable | text | | |
| fecha_inicio | timestamptz | | |

### 2.2 `geo` — geoespacial (PostGIS) productivo (25 zonas, 2 predios en campo)

**`geo.zonas`** — geometría editable, referencia del área. (en uso)
| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| predio_id | uuid | FK→ core.predios | |
| tipo | text | | `finca` \| `restauracion` \| `conservacion` |
| estado | text | | `potencial`→`validada`→`definitiva`→`avalada`, más `descartada` (campo dijo que no aplica) |
| geom | geometry(MultiPolygon,4326) | | geometría real — índice GIST |
| area_ha | numeric | | `ST_Area(geom::geography)/10000` |
| perimetro_m | numeric | | |
| propiedades | jsonb | | atributos del shapefile origen |
| origen | text | | `sig` \| `campo` \| `ia` |
| shapefile_url | text | | `.zip` de respaldo (Storage) — opcional |
| version | integer | | sube con cada corrección de campo |
| **lote_id** | uuid | FK→ geo.zonas_lote | de qué subida del SIG vino (null = anterior al versionado) |
| **vigente** | boolean | | `false` = reemplazada por un lote posterior. **No borrada:** sigue consultable como respaldo |
| **reemplazada_at / reemplazada_por_lote** | timestamptz / uuid | | cuándo y por qué lote dejó de estar vigente |
| **revivida_por_campo** | boolean | | campo la trabajó después de que el SIG la reemplazó, y campo manda |
| **conflicto_con_lote / conflicto_con_zona** | uuid | | la oficina y el terreno se contradicen aquí — resolver en el SIG |
| created_at / updated_at | timestamptz | | |

**`geo.zonas_lote`** — cada subida de geometrías del SIG = una versión (backup 1, 2, 3…). (en uso)
| Parámetro | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| predio_id / tipo / version | uuid / text / int | únicos juntos: la versión es por predio+tipo |
| origen / modo | text | `sig`; `insertar` \| `sobreescribir` \| `unir` |
| nota / created_by / created_at | | |
| cerrado_at | timestamptz | null = subida a medias, sus zonas siguen en borrador (`vigente=false`) |

> **Nada se borra.** Antes, `modo='sobreescribir'` hacía `DELETE` sobre `geo.zonas` (y `crear_zona_union` también): los `zona_id` que el celular ya había descargado dejaban de existir, `geo.revisar_zona` levantaba excepción y **la corrección hecha en terreno no se podía aplicar nunca**. Desde `migration_geo_versionado.sql` (2026-08-11) la versión anterior queda `vigente=false` y consultable.
>
> RPCs: `geo.crear_zona(..., p_lote_id)`, `geo.abrir_lote(...)`, `geo.cerrar_lote(lote, reemplazar)` (activa el lote nuevo y retira el anterior **en una sola transacción**), `geo.crear_zona_union(...)` (ya no borra: retira), `geo.zonas_de_predio(predio_id)` (**solo vigentes**), `geo.zonas_historial(predio_id)` (los backups). Vista `geo.v_zonas_conflicto`.

**`geo.zona_revision`** — corrección de zonas en campo (SIG II). en producción (`migration_zona_revision.sql`, corrida 2026-07-28; 27 revisiones reales)
| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| local_id | text | UQ | idempotencia del sync offline (la PWA reintenta sin duplicar) |
| zona_id | uuid | FK→ geo.zonas | null hasta sincronizar si `accion='nueva'` |
| predio_id | uuid | FK→ core.predios | |
| accion | text CHECK | | `confirmada` \| `modificada` \| `nueva` \| `descartada` |
| metodo | text | | `vertices` \| `gps` \| `nueva` |
| geom_original | geometry(MultiPolygon,4326) | | cómo estaba ANTES (auditoría — geo.zonas guarda solo lo vigente) |
| geom_corregida | geometry(MultiPolygon,4326) | | se aplica a geo.zonas (estado `validada`, origen `campo`, version+1) |
| area_ha_campo | numeric | | área de la geometría corregida |
| observaciones / evaluador | text | | |
| fecha | date | | |
| sync_origin | text | | `pwa` |

**`geo.zona_decision`** — lo que el SIG decide sobre cada zona DESPUÉS de campo. en producción (`migration_decision_sig.sql`, corrida 2026-09-23)
| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| zona_id | uuid | FK→ geo.zonas | `ON DELETE SET NULL`: la decisión sobrevive a la zona |
| predio_id | uuid | FK→ core.predios | |
| decision | text CHECK | | `confirmada` \| `editada` \| `eliminada` |
| estado_previo / vigente_previo | text / bool | | cómo estaba la zona justo ANTES |
| geom_previa | geometry(MultiPolygon,4326) | | la geometría de antes, para deshacer o auditar |
| geom_nueva | geometry(MultiPolygon,4326) | | solo en `editada`; en las otras la geometría no cambia |
| area_ha | numeric | | área con la que quedó |
| nota / decidido_por | text | | el correo sale del token de sesión, nunca del cliente |
| created_at | timestamptz | | |

> **Es una tabla aparte de `geo.zona_revision` a propósito.** `zona_revision` es SOLO lo que hizo el
> terreno, y así la leen el informe, el tablero y el pulso; mezclar ahí las decisiones de oficina le
> atribuiría al técnico cosas que no hizo. La regla completa está en la nota de `geo.zona_revision`, arriba.
> Verificado por REST el 2026-09-23: `geo.decidir_zonas` responde su propio `P0001` con `service_role` y
> `42501 permission denied` con la llave anónima —igual que `crear_zona`, `fusionar_predios` y
> `disolver_grupo`, que la PARTE 3 de la migración cerró—, mientras que `revisar_zona` con la llave anónima
> sigue entrando, que es lo que necesita la app de campo.

> **Todo predio de jurídica se ve en campo (2026-10-20, `migration_campo_primero.sql`, corrida el 2026-10-21):** `core.v_predios_campo` trae todos los predios con expediente `activo`, en cualquier etapa, con `flujo_campo` **deducido** (no es columna de `core.expedientes`): `sig_primero` si el SIG les propuso un sitio que sigue en juego (los que nacieron de una revisión `nueva` de campo no cuentan), `campo_primero` si no. «Enviar a Campo» ya no habilita nada en la app: solo pasa el expediente a la etapa `campo`. La misma migración crea **`geo.capas_apoyo`**: capas de referencia por predio (p. ej. las áreas elegibles de Ley del Árbol y carbono del SHP de Lácteos del Hogar) que la app pinta como guía —no son sitios: no se verifican, no se evalúan, no pasan a lote—; la app las lee por `geo.capas_apoyo_campo()` y la tabla solo la toca `service_role`.
>
> **Límite del predio desde campo:** `geo.revisar_zona_campo` es la misma función con un argumento más, `p_tipo` (`restauracion` | `finca`), para que campo pueda **dibujar o corregir el límite del predio**. `geo.revisar_zona` no se tocó (la usan los celulares instalados). El SIG revisa ese límite con `geo.decidir_limite` (confirmar · editar · eliminar → `geo.zona_decision`); confirmar **no** lo pasa a `definitiva`, que es el estado de los lotes de siembra.
>
> **Única puerta de escritura para la PWA (anon): RPC `geo.revisar_zona`** (SECURITY DEFINER, 10 argumentos) — valida, aplica el cambio a `geo.zonas` y deja la auditoría; la app no tiene UPDATE/INSERT directo. La app de campo (módulo SIG) muestra finca + zonas sobre satelital, geolocaliza al técnico (dentro de / distancia y rumbo a la zona) y edita por vértices con leaflet-geoman, todo offline-first (Dexie `revisiones`).
>
> **Regla de negocio (desde 2026-09-23): el terreno verifica, el SIG decide.** Hasta esa fecha la regla era «el terreno tiene la última palabra»; ahora, después de campo, el SIG revisa cada zona en «Resultados de campo» y la **confirma** (queda como lote, `estado='definitiva'`), la **edita** (límite nuevo, también lote) o la **elimina** (`vigente=false`, `estado='descartada'`). Las decisiones van en `geo.zona_decision` (decisión, estado y geometría previos, nota, quién) por el RPC `geo.decidir_zonas`, que solo ejecuta la API de la intranet (`service_role`); `geo.zona_revision` sigue siendo solo lo que hizo el terreno. Si campo vuelve a revisar una zona después de la decisión, la revisión se aplica como siempre y la zona queda pendiente otra vez. No se edita ni elimina un lote con núcleos cargados. Migración: `sql/migration_decision_sig.sql`.
>
> **Mecánica que se conserva de la regla anterior:** ninguna de las dos versiones se destruye. En concreto, `revisar_zona` **nunca falla** por un cambio hecho en el SIG: si la zona fue retirada por un lote nuevo la **revive**; si el SIG la borró de raíz (subidas anteriores al versionado) la **recrea** con `p_geojson_respaldo`, la copia que el propio celular guardaba; y si no hay geometría con qué recrearla, registra la revisión con `zona_id` nulo en vez de levantar excepción. En sentido inverso, `cerrar_lote` **no retira** zonas que campo ya tocó (tienen revisión, u `origen='campo'`): sobreviven marcadas en `geo.v_zonas_conflicto` para que el SIG lo resuelva viendo las dos versiones.
>
> **Salida:** la intranet exporta zonas y correcciones a shapefile (`.zip` con `.shp/.shx/.dbf/.prj/.cpg`, EPSG:4326 y atributos en el `.dbf`) desde `lib/shapefile-write.ts` + `lib/exportar-zonas.ts`. Cierra el círculo: lo que campo corrigió vuelve al GIS de escritorio del SIG. Cada corrección exporta dos polígonos (`momento` = `antes`/`despues`) para superponerlos.

#### Lotes de siembra y nucleación escrito, migración pendiente (`sql/migration_nucleacion.sql`)

El paso que sigue a la verificación de campo. **Un lote de siembra NO es una tabla**: es una zona de
`geo.zonas` (tipo `restauracion`) que el SIG dio por buena → `estado = 'definitiva'`, estado que existía en
el CHECK desde el principio y que nadie usaba. Un predio queda con 0, 1 o n lotes.

> Atención: `geo.zonas_lote` es el **lote de subida** (versionado). El **lote de siembra** es la zona definitiva.
> Misma palabra, cosas distintas — como "RAS".

**`geo.nucleos`** — los núcleos de siembra dentro de un lote.

| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| predio_id | uuid | FK→ core.predios | ON DELETE CASCADE |
| zona_id | uuid | FK→ geo.zonas | el lote que lo contiene. **NULL = cayó fuera de todo lote**: se guarda igual y la intranet lo reporta |
| carga_id | uuid | FK→ geo.nucleos_carga | la subida a la que pertenece |
| geom | geometry(**Geometry**, 4326) | | genérica a propósito: puntos o polígonos, sin migrar |
| area_ha | numeric | | solo si es superficie; en puntos NULL |
| n_plantas | int | | si el `.dbf` lo trae |
| propiedades | jsonb | | la fila completa del `.dbf`, como en `geo.zonas` |
| vigente | boolean | | resubir no borra: la carga anterior queda `false` |

`geo.crear_nucleo` asigna el lote por geometría (`ST_Contains`; si cae en el borde, el que más intersecte),
así el SIG sube **un solo archivo por predio** y no parte el shapefile a mano. Lecturas:
`geo.lotes_de_predio`, `geo.nucleos_de_predio`.

**Confirmar lotes no afecta a la app de campo** (verificado en su código): `app_campo/src/lib/core.ts`
filtra solo `descartada`, y su detector de cambios compara geometría y área, no el estado.

**`geo.reporte_carbono`** — polígonos de conservación y restauración con su carbono. en producción desde el 2026-10-11 (`sql/migration_reporte_carbono.sql` + `sql/seed_reporte_carbono_2026_*.sql`); es lo que lee el geovisor

Una fila por polígono del shapefile «Reporte_tco2_2026» que entrega el SIG (corte `2026`: 34 polígonos, 7 núcleos). Es la fuente de los dos tableros del geoportal público. Va en `geo` porque cruza los dos dominios sin fusionarlos: **referencia** a `ras.familias` (`ras_familia_id`, solo conservación) y a `core.predios` (`predio_id`), las dos opcionales, y no copia fichas. Los tres predios de Conexión Nativa no existían en `core`: el seed 2 los crea como **preregistro** (propietario «Por completar», `fuente_informacion = 'reporte_carbono_2026'`), igual que las 14 familias nuevas de `ras.familias` (los 13 predios de Solano y la Escuela Bosque). La intranet los marca «Preregistro · urgente» mientras les falte lo básico; la regla se deduce de los campos vacíos y vive en `lib/preregistro.ts`, no en una columna.

| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| corte + cod_pol | text | UQ | un corte nuevo se carga al lado del anterior |
| tablero | text | | `conservacion` \| `restauracion` |
| nucleo | text | | núcleo o actividad: el ítem del menú y el filtro |
| predio | text | | como viene del SIG; en conservación es el **nombre de una persona** y no se publica |
| finca / vereda / municipio / departamento | text | | finca y vereda se completaron desde la intranet |
| area_ha / anio_inicio / anio_fin | numeric / int | | |
| tco2_2026 / tco2_horizonte | numeric | | negativo = mitigación o secuestro |
| n_semilleros / n_especies / n_sembrados / n_especies_sembradas | int | | |
| ras_familia_id | uuid | FK→ ras.familias | ON DELETE SET NULL |
| predio_id | uuid | FK→ core.predios | ON DELETE SET NULL |
| geom | geometry(MultiPolygon, 4326) | | |

Vista `geo.v_reporte_carbono_nucleos`: una fila por núcleo con sus totales. Lectura: `authenticated` y `service_role`; `anon` no.

### 2.3 `catalogo` — maestro de especies por construir

**`catalogo.especies`** — usado por vivero, plan, ras (árboles) y Ley del árbol.
| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| nombre_comun / nombre_cientifico | text | | |
| familia | text | | familia botánica |
| tipo_almacenamiento | text CHECK | | `ortodoxa` \| `recalcitrante` \| `intermedia` |
| semillas_por_kg | numeric | | factor kg → nº semillas |
| pct_germinacion_esperado | numeric | | 0–100 |
| dias_germinacion_esperado | integer | | alerta de siembra |
| dias_crecimiento_vivero | integer | | alerta de siembra |
| precio_referencia_kg | numeric | | comparar contra costo real |
| rol_sucesional / habito | text | | para el Plan |
| aplica_ley_arbol | boolean | | |

**`catalogo.proyectos`** y **`catalogo.fuentes_informacion`** — listas parametrizables que clasifican el predio. en producción (`migration_proyecto_fuente.sql`, 2026-09-08).
| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| codigo | text | UQ | slug estable — es lo que se guarda en `core.predios` |
| nombre | text | | lo que se ve en el desplegable |
| activo | boolean | | `false` = retirado del desplegable; los predios que ya lo tienen lo conservan |
| orden | integer | | posición en el desplegable |

> Se amplían **desde la UI** (botón «+ Agregar» en HOJA 1 de jurídica → `POST /api/catalogo/parametros`), no con SQL: estas listas crecen en campo — aparece un convenio nuevo o un aliado que trae su base de predios — y esperar una migración para registrarlo no es viable. El código lo genera el servidor a partir del nombre (`Lácteos del Hogar` → `lacteos_del_hogar`), así que reescribir la misma opción con otras tildes reutiliza la existente en vez de partir los filtros en dos.
>
> Semillas: proyectos = `conexion_biodiversa`, `ley_arbol`. Fuentes = `socializacion_veredal`, `socializacion_comunitaria`, `lacteos_del_hogar`.

---

## 3. Dominio Siembra / Restauración (el PROCESO)

> Proceso completo. **Estado:** `siembra.*` y la PWA de campo son **prueba exitosa, no productiva**. El plan y el vivero están en diseño o por construir. El detalle columna-a-columna de la encuesta socioeconómica vive en [`../SUPABASE_SCHEMAS.md`](../SUPABASE_SCHEMAS.md) (introspección de producción); aquí va el ER y las secciones.

### 3.1 Etapas del proceso

| Etapa | Produce | Lo consume | Entidad |
|---|---|---|---|
| Jurídica I | aliado/predio aprobado (semáforo) | SIG I | `core.*` + `juridica.*` |
| SIG I | zonas potenciales | Campo | `geo.zonas` (estado potencial) |
| **SIG I → Campo (obligatorio, 2026-07-07)** | botón **"Enviar a Campo"** en `/intranet/sig/[predioId]` → `POST /api/juridica/aliados/[id]/crear-en-siembra` | Campo | exige `expediente.etapa='sig_i'` + ≥1 `geo.zonas` (tipo `restauracion`); si no, 422. Crea `siembra.familias` (solo `predio_id`/`aliado_id`/`expediente_id`, sin duplicar identidad) y avanza `etapa` a `campo`. Cinturón de seguridad adicional: `core.v_predios_campo` (la vista que lee la PWA) exige el mismo `EXISTS` sobre `geo.zonas` — ver `migration_campo_core_v2.sql`. |
| **Jurídica → Campo, directo (2026-10-20, migración corrida el 2026-10-21)** | nada: el predio aparece en la app de campo apenas jurídica lo registra | Campo | `core.v_predios_campo` deja de exigir etapa y sitios (solo expediente `activo`). Sin sitios del SIG sale como «campo primero». En terreno se dibujan el **límite del predio** (tipo `finca`, por `geo.revisar_zona_campo`) y los **sitios** (`geo.revisar_zona`, acción `nueva`); el SIG decide los sitios con `geo.decidir_zonas` y el límite con `geo.decidir_limite`. `migration_campo_primero.sql` |
| Campo | evaluación biofísica + encuesta | SIG II / Plan | `siembra.evaluaciones_campo`, `siembra.familias` |
| SIG II | zonas corregidas + área (ha) | Plan | `geo.zona_revision` → `geo.zonas` |
| Plan | demanda de plántulas | Vivero | `siembra.planes` + `modelos_floristicos` + `plan_zonas` |
| Vivero | plántulas con costo | Ejecución | `vivero.*` |

### 3.2 `juridica` — debida diligencia (sobre `core`) (en uso)

**`juridica.debida_diligencia`** — workflow + soportes (1:1 predio).
| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| predio_id | uuid | FK→ core.predios · UQ | el `[id]` de la UI de jurídica = `predio_id` |
| estado | text | | **derivado** de las dos hojas: `borrador` · `analisis_ok` · `antecedentes_ok` · `juridico_ok` (naranja, comité) · `aprobado` · `rechazado`. Ver regla abajo |
| cedula_url / certificado_tradicion_url / recibo_predial_url / manifestacion_url | text | | PDF/imagen/Word en bucket `juridica-documentos` |
| anio_ultimo_pago_predial | integer | | |
| manifestacion_interes / manifestacion_observaciones | bool / text | | |

> **Orden de las hojas (desde 2026-09-14):** HOJA 1 datos básicos → **HOJA 2 análisis jurídico** (del predio) → **HOJA 3 antecedentes** (de la persona). Antes era al revés; se invirtió porque el folio es el filtro barato: con semáforo rojo no tiene sentido consultar las 14 listas del dueño. La HOJA 3 se abre cuando el análisis deja verde, amarillo o naranja — o si la persona ya tiene antecedentes (de otro predio suyo o de antes del cambio).
>
> **El estado no lo escribe cada hoja: se deriva de las dos** (`derivarEstadoDD` en `lib/juridica-schema.ts`, la misma regla en SQL en `migration_orden_hojas_juridica.sql`). Primera que aplica: folio rojo o antecedentes no aprobados → `rechazado`; naranja → `juridico_ok`; verde/amarillo + antecedentes aprobados → `aprobado`; verde/amarillo solo → `analisis_ok`; antecedentes aprobados sin análisis → `antecedentes_ok`; si no, `borrador`. Como los antecedentes son de la persona, guardarlos recalcula **todos** sus predios. Con estados "de paso" escritos por cada hoja, una volvía a guardar y pisaba lo que había dejado la otra.

**`juridica.analisis_juridico`** — HOJA 2. Folio de matrícula + semáforo (1:1 predio). FK `predio_id`→`core.predios`.
Folios (fmi_matrices/derivados, acto_origen), banderas (falsa_tradicion, procesos_judiciales+desc, medidas_cautelares+desc, liquidaciones, sucesiones), conceptos ANT/URT/PNN, `semaforo` (verde/amarillo/naranja/rojo).

**`juridica.antecedentes`** — HOJA 3. 14 listas restrictivas + PEP/prensa (1:1 por persona). FK `aliado_id`→`core.aliados`.
Banderas booleanas con `_url`: rama_judicial, procuraduria, contraloria, policia_nacional, rnmc, onu, ofac, bid, banco_mundial, hm_treasury, fbi, interpol, ue_terroristas, dea. Más: `pep`, `prensa_negativa`, `observaciones`, `aprobado`.

### 3.3 `siembra` — campo (evaluación + encuesta) reconectado a core+SIG (2026-07-07)

```mermaid
erDiagram
    predios_core ||--o{ familias : "predio_id → core.predios"
    predios_core ||--o{ evaluaciones_campo : "predio_id → core.predios"
    familias ||--o{ monitoreos : ""
    familias ||--o{ camaras_trampa : ""
    camaras_trampa ||--o{ fotos_camara : ""
    familias ||--o{ fotos_predio : ""
```

> **Rediseño (`migration_campo_core.sql`, 2026-07-07):** la app de Campo vivía desconectada de Jurídica/SIG — el encuestador retecleaba nombre/propietario/municipio/vereda/departamento/contacto y hasta el número de zonas, en vez de leerlos de `core`/`geo.zonas`. `siembra.predios` (duplicado sin FK de `core.predios`+`core.aliados`) **se eliminó**. `siembra.familias`/`evaluaciones_campo` perdieron sus columnas de identidad duplicadas; ahora `predio_id` apunta directo a `core.predios` (antes a la `siembra.predios` vieja) y esos datos se leen por JOIN — expuestos a la PWA (sin login) vía la vista angosta **`core.v_predios_campo`** (solo predios con `expediente.etapa IN ('campo','sig_ii')`). Las zonas evaluadas en campo (`zonas_data` JSONB) ahora cargan `zona_id` (FK a `geo.zonas.id`): las define el SIG, la app de Campo las confirma/corrige/describe (biofísico), no crea zonas a mano — es el enganche real de SIG II. Quedan en la encuesta solo los campos que genuinamente no existen en ningún otro módulo (vivienda, núcleo familiar, valorización, cultivos, ganadería, tecnología, bosque&clima, relaciones, cobertura/suelo/logística/riesgos por zona). Se eliminó `latitud`/`longitud` a nivel predio (se deriva del polígono de `geo.zonas`); `anio_adquisicion` se mantiene en Campo por decisión del usuario (Jurídica no lo captura estructurado todavía).

**`siembra.familias`** — encuesta socioeconómica completa. FK `predio_id`→**core.predios**, `aliado_id`/`expediente_id`→**core**. Secciones: Metadatos encuesta · Hogar&Familia · Vivienda&Servicios · Salud&Educación · Economía · Ganadería (incl. regenerativa) · Tecnología&Manejo · Bosque&Ambiente · Restauración · Asociatividad · Archivos (shapefiles, acuerdo) · Snapshots `sec_*` JSONB. **Columnas completas en SUPABASE_SCHEMAS.md** (desactualizado tras el rediseño — pendiente refrescar).

**`siembra.evaluaciones_campo`** — formato AE-CAMPO-001. FK `predio_id`→**core.predios**, `expediente_id`→core.expedientes, `familia_id`. Grupos: Visita · Conectividad · Social · Vegetación · Suelo · Agua · Acceso · Riesgos (por zona real de `geo.zonas`) · Fotos · Firmas · JSON. **Detalle en SUPABASE_SCHEMAS.md** (ídem, pendiente refrescar).

**`siembra.monitoreos`** (id, familia_id FK, fecha, supervivencia_pct) · **`siembra.camaras_trampa`** (id, familia_id FK, nombre, lat, lon) · **`siembra.fotos_camara`** (id, camara_id FK, url) · **`siembra.fotos_predio`** (id, familia_id FK, categoria, url).

### 3.4 Plan de siembra diseñado

```
ÁREA (geo.zonas.area_ha) × RECETA (densidad × %especie) × (1 + reposición) = DEMANDA → vivero
```

**`siembra.planes`** — plan del predio.
| Parámetro | Tipo | Llave | Notas |
|---|---|---|---|
| id | uuid | PK | |
| expediente_id | uuid | FK→ core.expedientes | |
| predio_id | uuid | FK→ core.predios | |
| estado | text | | `borrador`→`aprobado` |
| factor_reposicion_pct | numeric | | % por mortalidad (EDITABLE) |
| modelo_default_id | uuid | FK→ siembra.modelos_floristicos | caso 'por predio' |
| documentos_soporte_url / observaciones | text | | |

**`siembra.modelos_floristicos`** (id PK, nombre, densidad_plantulas_ha, arreglo, descripcion) — la receta.
**`siembra.modelo_especies`** (id PK, modelo_id FK, especie_id FK→catalogo.especies, porcentaje) — composición (suma 100%).
**`siembra.plan_zonas`** (id PK, plan_id FK, zona_id FK→geo.zonas área del cálculo, modelo_id FK) — receta ↔ zona (caso 'por zona', recomendado).

---

## 4. Dominio Conservación / RAS (Red de Árboles Semilleros)

> El **árbol semillero es la entidad central**. Hoy `ras.familias` solo guarda conteos (`arboles_semilleros`, `especies_forestales`, en 0) + un `shapefile_arboles_url` (.zip); el geovisor dibuja puntos anónimos. **Rediseño:** el árbol pasa a tabla propia (`ras.arboles_semilleros`), el conteo se deriva, y el geovisor consulta la tabla. Tablas de árbol **separadas** de siembra (D3 descartada).

```mermaid
erDiagram
    familias ||--o{ arboles_semilleros : "red de árboles"
    familias ||--o{ camaras_trampa : ""
    camaras_trampa ||--o{ fotos_camara : ""
    familias ||--o{ fotos_predio : ""
    predios_core ||..o| familias : "FK objetivo predio_id"
```

### 4.1 `ras.familias` — familia/predio anfitrión en conservación En uso (17 filas) · en rediseño

Identificación: id PK, nombre_propietario, tipo/numero_documento, telefono, nucleo, departamento, municipio, vereda, nombre_finca.
Predio: ha_potreros/ha_bosque/ha_otras, distancia/tiempo_florencia.
Hogar: adultos, ninos, cant_mujeres/hombres, actividad_economica, empleos_locales, tiene_espacio_vegetal.
Conservación: bajo_conservacion, acuerdo_conservacion, num_individuos, num_especies_inventario, area_bosque_recorrida, otros_indices.
Archivos: shapefile_finca_url, shapefile_conservacion_url, documento_acuerdo_url.
Auditoría: created_by, created_at, updated_at.

**Cambios del rediseño:**
- `arboles_semilleros` / `especies_forestales` → **derivados** (`COUNT(*)` / `COUNT(DISTINCT especie)` de `ras.arboles_semilleros`), no campos a mano.
- `shapefile_arboles_url` → **deja de ser la fuente**; los árboles viven en la tabla nueva (el .zip queda como respaldo).
- Pendiente: `aliado_id` / `expediente_id` opcionales → `core` (conectar conservación al núcleo).
- Bloque socioeconómico pesado heredado de siembra: **aligerar/colapsar** (decisión pendiente).

### 4.2 `ras.arboles_semilleros` — la red de árboles POR CONSTRUIR (entidad central)

> Unifica las 3 "tablas" de la profesional: **Botánica** (determinación taxonómica), **Solano/Tablas-RAS** (formulario Kobo: dendrometría + geo + monitoreo dron). Llave natural `(nucleo, predio, codigo_arbol)`.

| Parámetro | Tipo | Llave | Origen CSV | Notas |
|---|---|---|---|---|
| id | uuid | PK | | |
| familia_id | uuid | FK→ ras.familias | | nulo si el predio aún no es familia (ej. Solano) |
| especie_id | uuid | FK→ catalogo.especies | | enlaza al maestro (cuando exista) |
| nucleo | text | | todos | denormalizado |
| predio | text | | todos | denormalizado (texto, para no-familias) |
| codigo_arbol | text | UQ(nucleo,predio,codigo) | todos | |
| **— Taxonomía —** | | | | |
| nombre_comun | text | | todos | nombre común actualizado |
| nombre_comun_antiguo | text | | Kobo | lo que se creía en campo |
| genero / epiteto | text | | Botánica | |
| nombre_cientifico | text | | todos | determinado |
| familia_botanica | text | | todos | |
| especie_anterior | text | | Botánica | determinación previa |
| colecta | text | | Botánica | voucher (ej. "LR 1516") |
| referencia_antigua | text | | Kobo | |
| **— Dendrometría/sitio —** | | | | |
| cobertura_vegetal / pendiente / drenaje / tipo_suelo / forma_fuste | text | | Kobo | |
| cap_cm / dap_cm / ab_m2 | numeric | | Kobo | circunferencia/diámetro/área basal |
| altura_comercial_m / altura_total_m | numeric | | Kobo | |
| clasificacion_copa | text | | Kobo | dominante/codominante/intermedio |
| copa_x_m / copa_y_m | numeric | | Kobo | |
| especies_asociadas | text | | Kobo | |
| **— Geo —** | | | | |
| latitud / longitud | numeric | | Kobo | punto para el geovisor |
| x / y | numeric | | Kobo | coords proyectadas (opcional) |
| **— Monitoreo dron —** | | | | |
| monitoreo_dron | boolean | | RAS | |
| razon_no_dron | text | | RAS | |
| metodo_colecta / metodo_trepa / trepa_arbol | text | | RAS | |
| ruta_dron / codigo_dron | text | | RAS | |
| **— Registro —** | | | | |
| fecha_registro | date | | Kobo | |
| foto_url | text | | Kobo | foto del árbol (Storage / KoboToolbox) |
| origen | text | | Kobo | `kobo` \| `manual` \| `csv` |
| nombre_registra | text | | Kobo | |
| estado_verificacion | text | | Kobo | `campo` → `verificado` (2ª pasada botánica) |
| observaciones | text | | todos | |
| created_at | timestamptz | | | |

**Ingreso de datos:** carga masiva por predio (CSV Kobo, encoding `windows-1252`, sep `;`) + edición/corrección manual en la intranet + (futuro) sync directo KoboToolbox API.
**Visualización:** intranet (tabla + mini-mapa + métricas derivadas por predio) y geovisor (punto con popup real: código, común+científico, familia, DAP, foto; clúster; filtro por especie/familia).

### 4.3 `ras.camaras_trampa` / `ras.fotos_camara` / `ras.fotos_predio` / `ras.monitoreos`
Misma estructura que sus homólogos en `siembra` (id, familia_id FK, …). Actualmente sin filas.

---

## 5. Dominio Vivero (autónomo, app aparte) por construir

> Producción **bajo demanda (pull)**. Costeo: el costo del lote se mantiene pese a la mortalidad (lo absorben las normales); corte mensual repartido por días-plántula. Spec: `app_vivero/CONTEXTO_MODULO_VIVERO.md`.

```mermaid
erDiagram
    especies ||--o{ recepciones : ""
    recepciones ||--o{ recepcion_costos : ""
    recepciones ||--o{ lotes : "una por lote"
    lotes ||--o{ evaluaciones : ""
    solicitudes ||--o{ solicitud_items : ""
    solicitudes ||--o{ lotes : "pull (dueño)"
    planes ||--o{ solicitudes : "genera demanda"
    periodos ||--o{ reparto_periodo : ""
    lotes ||--o{ reparto_periodo : ""
```

**`vivero.recepciones`** (id PK, especie_id FK→catalogo, fecha, origen CHECK, cantidad_kg, proveedor, procedencia, estado CHECK).
**`vivero.recepcion_costos`** (id PK, recepcion_id FK, tipo CHECK `adquisicion`(volátil)/transporte/operativo/administrativo, monto, fecha).
**`vivero.lotes`** (id PK, recepcion_id FK, especie_id FK, solicitud_id FKpull, fecha_siembra, cantidad_kg_usados, semillas_sembradas, estado CHECK, fecha_listo/fecha_fin).
**`vivero.evaluaciones`** (id PK, lote_id FK, fecha, normalesdivisor del costo, anomalas/muertas/duras/frescas).
**`vivero.periodos`** (id PK, nombre ej "2026-06", costo_total_indirecto, estado CHECK) · **`vivero.reparto_periodo`** (id PK, periodo_id FK, lote_id FK, dias_plantula, costo_asignado).
**`vivero.solicitudes`** (id PK, plan_id FK→siembra.planes, fecha_requerida, estado CHECK) · **`vivero.solicitud_items`** (id PK, solicitud_id FK, especie_id FK, cantidad_requerida/entregada).

---

## 6. Soporte / Administración (en uso)

- **`people.user_profiles`** (id PK, email UQ, full_name, role, department `RAS`/`Ejecutivo`/`Financiero`, is_admin, can_access_intranet, last_login). Trigger desde `auth.users`. `last_login` = **última vez que abrió la intranet** (desde 2026-09-14), no el último inicio de sesión: la sesión se renueva sola en el navegador y el trigger solo salta al iniciar sesión, así que antes figuraba gente sin entrar desde junio que trabajaba a diario. Lo registra `lib/registro-acceso.ts` (montado en el layout raíz, máximo cada 30 min por persona) vía `POST /api/users/sync-profile`, que toma el correo del token.
- **`fleet.vehicle_reservations`** · **`fleet.vehicle_inspections`** (reservation_id FK, cat1..6_status/issues/other, fotos) · **`fleet.vehicle_documents`** (soat/tecno_expiry).
- **Panel de proyectos** (2026-12-01, en Tecnología desde 2026-12-02, solo service_role): **`ejecutivo.proyectos`** → **`proyecto_puntos`** (seccion, orden, estado, responsable) → **`punto_observaciones`** (autor, fecha, fuente); **`proyecto_documentos`** → **`documento_versiones`** (bucket privado `directivo`); **`punto_documentos`** une puntos y documentos (`parte`). Se archiva, no se borra.
- **`ejecutivo.predio_productos`** (2026-12-02, solo service_role): Contrato LA y Plan de Restauración de cada predio (predio_id FK `core.predios`, tipo `contrato`/`plan`, ruta en el bucket `directivo`); la vigente es la más reciente. Lo usa el avance de Ley del Árbol de Directivo.
- Sin uso desde 2026-12-01 (prueba de mayo): `ejecutivo.sesiones` · `ejecutivo.indicaciones`.
- **`public.consentimientos`** (tratamiento de datos) · **`public.proyecciones`** (metas por fase I/II/III).

**`people.usuarios_geovisor`** — cuentas para iniciar sesión en el geovisor. En la base desde el 2026-10-14 (`sql/migration_usuarios_geovisor.sql` + `sql/fix_usuarios_geovisor_permisos.sql`; anon sin permiso, verificado por REST)

Se administran en `/intranet/sistema/usuarios-geovisor` (solo administradores) y el geovisor las verifica en su servidor. **No son usuarios de Supabase Auth, a propósito:** casi todas las tablas de la intranet se leen con una política `TO authenticated USING (true)`, así que una cuenta de Supabase Auth para un aliado externo le abriría jurídica, familias y predios por REST. Estas cuentas no reciben ningún rol en la base. Columnas: `usuario` (único, en minúsculas), `nombre`, `organizacion`, `clave_hash` (huella scrypt; la contraseña no se guarda), `activo`, `intentos_fallidos` / `bloqueado_hasta` (5 fallos bloquean 15 minutos), `ultimo_ingreso`. Solo `service_role`; RLS encendido sin políticas.

### 6.1 Administrativa y financiera: compras, inventario y bodegas — en la base desde el 2026-10-14 (`sql/migration_financiero_inventario.sql`, verificada por REST)

Lo usan las mismas personas que hacen administrativa, talento humano y logística (departamento `Financiero`
en `people.user_profiles`; módulo `/intranet/administrativa`). Dos esquemas, **solo `service_role`** (RLS
encendido sin políticas, sin grants a `anon`/`authenticated`):

- **`financiero.proveedores`** (id PK, nit UQ sin DV, dv, razon_social, contacto) · **`financiero.facturas`**
  (id PK, proveedor_id FK, numero, **cufe UQ**, fecha_emision, subtotal/impuestos/retenciones/total, proyecto FK→
  `catalogo.proyectos.codigo`, origen `xml_dian`|`manual`, archivo_xml/archivo_pdf en el bucket privado
  `financiero-facturas`, estado `registrada`|`anulada`; UQ proveedor+numero) · **`financiero.factura_items`**
  (id PK, factura_id FK, linea, codigo, descripcion, cantidad, unidad_medida DIAN, precio, subtotal, impuesto, total,
  **clase `inventario`|`gasto`**, insumo_id FK, **factor** = unidades de inventario por unidad facturada, bodega_id FK).
- **`inventario.insumos`** (catálogo cerrado; unidad en que se cuenta) · **`inventario.bodegas`** (tipo `central`|
  `proyecto`|`vivero`|`campo`, proyecto FK) · **`inventario.movimientos`** = **kardex** (tipo `entrada`|`traslado`|
  `consumo`|`ajuste`, insumo_id, cantidad > 0, origen_id, destino_id, estado `confirmado`|`en_transito`|`rechazado`|
  `anulado`, costo_unitario, factura_item_id FK, registro_id FK→`siembra.registros_actividad`). **Nada se borra: se
  anula.** · **`inventario.v_existencias`** (saldo = entradas confirmadas − salidas confirmadas o en tránsito; puede
  quedar negativo, se muestra en rojo) · **`inventario.v_costo_insumo`** (promedio ponderado de compra, con IVA) ·
  `inventario.insumo_alias` (lo aprendido por proveedor para clasificar la próxima factura) · `inventario.soportes`
  (foto/PDF de un traslado de campo, base64).
- **Factura electrónica:** la intranet lee en el navegador el `.zip` del proveedor (AttachedDocument → `Invoice` UBL
  2.1, `lib/factura-dian.ts`) y `financiero.registrar_factura` guarda en una transacción proveedor, factura, líneas y una
  **entrada** al kardex por cada línea de inventario. Notas crédito/débito se rechazan (van como ajuste).
- **App de campo de actividades** (`actividades_monitoreo_campo/`, key anon): **no lee tablas**. Entra con
  `inventario.campo_ingresar(título, clave)` → token (90 días; bcrypt; 5 fallos bloquean 15 min) y usa solo
  `campo_datos` / `campo_guardar_registro` / `campo_anular_registro` / `campo_trasladar` / `campo_recibir`.
  `inventario.titulos_campo` (BODEGA, SIEMBRA, MONITOREO; rol y bodegas) · `inventario.sesiones_campo`.
- **`siembra.registros_actividad`** (id PK que pone el celular, predio_id FK, zona_id FK→`geo.zonas` = el lote,
  fecha, actividades[], nucleo_ids[] → `geo.nucleos`, nucleos_txt, personas, jornales, valor_jornal, bodega_id,
  titulo, anulado). Los insumos gastados son movimientos `consumo`; editar un registro anula sus consumos y escribe
  los nuevos.

### 6.2 Talento humano — en la base desde el 2026-10-14 (`sql/migration_talento_humano.sql`, verificada por REST)

En el esquema `people`, **solo `service_role`** (RLS sin políticas). Dos entradas: **«Mi perfil»**
(`/intranet/mi-perfil`, cualquier correo @amazoniaemprende.com, solo lo suyo) y la pestaña **Talento humano** de
`/intranet/administrativa` (departamentos `Financiero` y `Ejecutivo`: `PUEDE.talentoHumano`, más estrecho que ser admin).

- **`people.personas`** — la ficha (llave: el correo de Microsoft 365, UQ; `m365_oid` UQ): identificación, datos
  personales, contacto, seguridad social, **grupo sanguíneo e información médica (datos sensibles)**, contacto de
  emergencia, formación, cuenta para pagos, tallas de dotación, imagen de la firma, `m365` (jsonb: cargo, área,
  teléfonos, oficina) + `foto`, **autorización de datos** (`autoriza_datos`, `autoriza_sensibles`, fecha y versión del
  texto — Ley 1581), `notas_rrhh`. Los campos del formulario salen de `CAMPOS_FICHA` en `lib/talento.ts`.
- **`people.contratos`** (persona_id FK, **vinculacion `planta`|`contratista`|`aprendiz`|`practicante`**, modalidad,
  número, cargo, objeto, proyecto FK, fechas, valor_mensual, archivo PDF, estado `vigente`|`terminado`|`anulado`).
- **`people.cuentas_cobro`** (persona_id, contrato_id, **consecutivo por persona**, periodo, concepto, valor,
  **`datos` = foto fija** de persona/contrato/organización al radicar, planilla de seguridad social, estado
  `radicada`→`aprobada`→`pagada` | `devuelta` | `anulada`). Se radica con `people.radicar_cuenta_cobro(email, cuenta)`,
  que bloquea la ficha para no repetir número y exige contrato de **contratista vigente**. El PDF lo arma el navegador
  desde `datos` (`lib/talento-pdf.ts`).
- **`people.certificados`** (código de verificación UQ + foto fija) · **`people.documentos_persona`** (cédula, RUT,
  certificación bancaria…, bucket privado `talento-humano`) · **`people.config_talento`** (una fila: razón social, NIT,
  firmante, texto al pie de las cuentas) · **`people.v_personas`** (cada persona con su contrato vigente).
- **Microsoft 365:** el inicio de sesión ya trae nombres, apellidos y `oid` (`custom_claims`); cargo, celular, oficina y
  foto se traen de Graph `/me` con el token de Microsoft (`/api/talento/m365`) cuando ese token tiene `User.Read`.

---

## 7. Mapa completo de relaciones (FK)

| Desde | → Hacia | Card. | Dominio |
|---|---|---|---|
| core.predios.aliado_id | core.aliados.id | N:1 | núcleo |
| core.predio_propietarios.predio_id | core.predios.id | N:1 | núcleo |
| core.predio_propietarios.aliado_id | core.aliados.id | N:1 | núcleo |
| core.expedientes.predio_id | core.predios.id | 1:1 | núcleo |
| geo.zonas.predio_id | core.predios.id | N:1 | geo |
| geo.zona_revision.zona_id | geo.zonas.id | N:1 | geo |
| juridica.debida_diligencia.predio_id | core.predios.id | 1:1 | siembra |
| juridica.antecedentes.aliado_id | core.aliados.id | 1:1 | siembra |
| juridica.analisis_juridico.predio_id | core.predios.id | 1:1 | siembra |
| siembra.familias.predio_id | core.predios.id | N:1 | siembra (en uso) |
| siembra.familias.aliado_id | core.aliados.id | N:1 | siembra (en uso) |
| siembra.familias.expediente_id | core.expedientes.id | N:1 | siembra (en uso) |
| siembra.evaluaciones_campo.predio_id | core.predios.id | N:1 | siembra (en uso) |
| siembra.evaluaciones_campo.expediente_id | core.expedientes.id | N:1 | siembra (en uso) |
| siembra.evaluaciones_campo.zonas_data[].zona_id | geo.zonas.id | N:1 (jsonb) | siembra SIG II |
| siembra.fotos_predio.familia_id | siembra.familias.id | N:1 | siembra (de prueba) |
| siembra.planes.expediente_id | core.expedientes.id | N:1 | siembra (en diseño) |
| siembra.planes.predio_id | core.predios.id | N:1 | siembra (en diseño) |
| siembra.modelo_especies.modelo_id | siembra.modelos_floristicos.id | N:1 | siembra (en diseño) |
| siembra.modelo_especies.especie_id | catalogo.especies.id | N:1 | siembra (en diseño) |
| siembra.plan_zonas.plan_id | siembra.planes.id | N:1 | siembra (en diseño) |
| siembra.plan_zonas.zona_id | geo.zonas.id | N:1 | siembra En diseñoárea |
| ras.arboles_semilleros.familia_id | ras.familias.id | N:1 | conservación (por construir) |
| ras.arboles_semilleros.especie_id | catalogo.especies.id | N:1 | conservación (por construir) |
| ras.camaras_trampa.familia_id | ras.familias.id | N:1 | conservación |
| ras.fotos_camara.camara_id | ras.camaras_trampa.id | N:1 | conservación |
| vivero.recepciones.especie_id | catalogo.especies.id | N:1 | vivero (por construir) |
| vivero.recepcion_costos.recepcion_id | vivero.recepciones.id | N:1 | vivero (por construir) |
| vivero.lotes.recepcion_id | vivero.recepciones.id | N:1 | vivero (por construir) |
| vivero.lotes.solicitud_id | vivero.solicitudes.id | N:1 | vivero pull |
| vivero.lotes.especie_id | catalogo.especies.id | N:1 | vivero (por construir) |
| vivero.evaluaciones.lote_id | vivero.lotes.id | N:1 | vivero (por construir) |
| vivero.reparto_periodo.periodo_id | vivero.periodos.id | N:1 | vivero (por construir) |
| vivero.reparto_periodo.lote_id | vivero.lotes.id | N:1 | vivero (por construir) |
| vivero.solicitudes.plan_id | siembra.planes.id | N:1 | vivero (por construir) |
| vivero.solicitud_items.solicitud_id | vivero.solicitudes.id | N:1 | vivero (por construir) |
| vivero.solicitud_items.especie_id | catalogo.especies.id | N:1 | vivero (por construir) |
| financiero.facturas.proveedor_id | financiero.proveedores.id | N:1 | administrativa |
| financiero.factura_items.factura_id | financiero.facturas.id | N:1 | administrativa |
| financiero.factura_items.insumo_id | inventario.insumos.id | N:1 | administrativa |
| inventario.movimientos.insumo_id | inventario.insumos.id | N:1 | administrativa |
| inventario.movimientos.origen_id / destino_id | inventario.bodegas.id | N:1 | administrativa |
| inventario.movimientos.factura_item_id | financiero.factura_items.id | N:1 | administrativa |
| inventario.movimientos.registro_id | siembra.registros_actividad.id | N:1 | ejecución |
| siembra.registros_actividad.zona_id | geo.zonas.id | N:1 | ejecución |
| siembra.registros_actividad.predio_id | core.predios.id | N:1 | ejecución |
| people.contratos.persona_id | people.personas.id | N:1 | talento humano |
| people.cuentas_cobro.persona_id / contrato_id | people.personas.id / people.contratos.id | N:1 | talento humano |
| people.certificados.persona_id | people.personas.id | N:1 | talento humano |
| people.documentos_persona.persona_id | people.personas.id | N:1 | talento humano |

---

## 8. Estado por entidad y orden para desarrollar

| Schema / tabla | Estado | Acción |
|---|---|---|
| core.* (aliados/predios/propietarios/expedientes) | En uso | — |
| juridica.* (debida_diligencia/antecedentes/analisis_juridico) | En uso | — |
| people / fleet / ejecutivo / public | En uso | — |
| geo.zonas (+ RPCs) | vacío | probar con shapefile real |
| geo.zona_revision + RPC revisar_zona | construido | correr `migration_zona_revision.sql` |
| **catalogo.especies** | Por construir | **fundación — desbloquea plan, vivero, ras-árboles** |
| siembra.familias / evaluaciones_campo | reconectado a core+geo (2026-07-07) | probar con un predio real en etapa `campo` |
| siembra.predios | eliminada (2026-07-07) | subsumida por core.predios+aliados+expedientes |
| siembra.planes / modelos / modelo_especies / plan_zonas | En diseño | construir tras geo + catálogo |
| vivero.* (8 tablas) | Por construir | app aparte; tras catálogo + plan |
| ras.familias | En uso/En diseño | rediseñar formulario (aligerar + derivar conteos) |
| **ras.arboles_semilleros** | Por construir | **construir: tabla + carga CSV/Kobo + geovisor** |
| ras.camaras_trampa / fotos_* / monitoreos | vacío | — |
| financiero.* + inventario.* | en producción (intranet desplegada 2026-10-14) | poner clave a los títulos de campo; `SUPABASE_URL`/`SUPABASE_ANON_KEY` en el proyecto Vercel de la app de campo y redesplegarla |
| siembra.registros_actividad | en la base (2026-10-14) | la app de campo lo usa en cuanto tenga sus variables en Vercel |
| people.personas / contratos / cuentas_cobro / certificados / documentos_persona / config_talento | en producción (2026-10-14) | llenar NIT y firmante en Talento humano → Plantillas |

**Secuencia recomendada para construir en bloque:**
1. **`catalogo.especies`** — maestro que comparten conservación (árboles), plan y vivero. Es la fundación.
2. **`ras.arboles_semilleros`** + rediseño del formulario de conservación + conexión al geovisor (dominio Conservación, prioridad actual).
3. **Plan de siembra** (`siembra.planes`/modelos/plan_zonas) sobre `geo.zonas` + catálogo.
4. **Vivero** (`vivero.*`) — app aparte, recibe la demanda del plan (pull).
5. **`geo.zona_revision`** (Campo SIG II) + conexión de conservación al `core`.

> SQL de cada bloque: `docs/sql/`. No se ejecuta DDL desde el asistente; las migraciones las corre el usuario en el SQL Editor.
