import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { exigirSesion, PUEDE } from '@/lib/auth-api'
import { avanceBio, avanceSocio } from '@/lib/avance-encuestas'
import { PRIORIZADOS_EXCEL, type DetalleAnalisis, type FilaLeyArbol, type Producto, type Semaforo, type TipoProducto } from '@/lib/ley-arbol-avance'

const LEY = 'ley_arbol'
type Fila = Record<string, unknown>

/** La tabla de productos no existe todavía (falta migration_productos_predio.sql). */
const faltaTabla = (e: { code?: string } | null) => !!e && ['PGRST205', '42P01'].includes(e.code ?? '')

/** Lee una tabla entera, de 1.000 en 1.000 y en orden fijo (sin orden, las páginas pueden repetirse). */
async function todo(consulta: (desde: number, hasta: number) => PromiseLike<{ data: Fila[] | null; error: { code?: string; message: string } | null }>) {
  const filas: Fila[] = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await consulta(desde, desde + 999)
    if (error) throw error
    filas.push(...(data ?? []))
    if (!data || data.length < 1000) return filas
  }
}

const agrupar = (filas: Fila[], llave = 'predio_id') => {
  const m = new Map<string, Fila[]>()
  for (const f of filas) {
    const k = f[llave] as string | null
    if (!k) continue
    if (!m.has(k)) m.set(k, [])
    m.get(k)!.push(f)
  }
  return m
}

const DOCUMENTOS: [string, string][] = [
  ['cedula_url', 'cédula'],
  ['certificado_tradicion_url', 'certificado de tradición'],
  ['recibo_predial_url', 'recibo predial'],
  ['manifestacion_url', 'manifestación de interés'],
]

/** Las banderas que jurídica marcó en el análisis, en palabras. */
function detalleAnalisis(aj: Fila): DetalleAnalisis {
  const banderas: string[] = []
  const conDesc = (campo: string, nombre: string) => {
    if (aj[campo] === true) banderas.push(aj[`${campo}_desc`] ? `${nombre}: ${String(aj[`${campo}_desc`])}` : nombre)
  }
  if (aj.falsa_tradicion === true) banderas.push('Falsa tradición')
  conDesc('procesos_judiciales', 'Procesos judiciales')
  conDesc('medidas_cautelares', 'Medidas cautelares')
  conDesc('liquidaciones', 'Liquidaciones')
  conDesc('sucesiones', 'Sucesiones')
  for (const [campo, entidad] of [['concepto_ant', 'ANT'], ['concepto_urt', 'URT'], ['concepto_pnn', 'PNN']]) {
    if (aj[campo]) banderas.push(`Concepto ${entidad}: ${String(aj[campo])}`)
  }
  const obs = typeof aj.observaciones === 'string' ? aj.observaciones.trim() : ''
  return { observaciones: obs || null, banderas, fecha: (aj.updated_at as string) ?? null }
}

/**
 * GET /api/directivo/ley-arbol — una fila por predio de Ley del Árbol, todo
 * calculado de la base (encuestas de campo, sitios del SIG y jurídica).
 */
export async function GET(req: NextRequest) {
  const supabase = createServerSupabaseClient()
  const sesion = await exigirSesion(req, supabase, PUEDE.directivo)
  if (!sesion.ok) return sesion.respuesta

  const core = supabase.schema('core'), geo = supabase.schema('geo')
  const siembra = supabase.schema('siembra'), juridica = supabase.schema('juridica')

  try {
    const [predios, zonas, revisiones] = await Promise.all([
      todo((a, b) => core.from('predios').select('id, nombre_predio, municipio, vereda, tipo_proyecto, aliado_id').order('id').range(a, b)),
      todo((a, b) => geo.from('zonas')
        .select('id, predio_id, estado, vigente, area_ha, proyecto:propiedades->>proyecto')
        .eq('tipo', 'restauracion').order('id').range(a, b)),
      todo((a, b) => geo.from('zona_revision').select('zona_id, predio_id, proyecto, created_at').order('id').range(a, b)),
    ])

    // El proyecto de cada sitio: el que le dio campo en su última revisión, o el de la carga.
    const proyectoSitio = new Map<string, string>()
    for (const z of zonas) if (z.proyecto) proyectoSitio.set(z.id as string, z.proyecto as string)
    for (const r of [...revisiones].sort((x, y) => String(x.created_at).localeCompare(String(y.created_at)))) {
      if (r.zona_id && r.proyecto) proyectoSitio.set(r.zona_id as string, r.proyecto as string)
    }

    const ids = new Set<string>()
    for (const p of predios) if (p.tipo_proyecto === LEY) ids.add(p.id as string)
    for (const z of zonas) if (proyectoSitio.get(z.id as string) === LEY) ids.add(z.predio_id as string)
    for (const r of revisiones) if (r.proyecto === LEY && r.predio_id) ids.add(r.predio_id as string)
    // Los del Excel entran aunque la base todavía no los tenga como Ley del Árbol.
    const existe = new Set(predios.map((p) => p.id as string))
    for (const id of PRIORIZADOS_EXCEL) if (existe.has(id)) ids.add(id)
    const lista = [...ids]
    if (lista.length === 0) return NextResponse.json({ filas: [], falta_migracion: false })

    // Las listas de ids van por partes: la URL de PostgREST tiene tope.
    const porPartes = async (consulta: (parte: string[]) => PromiseLike<{ data: Fila[] | null; error: { code?: string; message: string } | null }>) => {
      const filas: Fila[] = []
      for (let i = 0; i < lista.length; i += 80) {
        const { data, error } = await consulta(lista.slice(i, i + 80))
        if (error) throw error
        filas.push(...(data ?? []))
      }
      return filas
    }

    const aliadoIds = [...new Set(predios.filter((p) => ids.has(p.id as string)).map((p) => p.aliado_id as string).filter(Boolean))]
    const [aliados, expedientes, familias, evaluaciones, dd, analisis, alertas] = await Promise.all([
      aliadoIds.length
        ? core.from('aliados').select('id, nombre_completo').in('id', aliadoIds).then(({ data, error }) => { if (error) throw error; return (data ?? []) as Fila[] })
        : Promise.resolve([] as Fila[]),
      porPartes((p) => core.from('expedientes').select('predio_id, estado').in('predio_id', p)),
      porPartes((p) => siembra.from('familias')
        .select('predio_id, sec_general, sec_vivienda, sec_familia, sec_economia, sec_ganaderia, sec_tecnologia, sec_bosque')
        .in('predio_id', p).is('deleted_at', null)),
      porPartes((p) => siembra.from('evaluaciones_campo')
        .select('predio_id, seccion_1_data, seccion_2_data, seccion_6_data, zonas_data, updated_at')
        .in('predio_id', p)),
      porPartes((p) => juridica.from('debida_diligencia')
        .select('predio_id, estado, cedula_url, certificado_tradicion_url, recibo_predial_url, manifestacion_url, updated_at')
        .in('predio_id', p)),
      porPartes((p) => juridica.from('analisis_juridico')
        .select('predio_id, semaforo, observaciones, falsa_tradicion, procesos_judiciales, procesos_judiciales_desc, medidas_cautelares, medidas_cautelares_desc, liquidaciones, liquidaciones_desc, sucesiones, sucesiones_desc, concepto_ant, concepto_urt, concepto_pnn, updated_at')
        .in('predio_id', p)),
      porPartes((p) => juridica.from('alertas').select('predio_id, titulo').eq('estado', 'abierta').in('predio_id', p)),
    ])

    // Productos: si falta la migración, la tabla sale igual, sin botones de descarga.
    let faltaMigracion = false
    const productos = new Map<string, Producto>()
    {
      const { data, error } = await supabase.schema('ejecutivo').from('predio_productos')
        .select('id, predio_id, tipo, nombre, created_at').order('created_at', { ascending: false })
      if (faltaTabla(error)) faltaMigracion = true
      else if (error) throw error
      // La vigente es la más reciente: la primera que aparece de cada predio y tipo.
      for (const p of data ?? []) {
        const k = `${p.predio_id}:${p.tipo}`
        if (!productos.has(k)) productos.set(k, { id: p.id, nombre: p.nombre, fecha: p.created_at })
      }
    }

    const nombreAliado = new Map(aliados.map((a) => [a.id as string, a.nombre_completo as string]))
    const famPor = agrupar(familias), evPor = agrupar(evaluaciones), ddPor = agrupar(dd)
    const ajPor = agrupar(analisis), alPor = agrupar(alertas), exPor = agrupar(expedientes)
    const zonasPor = agrupar(zonas)
    const ultimo = (f: Fila[] | undefined) =>
      f?.length ? [...f].sort((x, y) => String(y.updated_at).localeCompare(String(x.updated_at)))[0] : null

    const filas: FilaLeyArbol[] = predios.filter((p) => ids.has(p.id as string)).map((p) => {
      const id = p.id as string
      // Sitios que cuentan: restauración vigente, validada en campo o definitiva, y de
      // Ley del Árbol (o sin proyecto anotado). Los de otro proyecto no suman aquí.
      const sitios = (zonasPor.get(id) ?? []).filter((z) =>
        z.vigente !== false && ['validada', 'definitiva'].includes(z.estado as string) &&
        (proyectoSitio.get(z.id as string) ?? LEY) === LEY)
      const ha = sitios.reduce((s, z) => s + (Number(z.area_ha) || 0), 0)

      const d = ultimo(ddPor.get(id))
      const faltan = d ? DOCUMENTOS.filter(([c]) => !d[c]).map(([, n]) => n) : DOCUMENTOS.map(([, n]) => n)
      const aj = ultimo(ajPor.get(id))
      const semaforo = (aj?.semaforo as Semaforo | null) ?? null
      const rechazado = (exPor.get(id) ?? []).some((e) => e.estado === 'rechazado') || d?.estado === 'rechazado'

      // Comentarios: lo mismo que jurídica tiene abierto sobre el predio.
      const comentarios: string[] = []
      if (rechazado) comentarios.push('Expediente rechazado.')
      if (!d) comentarios.push('Jurídica no ha abierto la ficha.')
      else if (faltan.length) comentarios.push(`Falta ${faltan.join(', ')}.`)
      if (semaforo === 'rojo' || semaforo === 'naranja' || semaforo === 'amarillo') comentarios.push(`Concepto jurídico en ${semaforo}.`)
      for (const a of alPor.get(id) ?? []) comentarios.push(`${a.titulo as string}.`)

      return {
        predio_id: id,
        predio: (p.nombre_predio as string) || 'Sin nombre',
        propietario: nombreAliado.get(p.aliado_id as string) ?? null,
        orden_excel: PRIORIZADOS_EXCEL.includes(id) ? PRIORIZADOS_EXCEL.indexOf(id) + 1 : null,
        municipio: (p.municipio as string) ?? null,
        vereda: (p.vereda as string) ?? null,
        rechazado,
        socio: avanceSocio(famPor.get(id) ?? []),
        bio: avanceBio(evPor.get(id) ?? [], sitios.map((z) => z.id as string)),
        sitios: sitios.length,
        ha: Math.round(ha * 100) / 100,
        docs_completos: !!d && faltan.length === 0,
        docs_faltan: d ? faltan : ['la ficha de jurídica (no está abierta)'],
        analisis: semaforo,
        analisis_detalle: aj ? detalleAnalisis(aj) : null,
        comentarios,
        contrato: productos.get(`${id}:contrato` satisfies `${string}:${TipoProducto}`) ?? null,
        plan: productos.get(`${id}:plan` satisfies `${string}:${TipoProducto}`) ?? null,
      }
    })

    filas.sort((a, b) => Number(a.rechazado) - Number(b.rechazado) ||
      (a.municipio ?? '').localeCompare(b.municipio ?? '', 'es') || a.predio.localeCompare(b.predio, 'es'))
    return NextResponse.json({ filas, falta_migracion: faltaMigracion }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('GET /api/directivo/ley-arbol', e)
    return NextResponse.json({ error: 'No se pudo calcular el avance de Ley del Árbol.' }, { status: 500 })
  }
}
