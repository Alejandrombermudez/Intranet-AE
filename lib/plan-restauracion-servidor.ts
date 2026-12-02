import type { SupabaseClient } from '@supabase/supabase-js'
import { contar, SOCIO, unir } from '@/lib/avance-encuestas'
import { consultarCeldasCache } from '@/lib/clima-abierto'
import { individuosDe, type ClimaPlan, type Datos, type PlanPredio, type SitioPlan } from '@/lib/plan-restauracion'

const LEY = 'ley_arbol'

type Geometria = { type: string; coordinates: unknown } | null

/** Los anillos exteriores de un Polygon o MultiPolygon. */
function anillos(g: Geometria): [number, number][][] {
  if (!g) return []
  if (g.type === 'Polygon') return [(g.coordinates as [number, number][][])[0]]
  if (g.type === 'MultiPolygon') return (g.coordinates as [number, number][][][]).map((p) => p[0])
  return []
}

/** Clima del centro del predio: promedio 2016–2025 de Open-Meteo (caché de 3 días). */
async function climaDe(lat: number, lon: number, consultar: typeof consultarCeldasCache): Promise<ClimaPlan | null> {
  try {
    // Redondeado a 0,02° como en fenología: puntos cercanos comparten consulta.
    const id = `${(Math.round(lat / 0.02) * 0.02).toFixed(2)},${(Math.round(lon / 0.02) * 0.02).toFixed(2)}`
    const { celdas, celdaDePunto } = await consultar([id])
    const c = celdas.find((x) => x.id === celdaDePunto[id])
    if (!c) return null
    const p = c.normal.map((m) => m.precip_mm).filter((v): v is number => v !== null)
    const t = c.normal.map((m) => m.temp_c).filter((v): v is number => v !== null)
    return {
      precip_anual_mm: p.length === 12 ? Math.round(p.reduce((a, b) => a + b, 0)) : null,
      temp_media_c: t.length ? Math.round((t.reduce((a, b) => a + b, 0) / t.length) * 10) / 10 : null,
      elevacion_m: c.elevacion !== null ? Math.round(c.elevacion) : null,
      meses_secos: c.normal.filter((m) => m.precip_mm !== null && m.precip_mm < 100).map((m) => m.mes),
    }
  } catch (e) {
    console.error('plan: clima', e)
    return null
  }
}

/**
 * Arma el plan de restauración de un predio con lo que la base tiene hoy.
 * Solo en el servidor (service_role). Lo usa /api/directivo/ley-arbol/plan/[predioId].
 * `consultar` = la consulta de clima (con caché en Next; se puede cambiar para probar fuera).
 */
export async function armarPlan(supabase: SupabaseClient, predioId: string, consultar: typeof consultarCeldasCache = consultarCeldasCache): Promise<PlanPredio | null> {
  const core = supabase.schema('core'), geo = supabase.schema('geo'), siembra = supabase.schema('siembra')
  const { data: predio, error: ep } = await core.from('predios')
    .select('id, nombre_predio, departamento, municipio, vereda, aliado_id').eq('id', predioId).maybeSingle()
  if (ep) throw ep
  if (!predio) return null

  const [aliado, zonas, revisiones, evaluaciones, familias, contrato] = await Promise.all([
    predio.aliado_id
      ? core.from('aliados').select('nombre_completo').eq('id', predio.aliado_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    geo.from('zonas').select('id, estado, vigente, area_ha, geom, created_at, proyecto:propiedades->>proyecto')
      .eq('predio_id', predioId).eq('tipo', 'restauracion').order('created_at'),
    geo.from('zona_revision').select('zona_id, proyecto, created_at').eq('predio_id', predioId).order('created_at'),
    siembra.from('evaluaciones_campo').select('seccion_1_data, seccion_2_data, seccion_6_data, zonas_data, updated_at')
      .eq('predio_id', predioId).order('updated_at', { ascending: false }),
    siembra.from('familias')
      .select('sec_general, sec_vivienda, sec_familia, sec_economia, sec_ganaderia, sec_tecnologia, sec_bosque')
      .eq('predio_id', predioId).is('deleted_at', null),
    supabase.schema('ejecutivo').from('predio_productos').select('id, nombre, created_at')
      .eq('predio_id', predioId).eq('tipo', 'contrato').order('created_at', { ascending: false }).limit(1),
  ])
  for (const r of [aliado, zonas, revisiones, evaluaciones, familias]) if (r.error) throw r.error

  // Mismos sitios que cuentan en la tabla de Directivo.
  const proyecto = new Map<string, string>()
  for (const z of zonas.data ?? []) if (z.proyecto) proyecto.set(z.id, z.proyecto as string)
  for (const r of revisiones.data ?? []) if (r.zona_id && r.proyecto) proyecto.set(r.zona_id, r.proyecto)
  const vigentes = (zonas.data ?? []).filter((z) => z.vigente !== false &&
    ['validada', 'definitiva'].includes(z.estado) && (proyecto.get(z.id) ?? LEY) === LEY)

  const evals = (evaluaciones.data ?? []) as Datos[]
  const zonasCampo = evals.flatMap((e) => (Array.isArray(e.zonas_data) ? e.zonas_data as Datos[] : []))
  const sitios: SitioPlan[] = vigentes.map((z, i) => {
    const a = anillos(z.geom as Geometria)
    const pts = a.flat()
    const deEste = zonasCampo.filter((d) => d?.zona_id === z.id)
    return {
      id: z.id,
      numero: i + 1,
      area_ha: Math.round((Number(z.area_ha) || 0) * 100) / 100,
      lat: pts.length ? pts.reduce((s, p) => s + p[1], 0) / pts.length : null,
      lon: pts.length ? pts.reduce((s, p) => s + p[0], 0) / pts.length : null,
      anillos: a,
      cobertura: unir(deEste.map((d) => d.cobertura as Datos)),
      suelo: unir(deEste.map((d) => d.suelo as Datos)),
      logistica: unir(deEste.map((d) => d.logistica as Datos)),
    }
  })
  const ha = Math.round(sitios.reduce((s, x) => s + x.area_ha, 0) * 100) / 100

  // La encuesta socioeconómica con más respuestas (como en la tabla).
  const socio = ((familias.data ?? []) as Datos[])
    .map((f) => ({ f, n: contar(SOCIO, f).respondidas }))
    .sort((a, b) => b.n - a.n)[0]?.f ?? null

  const conCoord = sitios.filter((s) => s.lat !== null && s.lon !== null)
  const clima = conCoord.length
    ? await climaDe(conCoord.reduce((s, x) => s + x.lat!, 0) / conCoord.length, conCoord.reduce((s, x) => s + x.lon!, 0) / conCoord.length, consultar)
    : null

  const c = contrato.error ? null : contrato.data?.[0]
  const plan: PlanPredio = {
    generado: new Date().toISOString(),
    predio: {
      id: predio.id,
      nombre: predio.nombre_predio || 'Sin nombre',
      departamento: predio.departamento ?? null,
      municipio: predio.municipio ?? null,
      vereda: predio.vereda ?? null,
      propietario: (aliado.data as { nombre_completo: string } | null)?.nombre_completo ?? null,
    },
    sitios,
    ha,
    individuos: individuosDe(ha),
    bio: evals.length ? {
      s1: unir(evals.map((e) => e.seccion_1_data as Datos)),
      s2: unir(evals.map((e) => e.seccion_2_data as Datos)),
      s6: unir(evals.map((e) => e.seccion_6_data as Datos)),
    } : null,
    socio,
    contrato: c ? { id: c.id, nombre: c.nombre, fecha: c.created_at } : null,
    clima,
  }
  return plan
}
