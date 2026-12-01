import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { exigirSesion, PUEDE } from '@/lib/auth-api'
import { BUCKET_DIRECTIVO } from '@/lib/directivo'

/** GET /api/directivo/archivos/[id de la versión] — enlace de 10 minutos para verla. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const supabase = createServerSupabaseClient()
  const sesion = await exigirSesion(req, supabase, PUEDE.directivo)
  if (!sesion.ok) return sesion.respuesta

  const { id } = await params
  const { data: v } = await supabase.schema('ejecutivo').from('documento_versiones')
    .select('ruta').eq('id', id).maybeSingle()
  if (!v) return NextResponse.json({ error: 'Ese archivo no existe' }, { status: 404 })

  const { data, error } = await supabase.storage.from(BUCKET_DIRECTIVO).createSignedUrl(v.ruta, 600)
  if (error || !data) {
    console.error('GET /api/directivo/archivos/[id]', error)
    return NextResponse.json({ error: 'El archivo no está en el almacenamiento' }, { status: 404 })
  }
  return NextResponse.json({ url: data.signedUrl }, { headers: { 'Cache-Control': 'no-store' } })
}
