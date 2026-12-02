/**
 * PLAN DE RESTAURACIÓN (Programa de Siembra o Plantación – Áreas de Vida)
 * ───────────────────────────────────────────────────────────────────────
 * El plan NO se sube: se arma de la base con la plantilla de Corpoamazonia que
 * mandó Mónica Sarmiento el 1-dic-2026 («Plantilla_Programa_Siembra_Areas_de_Vida v3»).
 * Leyenda de la plantilla: blanco = sale del aplicativo, amarillo = manual o
 * depende del predio, azul = texto fijo.
 *
 * Aquí van los datos que manda la API (/api/directivo/ley-arbol/plan/[predioId])
 * y las reglas que convierten respuestas de campo en el texto del plan. Lo que
 * falta se muestra marcado, no se inventa: un plan incompleto sirve para ver
 * qué hay que ir a buscar.
 */

export type Datos = Record<string, unknown>

/** Densidad de la plantilla: 3 m × 3 m. */
export const DENSIDAD_HA = 1111
export const DISTANCIAMIENTO = '3 m × 3 m'

export interface SitioPlan {
  id: string
  /** Número del sitio en el predio (1, 2…), en el orden de la carga. */
  numero: number
  area_ha: number
  /** Centroide aproximado (promedio de vértices), WGS84. */
  lat: number | null
  lon: number | null
  /** Anillos exteriores [lon, lat] para dibujar el mapa. */
  anillos: [number, number][][]
  cobertura: Datos
  suelo: Datos
  logistica: Datos
}

export interface ClimaPlan {
  precip_anual_mm: number | null
  temp_media_c: number | null
  elevacion_m: number | null
  /** Meses con menos de 100 mm en el promedio 2016–2025. */
  meses_secos: number[]
}

export interface PlanPredio {
  generado: string
  predio: {
    id: string
    nombre: string
    departamento: string | null
    municipio: string | null
    vereda: string | null
    propietario: string | null
  }
  sitios: SitioPlan[]
  ha: number
  individuos: number
  /** seccion_1/2/6 de la evaluación biofísica, unidas. */
  bio: { s1: Datos; s2: Datos; s6: Datos } | null
  /** La encuesta socioeconómica con más respuestas. */
  socio: Datos | null
  contrato: { id: string; nombre: string; fecha: string } | null
  clima: ClimaPlan | null
}

export const individuosDe = (ha: number) => Math.round(ha * DENSIDAD_HA)

/**
 * Áreas de Vida adoptadas por decreto municipal. Solo está Florencia (la de la
 * plantilla); cada municipio nuevo se agrega aquí con su decreto. Las hectáreas
 * por vereda salen del anexo del decreto: si no están, el plan las marca.
 */
export const DECRETOS_AREAS_VIDA: Record<string, { decreto: string; alcaldia: string; ha_vereda?: Record<string, number> }> = {
  florencia: {
    decreto: 'Decreto 1000-22 No. 00341 del 5 de octubre de 2026',
    alcaldia: 'la Alcaldía de Florencia',
    ha_vereda: { 'buenos aires': 1081.52 },
  },
}

export const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Toma la primera respuesta no vacía de un campo entre los sitios. */
export function deSitios(sitios: SitioPlan[], bloque: 'cobertura' | 'suelo' | 'logistica', campo: string): unknown[] {
  return sitios.map((s) => s[bloque]?.[campo]).filter((v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0))
}

/** Texto legible de una respuesta: listas con comas, sí/no, números. */
export function texto(v: unknown): string {
  if (v === true) return 'Sí'
  if (v === false) return 'No'
  if (Array.isArray(v)) return v.map(texto).join(', ')
  if (typeof v === 'number') return v.toLocaleString('es-CO')
  return String(v ?? '').trim()
}

/** Las respuestas distintas de todos los sitios, en una línea. */
export function unicas(vals: unknown[]): string | null {
  const t = [...new Set(vals.map(texto).filter(Boolean))]
  return t.length ? t.join('; ') : null
}

/**
 * Enfoque de restauración según la regeneración natural de los sitios: si en
 * alguno es abundante, enriquecimiento; si no, restauración activa con
 * plantación mixta (lo de la plantilla). Regla propuesta, por confirmar con Mónica.
 */
export function enfoque(sitios: SitioPlan[]): { enfoque: string; arreglo: string; base: string | null } | null {
  const reg = deSitios(sitios, 'cobertura', 'regeneracion_natural').map(texto)
  if (reg.length === 0) return null
  if (reg.some((r) => /abundante/i.test(r))) {
    return { enfoque: 'restauración asistida, mediante enriquecimiento', arreglo: 'Enriquecimiento', base: `regeneración natural ${unicas(reg)?.toLowerCase()}` }
  }
  return { enfoque: 'restauración activa, mediante la siembra de plantación mixta', arreglo: 'Plantación mixta', base: `regeneración natural ${unicas(reg)?.toLowerCase()}` }
}

/** Parcelas de monitoreo: polígonos de hasta 3 ha, mínimo 3 por polígono. Los más grandes quedan por definir. */
export function parcelas(sitios: SitioPlan[]): { n: number; grandes: number } {
  const chicos = sitios.filter((s) => s.area_ha <= 3).length
  return { n: chicos * 3, grandes: sitios.length - chicos }
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const nombreMes = (m: number) => MESES[m - 1] ?? String(m)
