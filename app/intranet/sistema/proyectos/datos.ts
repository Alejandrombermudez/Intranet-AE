'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { fetchConSesion } from '@/lib/fetch-sesion'
import { BUCKET_DIRECTIVO, TAMANO_MAXIMO, tipoDeArchivo } from '@/lib/directivo'

/**
 * Deja pasar a administradores y al departamento Tecnología. Es solo para no
 * mostrar una pantalla vacía: quien decide de verdad es la API (PUEDE.proyectos).
 *
 * Hasta el 2026-12-02 este panel era el de Directivo. El usuario lo pasó a
 * Tecnología porque el detalle técnico le sirve a él; Directivo ve ahora un
 * resumen calculado de la base (/intranet/ejecutivo).
 */
export function useAccesoProyectos(): boolean {
  const router = useRouter()
  const [acceso, setAcceso] = useState(false)
  useEffect(() => {
    let vivo = true
    const revisar = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/'); return }
      const r = await fetchConSesion('/api/users/me')
      const perfil = r.ok ? await r.json() : null
      if (!perfil?.is_admin && perfil?.department !== 'Tecnología') { router.push('/intranet'); return }
      if (vivo) setAcceso(true)
    }
    revisar()
    return () => { vivo = false }
  }, [router])
  return acceso
}

async function cuerpo<T>(r: Response): Promise<T> {
  const datos = await r.json().catch(() => null)
  if (!r.ok) throw new Error(datos?.error ?? 'No se pudo hablar con el servidor. Intenta de nuevo.')
  return datos as T
}

export async function leerDirectivo<T>(ruta: string): Promise<T> {
  return cuerpo<T>(await fetchConSesion(ruta, { cache: 'no-store' }))
}

export async function accionDirectivo<T = unknown>(accion: Record<string, unknown>): Promise<T> {
  return cuerpo<T>(await fetchConSesion('/api/directivo/acciones', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(accion),
  }))
}

/**
 * Sube una versión del documento, directo del navegador al bucket privado
 * (Vercel no recibe cuerpos de más de 4,5 MB). Solo cuenta cuando el servidor
 * confirma que el archivo llegó.
 */
export async function subirArchivo(documentoId: string, archivo: File): Promise<void> {
  if (!tipoDeArchivo(archivo.name)) {
    throw new Error('Ese formato no se puede ver en el navegador. Usa PDF, Word (.docx), Excel, imagen, texto o un .zip con shapefile.')
  }
  if (archivo.size === 0) throw new Error('El archivo está vacío.')
  if (archivo.size > TAMANO_MAXIMO) throw new Error('El archivo pesa más de 50 MB.')

  const { ruta, token, mime } = await accionDirectivo<{ ruta: string; token: string; mime: string }>({
    accion: 'preparar_archivo', documento_id: documentoId, nombre: archivo.name, tamano: archivo.size,
  })
  const { error } = await supabase.storage.from(BUCKET_DIRECTIVO)
    .uploadToSignedUrl(ruta, token, archivo, { contentType: mime })
  if (error) throw new Error('El archivo no alcanzó a subir. Revisa la conexión e intenta de nuevo.')
  await accionDirectivo({ accion: 'confirmar_archivo', documento_id: documentoId, ruta, nombre: archivo.name })
}
