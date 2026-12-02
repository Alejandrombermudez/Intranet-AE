import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { exigirSesion, PUEDE } from '@/lib/auth-api'
import { BUCKET_PRODUCTOS, MAXIMO_PRODUCTO, mimeProducto } from '@/lib/ley-arbol-avance'

const error = (status: number, mensaje: string) => NextResponse.json({ error: mensaje }, { status })
const uuid = z.string().uuid()
const faltaTabla = (e: { code?: string } | null) => !!e && ['PGRST205', '42P01'].includes(e.code ?? '')

/**
 * GET /api/directivo/ley-arbol/archivos?id=<archivo> — enlace de 10 minutos para descargarlo.
 * GET /api/directivo/ley-arbol/archivos?predio=<predio> — las versiones del contrato de ese predio.
 */
export async function GET(req: NextRequest) {
  const supabase = createServerSupabaseClient()
  const sesion = await exigirSesion(req, supabase, PUEDE.verContratoLA)
  if (!sesion.ok) return sesion.respuesta
  const db = supabase.schema('ejecutivo').from('predio_productos')

  const predio = req.nextUrl.searchParams.get('predio')
  if (predio !== null) {
    if (!uuid.safeParse(predio).success) return error(400, 'Falta el predio.')
    const { data, error: e } = await db.select('id, nombre, created_at, created_by')
      .eq('predio_id', predio).eq('tipo', 'contrato').order('created_at', { ascending: false })
    if (faltaTabla(e)) return NextResponse.json({ versiones: [], falta_migracion: true })
    if (e) {
      console.error('GET /api/directivo/ley-arbol/archivos?predio', e)
      return error(500, 'No se pudo leer el contrato.')
    }
    return NextResponse.json({ versiones: data ?? [], falta_migracion: false }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const id = uuid.safeParse(req.nextUrl.searchParams.get('id'))
  if (!id.success) return error(400, 'Falta el archivo.')
  const { data: p } = await db.select('ruta, nombre').eq('id', id.data).maybeSingle()
  if (!p) return error(404, 'Ese archivo no existe.')

  const { data, error: e } = await supabase.storage.from(BUCKET_PRODUCTOS).createSignedUrl(p.ruta, 600, { download: p.nombre })
  if (e || !data) {
    console.error('GET /api/directivo/ley-arbol/archivos', e)
    return error(404, 'El archivo no está en el almacenamiento.')
  }
  return NextResponse.json({ url: data.signedUrl }, { headers: { 'Cache-Control': 'no-store' } })
}

const Accion = z.discriminatedUnion('accion', [
  z.object({
    accion: z.literal('preparar'), predio_id: uuid,
    nombre: z.string().trim().min(1).max(240),
    tamano: z.number().int().positive().max(MAXIMO_PRODUCTO, 'El archivo pesa más de 50 MB.'),
  }),
  z.object({
    accion: z.literal('confirmar'), predio_id: uuid,
    ruta: z.string().max(400), nombre: z.string().trim().min(1).max(240),
  }),
])

/**
 * POST /api/directivo/ley-arbol/archivos — Jurídica carga el contrato Ley del
 * Árbol firmado con el propietario. El navegador sube directo al bucket privado
 * (Vercel no recibe más de 4,5 MB) y después confirma; solo entonces cuenta.
 * Nada se reemplaza: cada carga es una versión nueva.
 *
 * El Plan de Restauración no se sube: se va a generar de la base con la
 * plantilla de Corpoamazonia.
 */
export async function POST(req: NextRequest) {
  const supabase = createServerSupabaseClient()
  const sesion = await exigirSesion(req, supabase, PUEDE.cargarContratoLA)
  if (!sesion.ok) return sesion.respuesta

  const leido = Accion.safeParse(await req.json().catch(() => null))
  if (!leido.success) return error(400, `Revisa los datos: ${leido.error.issues[0]?.message ?? 'no son válidos'}`)
  const a = leido.data
  if (!mimeProducto(a.nombre)) return error(400, 'Sube el contrato en PDF o Word (.docx).')
  const carpeta = `productos/${a.predio_id}/contrato`

  if (a.accion === 'preparar') {
    const { data: predio } = await supabase.schema('core').from('predios').select('id').eq('id', a.predio_id).maybeSingle()
    if (!predio) return error(404, 'Ese predio no existe.')
    const ext = a.nombre.slice(a.nombre.lastIndexOf('.')).toLowerCase()
    const ruta = `${carpeta}/${crypto.randomUUID()}${ext}`
    const r = await supabase.storage.from(BUCKET_PRODUCTOS).createSignedUploadUrl(ruta)
    if (r.error) {
      console.error('POST /api/directivo/ley-arbol/archivos (preparar)', r.error)
      return error(500, 'No se pudo preparar la subida.')
    }
    return NextResponse.json({ ruta, token: r.data.token, mime: mimeProducto(a.nombre) })
  }

  // La ruta tiene que ser una de las que entrega «preparar» para ESTE predio.
  const archivo = a.ruta.startsWith(`${carpeta}/`) ? a.ruta.slice(carpeta.length + 1) : ''
  if (!/^[0-9a-f-]{36}\.(pdf|docx)$/.test(archivo)) return error(400, 'La ruta del archivo no es válida.')
  const info = await supabase.storage.from(BUCKET_PRODUCTOS).info(a.ruta)
  if (info.error || !info.data) return error(400, 'El archivo no alcanzó a subir. Intenta de nuevo.')
  const r = await supabase.schema('ejecutivo').from('predio_productos').insert({
    predio_id: a.predio_id, tipo: 'contrato', ruta: a.ruta, nombre: a.nombre,
    tamano: info.data.size ?? null, created_by: sesion.perfil.email,
  }).select('id').single()
  if (r.error) {
    console.error('POST /api/directivo/ley-arbol/archivos (confirmar)', r.error)
    return error(500, 'El archivo subió, pero no se pudo registrar. Intenta de nuevo.')
  }
  return NextResponse.json(r.data, { status: 201 })
}
