'use client'

/**
 * Contrato Ley del Árbol con el propietario, en la ficha jurídica del predio.
 * Jurídica lo carga aquí (cada carga es una versión nueva; nada se borra) y
 * Directivo lo descarga desde el avance de Ley del Árbol.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Loader2, Upload } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fetchConSesion } from '@/lib/fetch-sesion'
import { ACEPTA_PRODUCTO, BUCKET_PRODUCTOS, MAXIMO_PRODUCTO, mimeProducto } from '@/lib/ley-arbol-avance'

interface Version { id: string; nombre: string; created_at: string; created_by: string | null }

async function cuerpo<T>(r: Response): Promise<T> {
  const d = await r.json().catch(() => null)
  if (!r.ok) throw new Error(d?.error ?? 'No se pudo hablar con el servidor. Intenta de nuevo.')
  return d as T
}

const RUTA = '/api/directivo/ley-arbol/archivos'

/** Pide el enlace firmado y descarga. Lo usan esta tarjeta y la tabla de Directivo. */
export async function descargarContrato(id: string): Promise<void> {
  const { url } = await cuerpo<{ url: string }>(await fetchConSesion(`${RUTA}?id=${id}`, { cache: 'no-store' }))
  window.location.href = url
}

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' })

export default function ContratoLeyArbol({ predioId }: { predioId: string }) {
  const [versiones, setVersiones] = useState<Version[] | null>(null)
  const [faltaMigracion, setFaltaMigracion] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  const cargar = useCallback(async () => {
    try {
      const d = await cuerpo<{ versiones: Version[]; falta_migracion: boolean }>(
        await fetchConSesion(`${RUTA}?predio=${predioId}`, { cache: 'no-store' }))
      setVersiones(d.versiones); setFaltaMigracion(d.falta_migracion)
    } catch (e) { setError((e as Error).message) }
  }, [predioId])

  useEffect(() => { void cargar() }, [cargar])

  const subir = async (archivo: File) => {
    setError(null)
    if (!mimeProducto(archivo.name)) { setError('Sube el contrato en PDF o Word (.docx).'); return }
    if (archivo.size === 0) { setError('El archivo está vacío.'); return }
    if (archivo.size > MAXIMO_PRODUCTO) { setError('El archivo pesa más de 50 MB.'); return }
    setOcupado(true)
    try {
      const post = (b: Record<string, unknown>) => fetchConSesion(RUTA, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b),
      })
      const { ruta, token, mime } = await cuerpo<{ ruta: string; token: string; mime: string }>(
        await post({ accion: 'preparar', predio_id: predioId, nombre: archivo.name, tamano: archivo.size }))
      const { error: e } = await supabase.storage.from(BUCKET_PRODUCTOS).uploadToSignedUrl(ruta, token, archivo, { contentType: mime })
      if (e) throw new Error('El archivo no alcanzó a subir. Revisa la conexión e intenta de nuevo.')
      await cuerpo(await post({ accion: 'confirmar', predio_id: predioId, ruta, nombre: archivo.name }))
      await cargar()
    } catch (e) { setError((e as Error).message) }
    finally { setOcupado(false); if (input.current) input.current.value = '' }
  }

  const bajar = async (id: string) => {
    setError(null)
    try { await descargarContrato(id) } catch (e) { setError((e as Error).message) }
  }

  const vigente = versiones?.[0]

  return (
    <section className="bg-white rounded-2xl border border-stone-100 p-5">
      <div className="flex items-center justify-between mb-3 gap-3">
        <h2 className="font-black text-stone-800">Contrato Ley del Árbol</h2>
        {!faltaMigracion && versiones && (
          <>
            <input ref={input} type="file" accept={ACEPTA_PRODUCTO} className="hidden"
              onChange={(e) => { const a = e.target.files?.[0]; if (a) void subir(a) }} />
            <button type="button" onClick={() => input.current?.click()} disabled={ocupado}
              className="flex items-center gap-1 text-xs font-bold text-teal-600 hover:underline disabled:opacity-50">
              {ocupado ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
              {vigente ? 'Cargar otra versión' : 'Cargar contrato firmado'}
            </button>
          </>
        )}
      </div>
      <p className="text-xs text-stone-400 mb-3">
        El contrato entre Amazonía Emprende y el propietario. Va como anexo 3 del plan de restauración y Directivo lo
        descarga desde el avance de Ley del Árbol.
      </p>
      {faltaMigracion && (
        <p className="text-sm text-amber-700">Falta correr <code>migration_productos_predio.sql</code> en Supabase.</p>
      )}
      {!versiones && !error && <p className="text-sm text-stone-400">Cargando…</p>}
      {versiones && !faltaMigracion && versiones.length === 0 && (
        <p className="text-sm text-stone-400 italic">Todavía no se ha cargado.</p>
      )}
      {versiones?.map((v, i) => (
        <div key={v.id} className="flex items-center gap-3 py-2 border-b border-stone-50 last:border-0">
          <span className={`text-xs w-44 shrink-0 font-medium ${i === 0 ? 'text-stone-600' : 'text-stone-400'}`}>
            {i === 0 ? 'Vigente' : 'Versión anterior'} · {fecha(v.created_at)}
          </span>
          <button type="button" onClick={() => void bajar(v.id)}
            className="flex min-w-0 items-center gap-1 text-sm text-teal-600 font-bold hover:underline">
            <Download size={12} className="shrink-0" /> <span className="truncate">{v.nombre}</span>
          </button>
        </div>
      ))}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  )
}
