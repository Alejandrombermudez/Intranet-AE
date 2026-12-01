'use client'

/**
 * Muestra un archivo sin salir de la intranet: PDF, Word, Excel, imagen, texto
 * y shapefile (.zip, sobre el mapa).
 *
 * El archivo se baja con un enlace firmado de 10 minutos y se dibuja en este
 * navegador: no pasa por visores de terceros, porque hay documentos internos.
 */

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Download, Loader2, X } from 'lucide-react'
import type { Feature } from 'geojson'
import { fetchConSesion } from '@/lib/fetch-sesion'
import { fechaCorta, tipoDeArchivo, type ClaseArchivo, type Documento } from '@/lib/directivo'

const MapaZonas = dynamic(() => import('@/app/components/MapaZonas'), { ssr: false })

/** Más filas que esto traban el navegador; el archivo completo se descarga. */
const FILAS_MAX = 1500

interface Hoja { nombre: string; filas: string[][]; total: number }

type Contenido =
  | { clase: 'pdf' | 'imagen'; url: string }
  | { clase: 'word'; blob: Blob }
  | { clase: 'excel'; hojas: Hoja[] }
  | { clase: 'texto'; texto: string }
  | { clase: 'mapa'; features: Feature[]; ha: number }

async function preparar(clase: ClaseArchivo, blob: Blob, nombre: string): Promise<Contenido> {
  switch (clase) {
    case 'pdf':
    case 'imagen':
      return { clase, url: URL.createObjectURL(blob) }
    case 'word':
      return { clase, blob }
    case 'texto':
      return { clase, texto: await blob.text() }
    case 'excel': {
      const XLSX = await import('xlsx')
      // Un CSV se lee como texto: como binario, xlsx le daña las tildes.
      const libro = /\.csv$/i.test(nombre)
        ? XLSX.read(await blob.text(), { type: 'string' })
        : XLSX.read(await blob.arrayBuffer())
      const visibles = libro.SheetNames.filter((_, i) => !libro.Workbook?.Sheets?.[i]?.Hidden)
      const hojas = visibles.map((n) => {
        const filas = XLSX.utils.sheet_to_json<unknown[]>(libro.Sheets[n], { header: 1, raw: false, defval: '' })
        return {
          nombre: n,
          total: filas.length,
          filas: filas.slice(0, FILAS_MAX).map((f) => f.map((c) => String(c ?? ''))),
        }
      })
      return { clase, hojas }
    }
    case 'mapa': {
      const { parsearShapefile } = await import('@/lib/shapefile-client')
      const r = await parsearShapefile(new File([blob], nombre, { type: 'application/zip' }))
      return { clase, features: r.features, ha: r.metrics.areaHa }
    }
  }
}

export default function VisorDocumento({
  documento,
  parte,
  onCerrar,
}: {
  documento: Documento
  /** Qué parte del documento explica el punto desde el que se abrió. */
  parte?: string | null
  onCerrar: () => void
}) {
  const [versionId, setVersionId] = useState(documento.versiones[0]?.id)
  const version = documento.versiones.find((v) => v.id === versionId)
  const [contenido, setContenido] = useState<Contenido | null>(null)
  const [descarga, setDescarga] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const cerrarRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    cerrarRef.current?.focus()
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', tecla)
    const scroll = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', tecla)
      document.body.style.overflow = scroll
      previo?.focus()
    }
  }, [onCerrar])

  useEffect(() => {
    if (!version) return
    let vivo = true
    const urls: string[] = []

    const cargar = async () => {
      setContenido(null); setDescarga(null); setError(null)
      try {
        const tipo = tipoDeArchivo(version.nombre)
        if (!tipo) throw new Error('Este formato no se puede ver en el navegador.')
        const r = await fetchConSesion(`/api/directivo/archivos/${version.id}`)
        const cuerpo = await r.json()
        if (!r.ok) throw new Error(cuerpo.error ?? 'No se pudo abrir el archivo.')
        const archivo = await fetch(cuerpo.url)
        if (!archivo.ok) throw new Error('No se pudo bajar el archivo. Ciérralo y vuelve a abrirlo.')
        // El tipo lo pone la extensión permitida, no lo que diga el almacenamiento.
        const blob = new Blob([await archivo.arrayBuffer()], { type: tipo.mime })
        if (!vivo) return
        const paraBajar = URL.createObjectURL(blob)
        urls.push(paraBajar)
        setDescarga(paraBajar)
        const listo = await preparar(tipo.clase, blob, version.nombre)
        if ('url' in listo) urls.push(listo.url)
        if (vivo) setContenido(listo)
        else if ('url' in listo) URL.revokeObjectURL(listo.url)
      } catch (e) {
        console.error('VisorDocumento', e)
        if (vivo) setError(e instanceof Error ? e.message : 'No se pudo abrir el archivo.')
      }
    }
    cargar()
    return () => { vivo = false; urls.forEach((u) => URL.revokeObjectURL(u)) }
  }, [version])

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-papel" role="dialog" aria-modal="true" aria-label={documento.nombre}>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-bosque px-4 py-3 text-hueso sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="truncate font-titulo text-[17px] text-white">{documento.nombre}</p>
          <p className="truncate text-[12px] text-hueso/75">
            {parte ? `Ver: ${parte}` : version?.nombre}
          </p>
        </div>
        {documento.versiones.length > 1 && (
          <select
            aria-label="Versión"
            value={versionId}
            onChange={(e) => setVersionId(e.target.value)}
            className="rounded-full bg-white px-3 py-1.5 text-[12px] text-tinta"
          >
            {documento.versiones.map((v, i) => (
              <option key={v.id} value={v.id}>
                Versión {documento.versiones.length - i}{i === 0 && ' (vigente)'} · {fechaCorta(v.created_at)}
              </option>
            ))}
          </select>
        )}
        {descarga && version && (
          <a
            href={descarga}
            download={version.nombre}
            className="vidrio-oscuro flex items-center gap-2 rounded-full px-3.5 py-2 text-[12px] hover:bg-white/15"
          >
            <Download size={14} /> Descargar
          </a>
        )}
        <button
          ref={cerrarRef}
          type="button"
          onClick={onCerrar}
          className="flex items-center gap-2 rounded-full bg-hueso px-3.5 py-2 text-[12px] font-medium text-tinta hover:bg-white"
        >
          <X size={14} /> Cerrar
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        {error ? (
          <p className="grid h-full place-items-center px-6 text-center text-[14px] text-red-700">{error}</p>
        ) : !contenido ? (
          <p className="grid h-full place-items-center text-[13px] text-suave">
            <span className="flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Abriendo el documento…</span>
          </p>
        ) : (
          <Vista contenido={contenido} nombre={documento.nombre} />
        )}
      </div>
    </div>
  )
}

function Vista({ contenido, nombre }: { contenido: Contenido; nombre: string }) {
  switch (contenido.clase) {
    case 'pdf':
      return <iframe src={contenido.url} title={nombre} className="h-full w-full border-0" />
    case 'imagen':
      return (
        <div className="grid h-full place-items-center overflow-auto p-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- es un blob local: next/image no lo puede optimizar */}
          <img src={contenido.url} alt={nombre} className="max-h-full max-w-full object-contain" />
        </div>
      )
    case 'word':
      return <VistaWord blob={contenido.blob} nombre={nombre} />
    case 'excel':
      return <VistaExcel hojas={contenido.hojas} />
    case 'texto':
      return <pre className="h-full overflow-auto whitespace-pre-wrap p-6 font-sans text-[14px] text-tinta">{contenido.texto}</pre>
    case 'mapa':
      return (
        <div className="flex h-full flex-col">
          <p className="border-b border-linea px-4 py-2 text-[13px] text-suave sm:px-6">
            {contenido.features.length} {contenido.features.length === 1 ? 'polígono' : 'polígonos'} ·{' '}
            {contenido.ha.toLocaleString('es-CO', { maximumFractionDigits: 3 })} ha
          </p>
          <div className="min-h-0 flex-1">
            <MapaZonas features={contenido.features} className="h-full w-full" />
          </div>
        </div>
      )
  }
}

/**
 * El Word se dibuja dentro de un iframe SIN permiso de ejecutar código: un
 * enlace `javascript:` dentro del documento no puede hacer nada.
 */
function VistaWord({ blob, nombre }: { blob: Blob; nombre: string }) {
  const marco = useRef<HTMLIFrameElement>(null)
  const [estado, setEstado] = useState<'dibujando' | 'listo' | 'error'>('dibujando')

  useEffect(() => {
    let vivo = true
    const dibujar = async () => {
      try {
        const { renderAsync } = await import('docx-preview')
        const doc = marco.current?.contentDocument
        if (!vivo || !doc) return
        doc.body.replaceChildren()
        doc.body.style.margin = '0'
        await renderAsync(blob, doc.body, doc.head, { inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: false })
        if (vivo) setEstado('listo')
      } catch (e) {
        console.error('VistaWord', e)
        if (vivo) setEstado('error')
      }
    }
    dibujar()
    return () => { vivo = false }
  }, [blob])

  return (
    <>
      <iframe ref={marco} title={nombre} sandbox="allow-same-origin" className="h-full w-full border-0 bg-white" />
      {estado !== 'listo' && (
        <p className="absolute inset-0 grid place-items-center bg-papel px-6 text-center text-[13px] text-suave">
          {estado === 'error' ? 'No se pudo mostrar este Word. Descárgalo para verlo.' : 'Preparando las páginas…'}
        </p>
      )}
    </>
  )
}

function VistaExcel({ hojas }: { hojas: Hoja[] }) {
  const [activa, setActiva] = useState(0)
  const hoja = hojas[activa]
  if (!hoja) return <p className="p-6 text-[13px] text-suave">Este archivo no tiene hojas visibles.</p>
  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1.5 overflow-x-auto border-b border-linea px-4 py-2 sm:px-6">
        {hojas.map((h, i) => (
          <button
            key={h.nombre}
            type="button"
            aria-pressed={i === activa}
            onClick={() => setActiva(i)}
            className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-medium ${
              i === activa ? 'bg-bosque text-hueso' : 'text-suave hover:bg-white'
            }`}
          >
            {h.nombre}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
        <table className="border-collapse text-[12.5px] text-tinta">
          <tbody>
            {hoja.filas.map((fila, i) => (
              <tr key={i}>
                {fila.map((celda, j) => (
                  <td key={j} className="min-w-[70px] max-w-[340px] whitespace-pre-wrap border border-linea px-2 py-1.5 align-top">
                    {celda}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {hoja.total > FILAS_MAX && (
          <p className="mt-4 text-[12px] text-suave">
            Se muestran {FILAS_MAX} de {hoja.total} filas. Descárgalo para ver el archivo completo.
          </p>
        )}
      </div>
    </div>
  )
}
