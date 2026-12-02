/**
 * AVANCE DE LAS ENCUESTAS DE CAMPO — cuántas preguntas respondió cada predio
 * ───────────────────────────────────────────────────────────────────────────
 * «77 de 89» = 77 preguntas respondidas de 89 que aplican a ese predio. Es el
 * criterio con que se armaron a mano «Avance_encuestas_predios» (1-dic-2026) y
 * el Excel de avances de Ley del Árbol; aquí queda en la intranet para que los
 * reportes salgan de la base sin que nadie cuente.
 *
 * Reglas:
 *  - Solo cuentan las preguntas que aplican: si una pregunta depende de otra
 *    («¿Cuál?» después de «¿Tiene…?») y la principal no se respondió o se
 *    respondió que no, la dependiente no cuenta.
 *  - «No», 0 y listas con algo cuentan como respondidas.
 *  - No cuenta lo que llena la app sola (fechas, evaluador, códigos), lo
 *    opcional (observaciones, cultivos, otras fuentes de ingreso…), fotos ni firmas.
 *  - La biofísica cuenta las preguntas del predio y, además, las de cada sitio
 *    de siembra vigente (restauración, validada o definitiva). Un predio con
 *    10 sitios tiene muchas más preguntas que uno con 1.
 *  - Si un predio tiene varias evaluaciones, se unen: por cada pregunta vale la
 *    respuesta de cualquiera de ellas (por sitio, en las preguntas del sitio).
 *
 * Si cambian los formularios de app_campo, hay que cambiar estas listas.
 */

type Datos = Record<string, unknown>
type Pregunta = { campo: string; aplica?: (d: Datos) => boolean }
type Bloque = { llave: string; preguntas: Pregunta[] }

export function lleno(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0
  if (v && typeof v === 'object') return Object.keys(v).length > 0
  if (typeof v === 'string') return v.trim() !== ''
  return v !== null && v !== undefined
}

const si = (k: string) => (d: Datos) => d[k] === true
const incluye = (k: string, v: string) => (d: Datos) => Array.isArray(d[k]) && (d[k] as unknown[]).includes(v)
const q = (campo: string, aplica?: (d: Datos) => boolean): Pregunta => ({ campo, aplica })
const lista = (...campos: string[]) => campos.map((c) => q(c))

const G = si('tiene_ganaderia')

/** Encuesta socioeconómica (siembra.familias, columnas sec_*). */
export const SOCIO: Bloque[] = [
  { llave: 'sec_general', preguntas: lista(
    'autoriza_tratamiento_datos', 'encuesta_no', 'tipo_encuestado',
    'estrato_paisaje', 'anio_adquisicion', 'distancia_cabecera_km', 'tipo_via', 'tipo_acceso_predio',
    'servicios_domiciliarios', 'fuente_agua', 'senal_telefonica') },
  { llave: 'sec_vivienda', preguntas: lista(
    'estructura_vivienda', 'num_habitaciones', 'personas_vivienda', 'tipo_cocina', 'tipo_bano',
    'disposicion_excretas', 'disposicion_aguas_servidas', 'manejo_basuras') },
  { llave: 'sec_familia', preguntas: [
    q('poblacion_tendencia'), q('acceso_salud'), q('regimen_salud', si('acceso_salud')), q('puesto_salud'),
    q('acceso_educacion'), q('distancia_educacion_km', si('acceso_educacion')), q('tiempo_llegada_region'),
    q('razon_llegada'), q('miembros')] },
  { llave: 'sec_economia', preguntas: [
    q('ha_total'), q('valor_comercial_ha'), q('tendencia_area'),
    q('cambio_area_ha', (d) => lleno(d.tendencia_area) && d.tendencia_area !== 'Mantenido'),
    q('intencion_vender'), q('causas_venta', si('intencion_vender')), q('medio_transporte_produccion'),
    q('transporte_propio'), q('valor_transporte'), q('dificultades_venta'),
    q('dificultad_venta_otra', incluye('dificultades_venta', 'Otra')), q('fuente_ingreso_principal'),
    q('otra_fuente_ingreso_cual', (d) => d.fuente_ingreso_principal === 'Otra' || incluye('otras_fuentes_ingreso', 'Otra')(d))] },
  { llave: 'sec_ganaderia', preguntas: [q('tiene_ganaderia'), ...[
    'tipo_tenencia_ganado', 'orientacion_ganaderia', 'num_cabezas_ganado', 'ha_ganaderia', 'tipos_pasto',
    'litros_leche_dia', 'precio_leche_litro', 'tanque_enfriamiento', 'destino_leche', 'sistema_alimentacion_ganado',
    'especies_forrajeras', 'uso_fertilizacion_ganado', 'manejo_praderas', 'infraestructura_ganadera',
    'material_postes', 'ha_pasto_ultimo_anio', 'origen_nuevos_pastos', 'inversion_wwf',
  ].map((c) => q(c, G))] },
  { llave: 'sec_tecnologia', preguntas: [...lista(
    'instalaciones_maquinaria', 'tiene_tractor', 'tiene_camion', 'manejo_suelo_fertilizacion', 'tipo_fertilizacion',
    'cobertura_arborea', 'practica_podas', 'practica_raleo', 'control_malezas', 'manejo_agua_cultivo',
    'problemas_manejo', 'especies_variedades', 'lleva_registros_productividad', 'interes_capacitacion'),
    q('temas_capacitacion', si('interes_capacitacion'))] },
  { llave: 'sec_bosque', preguntas: [
    q('aprovecha_bosque'), q('productos_forestales', si('aprovecha_bosque')), q('capacitacion_ambiente'),
    q('entidad_capacitacion', si('capacitacion_ambiente')), q('especies_bosque_predio'), q('especies_fauna_predio'),
    q('estudio_academico'), q('disminucion_especies'), q('especies_afectadas', si('disminucion_especies')),
    q('cambios_caudal'), q('cambio_cobertura_ha'), q('causa_cambio_cobertura'), q('problemas_agropecuarios'),
    // §9 Relaciones (se guarda en la misma columna)
    q('programas_gubernamentales'), q('beneficios_programas'), q('impacto_programa'), q('opinion_productores'),
    q('aliado_cooperativa'), q('nombre_cooperativa', si('aliado_cooperativa')),
    q('beneficio_cooperativa', si('aliado_cooperativa')), q('calificacion_gremios')] },
]

/** Evaluación biofísica, preguntas del predio (seccion_*_data de siembra.evaluaciones_campo). */
export const BIO_PREDIO: Bloque[] = [
  { llave: 'seccion_1_data', preguntas: lista('senal_celular', 'centro_urbano', 'tiempo_desde_centro_urbano') },
  { llave: 'seccion_2_data', preguntas: [
    q('disposicion_propietario'), q('mano_obra_disponible'), q('interes_participar'), q('conservar_despues_2_anios'),
    q('tipo_acuerdo', (d) => lleno(d.conservar_despues_2_anios) && d.conservar_despues_2_anios !== 'No')] },
  { llave: 'seccion_6_data', preguntas: [
    q('quemas_recientes'), q('anio_quema', si('quemas_recientes')), q('ganado_activo_poligono'),
    q('cabezas_poligono', si('ganado_activo_poligono')), q('conflictos_tenencia'),
    q('descripcion_conflictos', si('conflictos_tenencia')), q('restricciones_uso'),
    q('cuales_restricciones', si('restricciones_uso'))] },
]

/** Evaluación biofísica, preguntas de cada sitio (zonas_data[].cobertura / suelo / logistica). */
export const BIO_SITIO: Bloque[] = [
  { llave: 'cobertura', preguntas: [
    ...lista('cobertura_dominante', 'pct_cobertura_boscosa', 'densidad_rastrojo', 'especies_arboreas_alturas',
      'regeneracion_natural', 'especies_regeneracion', 'defaunacion', 'requiere_aislamiento', 'hay_cerca'),
    q('estado_cerca', si('hay_cerca')),
    ...lista('tipo_cerca_recomendada', 'distancia_bosque_m', 'colinda_bosque_ronda', 'conecta_fragmentos', 'hormiga_arriera')] },
  { llave: 'suelo', preguntas: [
    q('textura_suelo'), q('muestra_suelo'), q('codigo_muestra_suelo', si('muestra_suelo')), q('drenaje_superficial'),
    q('pendiente'), q('presencia_roca'), q('erosion'), q('fuente_agua'), q('distancia_agua_m'), q('se_puede_mecanizar'),
    q('motivo_mecanizar', (d) => d.se_puede_mecanizar !== null && d.se_puede_mecanizar !== undefined),
    q('vegetacion_competidora'), q('pasto_introducido_cual', incluye('vegetacion_competidora', 'Pasto introducido')),
    q('vegetacion_competidora_otra', incluye('vegetacion_competidora', 'Otra'))] },
  { llave: 'logistica', preguntas: lista(
    'tipo_via', 'medio_acceso_zonas', 'tiempo_predio_zona', 'condicion_camino', 'lugar_deposito_material', 'descripcion_ruta') },
]

export interface Conteo { respondidas: number; total: number }

/** Cuenta un registro (una encuesta, o las secciones ya unidas de una evaluación). */
export function contar(bloques: Bloque[], registro: Datos): Conteo {
  let respondidas = 0, total = 0
  for (const { llave, preguntas } of bloques) {
    const d = (registro[llave] as Datos | null) ?? {}
    for (const { campo, aplica } of preguntas) {
      if (aplica && !aplica(d)) continue
      total++
      const ok = campo === 'miembros'
        // La tabla de miembros cuenta como una pregunta: basta un dato de una persona.
        ? Array.isArray(d.miembros) && (d.miembros as Datos[]).some((m) => Object.values(m ?? {}).some(lleno))
        : lleno(d[campo])
      if (ok) respondidas++
    }
  }
  return { respondidas, total }
}

/** Une varios registros: por cada campo vale el primer valor no vacío que aparezca. */
export function unir(registros: (Datos | null | undefined)[]): Datos {
  const r: Datos = {}
  for (const d of registros) for (const [k, v] of Object.entries(d ?? {})) if (lleno(v)) r[k] = v
  return r
}

const sumar = (a: Conteo, b: Conteo): Conteo => ({ respondidas: a.respondidas + b.respondidas, total: a.total + b.total })

/**
 * Socioeconómica de un predio. `null` si no hay encuesta (las borradas no se pasan).
 * Si hay varias, vale la que tenga más respuestas: es una encuesta por familia, y
 * una segunda recién abierta (pasó con El Diamante el 2-dic-2026) no debe sumar
 * sus preguntas vacías ni bajar el porcentaje.
 */
export function avanceSocio(encuestas: Datos[]): Conteo | null {
  if (encuestas.length === 0) return null
  return encuestas.map((e) => contar(SOCIO, e))
    .reduce((a, b) => (b.respondidas > a.respondidas ? b : a))
}

/**
 * Biofísica de un predio: preguntas del predio + las de cada sitio vigente.
 * `null` si no hay evaluación. `sitios` = ids de las zonas que cuentan.
 */
export function avanceBio(evaluaciones: Datos[], sitios: string[]): Conteo | null {
  if (evaluaciones.length === 0) return null
  const predio: Datos = {}
  for (const k of ['seccion_1_data', 'seccion_2_data', 'seccion_6_data']) predio[k] = unir(evaluaciones.map((e) => e[k] as Datos))
  let c = contar(BIO_PREDIO, predio)
  const zonas = evaluaciones.flatMap((e) => (Array.isArray(e.zonas_data) ? e.zonas_data as Datos[] : []))
  for (const id of sitios) {
    const deEste = zonas.filter((z) => z?.zona_id === id)
    const d: Datos = {}
    for (const k of ['cobertura', 'suelo', 'logistica']) d[k] = unir(deEste.map((z) => z[k] as Datos))
    c = sumar(c, contar(BIO_SITIO, d))
  }
  return c
}
