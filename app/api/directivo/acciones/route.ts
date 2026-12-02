import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { exigirSesion, PUEDE } from '@/lib/auth-api'
import {
  BUCKET_DIRECTIVO, IDS_ESTADO, IDS_TIPO, SECCIONES_PUNTOS, TAMANO_MAXIMO, tipoDeArchivo,
} from '@/lib/directivo'

const id = z.uuid()
const texto = (max: number) => z.string().trim().min(1).max(max)
/** Un campo vacío del formulario se guarda como NULL, no como ''. */
const opcional = (max: number) =>
  z.string().trim().max(max).nullish().transform((v) => v || null)
const fecha = z.union([z.iso.date(), z.literal('')]).nullish().transform((v) => v || null)
const enlace = z.union([z.url({ protocol: /^https$/ }), z.literal('')]).nullish().transform((v) => v || null)

const Accion = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('crear_proyecto'), nombre: texto(120), resumen: opcional(600) }),
  z.object({
    accion: z.literal('guardar_punto'),
    id: id.nullish(), proyecto_id: id,
    seccion: z.enum(SECCIONES_PUNTOS),
    titulo: texto(240), detalle: opcional(4000),
    estado: z.enum(IDS_ESTADO).nullish().transform((v) => v ?? null),
    responsable: opcional(200),
  }),
  z.object({ accion: z.literal('archivar_punto'), id }),
  z.object({ accion: z.literal('mover_punto'), id, hacia: z.enum(['arriba', 'abajo']) }),
  z.object({
    accion: z.literal('crear_observacion'), punto_id: id,
    texto: texto(2000), autor: opcional(120), fecha, fuente: opcional(300),
  }),
  z.object({ accion: z.literal('archivar_observacion'), id }),
  z.object({
    accion: z.literal('guardar_documento'),
    id: id.nullish(), proyecto_id: id,
    tipo: z.enum(IDS_TIPO), nombre: texto(240), descripcion: opcional(1000),
    fecha_documento: fecha, fuente_url: enlace,
  }),
  z.object({ accion: z.literal('archivar_documento'), id }),
  z.object({ accion: z.literal('vincular'), punto_id: id, documento_id: id, parte: opcional(200) }),
  z.object({ accion: z.literal('desvincular'), punto_id: id, documento_id: id }),
  z.object({
    accion: z.literal('preparar_archivo'), documento_id: id,
    nombre: texto(240), tamano: z.number().int().positive().max(TAMANO_MAXIMO, 'El archivo pesa más de 50 MB.'),
  }),
  z.object({ accion: z.literal('confirmar_archivo'), documento_id: id, ruta: texto(400), nombre: texto(240) }),
])

const error = (status: number, mensaje: string) => NextResponse.json({ error: mensaje }, { status })

const aSlug = (nombre: string) =>
  nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/**
 * POST /api/directivo/acciones — todo lo que se puede cambiar del panel.
 * Nada se borra: los puntos, las observaciones y los documentos se archivan, y
 * cada archivo que se sube es una versión nueva. Lo único que se quita es el
 * vínculo entre un punto y un documento.
 */
export async function POST(req: NextRequest) {
  const supabase = createServerSupabaseClient()
  const sesion = await exigirSesion(req, supabase, PUEDE.proyectos)
  if (!sesion.ok) return sesion.respuesta
  const email = sesion.perfil.email

  const leido = Accion.safeParse(await req.json().catch(() => null))
  if (!leido.success) return error(400, `Revisa los datos: ${leido.error.issues[0]?.message ?? 'no son válidos'}`)
  const a = leido.data
  const db = supabase.schema('ejecutivo')
  const ahora = new Date().toISOString()

  const fallo = (e: unknown) => {
    console.error(`POST /api/directivo/acciones (${a.accion})`, e)
    return error(500, 'No se pudo guardar. Intenta de nuevo.')
  }
  /** Un update que no toca ninguna fila no es un éxito. */
  const cambiar = async (tabla: string, idFila: string, valores: Record<string, unknown>) => {
    const r = await db.from(tabla).update(valores).eq('id', idFila).select('id')
    if (r.error) return fallo(r.error)
    if (!r.data?.length) return error(404, 'Eso ya no existe. Recarga la página.')
    return NextResponse.json({ id: idFila })
  }

  switch (a.accion) {
    case 'crear_proyecto': {
      const slug = aSlug(a.nombre)
      if (!slug) return error(400, 'El nombre necesita letras o números.')
      const r = await db.from('proyectos')
        .insert({ slug, nombre: a.nombre, resumen: a.resumen, created_by: email })
        .select('slug').single()
      if (r.error?.code === '23505') return error(409, 'Ya hay un proyecto con ese nombre.')
      return r.error ? fallo(r.error) : NextResponse.json(r.data, { status: 201 })
    }

    case 'guardar_punto': {
      const valores = {
        titulo: a.titulo, detalle: a.detalle, estado: a.estado, responsable: a.responsable,
        updated_at: ahora, updated_by: email,
      }
      if (a.id) return cambiar('proyecto_puntos', a.id, valores)
      const ultimo = await db.from('proyecto_puntos').select('orden')
        .eq('proyecto_id', a.proyecto_id).eq('seccion', a.seccion)
        .order('orden', { ascending: false }).limit(1).maybeSingle()
      if (ultimo.error) return fallo(ultimo.error)
      const r = await db.from('proyecto_puntos').insert({
        ...valores, proyecto_id: a.proyecto_id, seccion: a.seccion,
        orden: (ultimo.data?.orden ?? 0) + 1, created_by: email,
      }).select('id').single()
      return r.error ? fallo(r.error) : NextResponse.json(r.data, { status: 201 })
    }

    case 'archivar_punto':
      return cambiar('proyecto_puntos', a.id, { archivado: true, updated_at: ahora, updated_by: email })

    case 'mover_punto': {
      const punto = await db.from('proyecto_puntos').select('proyecto_id, seccion').eq('id', a.id).maybeSingle()
      if (punto.error) return fallo(punto.error)
      if (!punto.data) return error(404, 'Ese punto ya no existe. Recarga la página.')
      const lista = await db.from('proyecto_puntos').select('id, orden')
        .eq('proyecto_id', punto.data.proyecto_id).eq('seccion', punto.data.seccion).eq('archivado', false)
        .order('orden').order('created_at')
      if (lista.error) return fallo(lista.error)
      const ids = lista.data.map((p) => p.id as string)
      const i = ids.indexOf(a.id)
      const j = a.hacia === 'arriba' ? i - 1 : i + 1
      if (i < 0 || j < 0 || j >= ids.length) return NextResponse.json({ id: a.id })
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
      // Se renumera la sección completa: intercambiar dos «orden» iguales no movería nada.
      const cambios = await Promise.all(ids.map((pid, n) =>
        lista.data.find((p) => p.id === pid)?.orden === n + 1
          ? null
          : db.from('proyecto_puntos').update({ orden: n + 1 }).eq('id', pid)))
      const malo = cambios.find((c) => c?.error)
      return malo ? fallo(malo.error) : NextResponse.json({ id: a.id })
    }

    case 'crear_observacion': {
      const r = await db.from('punto_observaciones').insert({
        punto_id: a.punto_id, texto: a.texto, autor: a.autor, fecha: a.fecha, fuente: a.fuente, created_by: email,
      }).select('id').single()
      return r.error ? fallo(r.error) : NextResponse.json(r.data, { status: 201 })
    }

    case 'archivar_observacion':
      return cambiar('punto_observaciones', a.id, { archivada: true })

    case 'guardar_documento': {
      const valores = {
        tipo: a.tipo, nombre: a.nombre, descripcion: a.descripcion,
        fecha_documento: a.fecha_documento, fuente_url: a.fuente_url,
      }
      if (a.id) return cambiar('proyecto_documentos', a.id, valores)
      const r = await db.from('proyecto_documentos')
        .insert({ ...valores, proyecto_id: a.proyecto_id, orden: 1000, created_by: email })
        .select('id').single()
      return r.error ? fallo(r.error) : NextResponse.json(r.data, { status: 201 })
    }

    case 'archivar_documento':
      return cambiar('proyecto_documentos', a.id, { archivado: true })

    case 'vincular': {
      // Un punto solo se sustenta con documentos de su mismo proyecto.
      const [p, d] = await Promise.all([
        db.from('proyecto_puntos').select('proyecto_id').eq('id', a.punto_id).maybeSingle(),
        db.from('proyecto_documentos').select('proyecto_id').eq('id', a.documento_id).maybeSingle(),
      ])
      if (p.error || d.error) return fallo(p.error ?? d.error)
      if (!p.data || p.data.proyecto_id !== d.data?.proyecto_id) return error(400, 'Ese documento es de otro proyecto.')
      const r = await db.from('punto_documentos')
        .upsert({ punto_id: a.punto_id, documento_id: a.documento_id, parte: a.parte })
      return r.error ? fallo(r.error) : NextResponse.json({ ok: true })
    }

    case 'desvincular': {
      const r = await db.from('punto_documentos').delete()
        .eq('punto_id', a.punto_id).eq('documento_id', a.documento_id)
      return r.error ? fallo(r.error) : NextResponse.json({ ok: true })
    }

    case 'preparar_archivo': {
      const tipo = tipoDeArchivo(a.nombre)
      if (!tipo) return error(400, 'Ese formato no se puede ver en el navegador. Usa PDF, Word (.docx), Excel, imagen, texto o un .zip con shapefile.')
      const doc = await db.from('proyecto_documentos').select('id').eq('id', a.documento_id).maybeSingle()
      if (doc.error) return fallo(doc.error)
      if (!doc.data) return error(404, 'Ese documento ya no existe. Recarga la página.')
      const ext = a.nombre.slice(a.nombre.lastIndexOf('.')).toLowerCase()
      const ruta = `${a.documento_id}/${crypto.randomUUID()}${ext}`
      const r = await supabase.storage.from(BUCKET_DIRECTIVO).createSignedUploadUrl(ruta)
      if (r.error) return fallo(r.error)
      return NextResponse.json({ ruta, token: r.data.token, mime: tipo.mime })
    }

    case 'confirmar_archivo': {
      // La ruta tiene que ser una de las que entrega `preparar_archivo` para ESTE documento.
      const [carpeta, archivo, ...resto] = a.ruta.split('/')
      if (carpeta !== a.documento_id || !archivo || resto.length || !tipoDeArchivo(archivo) || !tipoDeArchivo(a.nombre)) {
        return error(400, 'La ruta del archivo no es válida.')
      }
      const info = await supabase.storage.from(BUCKET_DIRECTIVO).info(a.ruta)
      if (info.error || !info.data) return error(400, 'El archivo no alcanzó a subir. Intenta de nuevo.')
      const r = await db.from('documento_versiones').insert({
        documento_id: a.documento_id, ruta: a.ruta, nombre: a.nombre,
        tamano: info.data.size ?? null, created_by: email,
      }).select('id').single()
      return r.error ? fallo(r.error) : NextResponse.json(r.data, { status: 201 })
    }
  }
}
