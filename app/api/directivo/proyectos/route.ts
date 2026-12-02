import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { exigirSesion, PUEDE } from '@/lib/auth-api'
import type { ProyectoResumen } from '@/lib/directivo'

/** Las tablas no existen todavía (falta migration_directivo_proyectos.sql). */
const faltaTabla = (e: { code?: string } | null) => !!e && ['PGRST205', '42P01'].includes(e.code ?? '')

/** GET /api/directivo/proyectos — los proyectos con sus conteos. */
export async function GET(req: NextRequest) {
  const supabase = createServerSupabaseClient()
  const sesion = await exigirSesion(req, supabase, PUEDE.proyectos)
  if (!sesion.ok) return sesion.respuesta

  const { data, error } = await supabase.schema('ejecutivo').from('proyectos')
    .select('slug, nombre, resumen, proyecto_puntos(estado, archivado), proyecto_documentos(archivado, documento_versiones(id))')
    .eq('archivado', false)
    .order('orden').order('nombre')
  if (faltaTabla(error)) return NextResponse.json({ proyectos: [], falta_migracion: true })
  if (error) {
    console.error('GET /api/directivo/proyectos', error)
    return NextResponse.json({ error: 'No se pudieron leer los proyectos' }, { status: 500 })
  }

  const proyectos: ProyectoResumen[] = (data ?? []).map((p) => {
    // El avance se cuenta solo sobre los puntos que tienen estado: los informativos no avanzan.
    const puntos = p.proyecto_puntos.filter((x) => !x.archivado && x.estado)
    const docs = p.proyecto_documentos.filter((d) => !d.archivado)
    return {
      slug: p.slug, nombre: p.nombre, resumen: p.resumen,
      puntos: puntos.length,
      listos: puntos.filter((x) => x.estado === 'listo').length,
      documentos: docs.length,
      sin_archivo: docs.filter((d) => d.documento_versiones.length === 0).length,
    }
  })
  return NextResponse.json({ proyectos })
}
