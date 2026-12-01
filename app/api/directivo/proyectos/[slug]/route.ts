import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { exigirSesion, PUEDE } from '@/lib/auth-api'
import type { ProyectoCompleto } from '@/lib/directivo'

/** GET /api/directivo/proyectos/[slug] — el proyecto entero, sin lo archivado. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const supabase = createServerSupabaseClient()
  const sesion = await exigirSesion(req, supabase, PUEDE.directivo)
  if (!sesion.ok) return sesion.respuesta

  const { slug } = await params
  const db = supabase.schema('ejecutivo')
  const { data: proyecto, error } = await db.from('proyectos')
    .select('id, slug, nombre, resumen').eq('slug', slug).eq('archivado', false).maybeSingle()
  if (error) {
    console.error('GET /api/directivo/proyectos/[slug]', error)
    return NextResponse.json({ error: 'No se pudo leer el proyecto' }, { status: 500 })
  }
  if (!proyecto) return NextResponse.json({ error: 'Ese proyecto no existe' }, { status: 404 })

  const [puntos, documentos] = await Promise.all([
    db.from('proyecto_puntos')
      .select('id, seccion, orden, titulo, detalle, estado, responsable, punto_observaciones(id, texto, autor, fecha, fuente, archivada, created_at), punto_documentos(documento_id, parte)')
      .eq('proyecto_id', proyecto.id).eq('archivado', false).order('orden').order('created_at'),
    db.from('proyecto_documentos')
      .select('id, tipo, nombre, descripcion, fecha_documento, fuente_url, documento_versiones(id, nombre, tamano, created_at)')
      .eq('proyecto_id', proyecto.id).eq('archivado', false).order('orden').order('nombre'),
  ])
  const fallo = puntos.error ?? documentos.error
  if (fallo) {
    console.error('GET /api/directivo/proyectos/[slug]', fallo)
    return NextResponse.json({ error: 'No se pudo leer el proyecto' }, { status: 500 })
  }

  const vigentes = new Set((documentos.data ?? []).map((d) => d.id))
  const respuesta: ProyectoCompleto = {
    ...proyecto,
    puntos: (puntos.data ?? []).map(({ punto_observaciones, punto_documentos, ...p }) => ({
      ...p,
      observaciones: punto_observaciones
        .filter((o) => !o.archivada)
        .sort((a, b) => (a.fecha ?? a.created_at).localeCompare(b.fecha ?? b.created_at))
        .map(({ id, texto, autor, fecha, fuente }) => ({ id, texto, autor, fecha, fuente })),
      documentos: punto_documentos
        .filter((d) => vigentes.has(d.documento_id))
        .map((d) => ({ id: d.documento_id, parte: d.parte })),
    })),
    documentos: (documentos.data ?? []).map(({ documento_versiones, ...d }) => ({
      ...d,
      versiones: [...documento_versiones].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    })),
  }
  return NextResponse.json(respuesta)
}
