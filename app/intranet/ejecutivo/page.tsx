'use client'

/**
 * DIRECTIVO — avance de Ley del Árbol por predio.
 *
 * Las mismas columnas que el Excel «Ley del Árbol_avances», pero calculadas de
 * la base cada vez que se abre (/api/directivo/ley-arbol): encuestas de la app
 * de campo, sitios del SIG y documentos de jurídica. Si algo no coincide con el
 * Excel, falta actualizar la información o subir un archivo. Al final, los dos
 * productos de cada predio: el Contrato LA (lo carga Jurídica en la ficha del
 * predio) y el Plan de Restauración (se va a generar de la base, no se sube).
 *
 * Hasta el 2026-12-02 aquí vivía el panel de proyectos (puntos, observaciones y
 * documentos); pasó a Tecnología, en /intranet/sistema/proyectos.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Download, FileText, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fetchConSesion } from '@/lib/fetch-sesion'
import { Aviso, Cabecera, Cargando, Contenido, Pestanas, Vacio } from '@/app/components/marca'
import { porcentaje, SIGNIFICADO_SEMAFORO, type FilaLeyArbol, type Producto, type Semaforo } from '@/lib/ley-arbol-avance'
import { descargarContrato } from '@/app/components/ContratoLeyArbol'

const COLOR_SEMAFORO: Record<Semaforo, string> = {
  verde: 'bg-bosque', amarillo: 'bg-ambar', naranja: 'bg-orange-500', rojo: 'bg-red-600',
}

async function cuerpo<T>(r: Response): Promise<T> {
  const d = await r.json().catch(() => null)
  if (!r.ok) throw new Error(d?.error ?? 'No se pudo hablar con el servidor. Intenta de nuevo.')
  return d as T
}

/** Administradores y Directivo. La API vuelve a decidir (PUEDE.directivo). */
function useAcceso(): boolean {
  const router = useRouter()
  const [listo, setListo] = useState(false)
  useEffect(() => {
    let vivo = true
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { router.push('/'); return }
      const r = await fetchConSesion('/api/users/me')
      const p = r.ok ? await r.json() : null
      if (!p?.is_admin && p?.department !== 'Ejecutivo') { router.push('/intranet'); return }
      if (vivo) setListo(true)
    })
    return () => { vivo = false }
  }, [router])
  return listo
}

export default function DirectivoPage() {
  const listo = useAcceso()
  const [filas, setFilas] = useState<FilaLeyArbol[] | null>(null)
  const [faltaMigracion, setFaltaMigracion] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Por ahora los priorizados son una lista fija (PRIORIZADOS_EXCEL); «Todos» = lo que la base marca.
  const [vista, setVista] = useState<'priorizados' | 'todos'>('priorizados')

  const cargar = useCallback(async () => {
    try {
      const d = await cuerpo<{ filas: FilaLeyArbol[]; falta_migracion: boolean }>(
        await fetchConSesion('/api/directivo/ley-arbol', { cache: 'no-store' }))
      setFilas(d.filas); setFaltaMigracion(d.falta_migracion); setError(null)
    } catch (e) { setError((e as Error).message) }
  }, [])

  useEffect(() => {
    if (!listo) return
    const iniciar = async () => { await cargar() }
    iniciar()
  }, [listo, cargar])

  if (!listo || (!filas && !error)) return <Cargando texto="Calculando el avance de Ley del Árbol…" />

  const priorizados = (filas ?? []).filter((f) => f.orden_excel !== null)
    .sort((a, b) => (a.orden_excel ?? 0) - (b.orden_excel ?? 0))
  const visibles = vista === 'priorizados' ? priorizados : (filas ?? [])
  const activas = visibles.filter((f) => !f.rechazado)
  const totalHa = activas.reduce((s, f) => s + f.ha, 0)
  const hoy = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' })

  return (
    <div className="min-h-screen bg-papel">
      <Cabecera
        ancho="amplio"
        volver={{ href: '/intranet', label: 'Intranet' }}
        modulo="Directivo"
        titulo="Ley del Árbol"
        descripcion={`Avance por predio, calculado de la base el ${hoy}: encuestas de campo, sitios del SIG y documentos de jurídica.`}
        cifras={filas ? [
          { n: activas.length, l: 'Predios' },
          { n: activas.filter((f) => f.socio && f.socio.respondidas > 0).length, l: 'Con encuesta socioeconómica' },
          { n: activas.filter((f) => f.bio && f.bio.respondidas > 0).length, l: 'Con encuesta biofísica' },
          { n: totalHa.toLocaleString('es-CO', { maximumFractionDigits: 2 }), l: 'Ha delimitadas en campo' },
        ] : undefined}
        pie={filas && <Pestanas tono="oscuro" items={[
          { id: 'priorizados', label: `Priorizados del Excel · ${priorizados.length}`,
            activa: vista === 'priorizados', onClick: () => setVista('priorizados') },
          { id: 'todos', label: `Todos · ${filas.length}`, activa: vista === 'todos', onClick: () => setVista('todos') },
        ]} />}
      />
      <Contenido ancho="amplio">
        {error && <Aviso tono="arcilla" titulo="No se pudo calcular el avance">{error}</Aviso>}
        {faltaMigracion && (
          <Aviso titulo="La columna Contrato LA todavía no funciona" className="mb-5">
            Falta correr <code>migration_productos_predio.sql</code> en Supabase.
          </Aviso>
        )}
        {filas && filas.length === 0 && <Vacio>Ningún predio está marcado como Ley del Árbol.</Vacio>}
        {filas && visibles.length > 0 && (
          <><LeyendaSemaforo /><Tabla filas={visibles} totalHa={totalHa} numeroExcel={vista === 'priorizados'} /></>
        )}
        <p className="mt-5 text-[12px] leading-relaxed text-tenue">
          «Priorizados del Excel»: los predios de «Ley del Árbol_avances», en su orden y con su N° (lista fija por ahora). «Todos»: además, los que jurídica clasificó como Ley del Árbol y los que tienen un sitio de Ley del Árbol.
          «%» = preguntas respondidas sobre las que aplican; la biofísica cuenta también las preguntas de cada sitio.
          Hectáreas = sitios de siembra vigentes validados en campo o definitivos. Documentos completos = cédula,
          certificado de tradición, recibo predial y manifestación de interés cargados en jurídica. El Contrato LA lo
          carga Jurídica en la ficha del predio. Los predios con el expediente rechazado van al final y no suman.
        </p>
      </Contenido>
    </div>
  )
}

/** Lo que significa cada color, arriba de la tabla. */
function LeyendaSemaforo() {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-suave">
      <span className="font-medium text-tinta">Análisis jurídico:</span>
      {(Object.keys(SIGNIFICADO_SEMAFORO) as Semaforo[]).map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 rounded-full ${COLOR_SEMAFORO[k]}`} />
          {SIGNIFICADO_SEMAFORO[k].texto.split(':')[0]}
        </span>
      ))}
      <span className="text-tenue">· Toca el punto o el «No» para ver el porqué.</span>
    </div>
  )
}

/**
 * Una ventanita que se abre al tocar el botón y dice el porqué. Va con posición
 * fija (no dentro de la tabla): la tabla corta lo que se sale de ella.
 */
function Detalle({ boton, titulo, children }: { boton: ReactNode; titulo: string; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  const caja = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number; arriba: boolean } | null>(null)
  useEffect(() => {
    if (!pos) return
    const fuera = (e: PointerEvent) => {
      if (caja.current?.contains(e.target as Node) || ref.current?.contains(e.target as Node)) return
      setPos(null)
    }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setPos(null) }
    // Al mover la página o la tabla la ventana quedaría flotando lejos de su celda.
    const mover = (e: Event) => { if (!caja.current?.contains(e.target as Node)) setPos(null) }
    window.addEventListener('pointerdown', fuera)
    window.addEventListener('keydown', tecla)
    window.addEventListener('scroll', mover, true)
    return () => {
      window.removeEventListener('pointerdown', fuera)
      window.removeEventListener('keydown', tecla)
      window.removeEventListener('scroll', mover, true)
    }
  }, [pos])
  const abrir = () => {
    if (pos) { setPos(null); return }
    const r = ref.current!.getBoundingClientRect()
    const arriba = r.bottom > window.innerHeight - 300
    setPos({ x: Math.min(Math.max(r.left + r.width / 2, 170), window.innerWidth - 170), y: arriba ? r.top - 8 : r.bottom + 8, arriba })
  }
  return (
    <>
      <button ref={ref} type="button" onClick={abrir} aria-expanded={!!pos}>{boton}</button>
      {pos && (
        <div ref={caja} role="dialog" aria-label={titulo}
          style={{ left: pos.x, top: pos.y, transform: `translate(-50%, ${pos.arriba ? '-100%' : '0'})` }}
          className="fixed z-50 w-[340px] max-w-[90vw] cursor-auto rounded-2xl border border-linea bg-white p-4 text-left text-[12.5px] leading-relaxed text-tinta shadow-lg">
          <p className="mb-2 font-display text-[13px] font-semibold">{titulo}</p>
          {children}
        </div>
      )}
    </>
  )
}

function Analisis({ fila: f }: { fila: FilaLeyArbol }) {
  if (!f.analisis) {
    return (
      <Detalle titulo="Sin análisis jurídico" boton={<span className="text-tenue underline decoration-dotted underline-offset-2">No</span>}>
        <p>Jurídica todavía no ha hecho el análisis del predio (HOJA 2 de su ficha): tradición, procesos, medidas cautelares y conceptos de ANT, URT y PNN.</p>
      </Detalle>
    )
  }
  const sig = SIGNIFICADO_SEMAFORO[f.analisis], d = f.analisis_detalle
  return (
    <Detalle titulo={`Análisis jurídico en ${sig.nombre.toLowerCase()}`}
      boton={<span className="inline-flex items-center gap-1.5 underline decoration-dotted underline-offset-2">
        <span className={`h-2.5 w-2.5 rounded-full ${COLOR_SEMAFORO[f.analisis]}`} /> Sí
      </span>}>
      <p className="mb-2 flex items-start gap-1.5">
        <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${COLOR_SEMAFORO[f.analisis]}`} />
        <span>{sig.texto}</span>
      </p>
      {d?.banderas.length ? (
        <>
          <p className="mt-1 font-medium">Lo que marcó jurídica:</p>
          <ul className="mb-2 list-disc space-y-0.5 pl-4">{d.banderas.map((b) => <li key={b}>{b}</li>)}</ul>
        </>
      ) : null}
      <p className="mt-1 font-medium">Observaciones de jurídica:</p>
      <p className="max-h-56 overflow-y-auto whitespace-pre-line text-suave">{d?.observaciones ?? 'Jurídica no dejó observaciones.'}</p>
      {d?.fecha && (
        <p className="mt-2 text-[11px] text-tenue">
          Análisis del {new Date(d.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' })}.
        </p>
      )}
    </Detalle>
  )
}

const th = 'px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-suave'
const td = 'px-3 py-3 align-top text-[13px] text-tinta'

function SiNo({ si }: { si: boolean }) {
  return <span className={si ? 'font-medium text-bosque' : 'text-tenue'}>{si ? 'Sí' : 'No'}</span>
}

function Pct({ c }: { c: { respondidas: number; total: number } | null }) {
  const p = porcentaje(c)
  if (p === null || !c) return <span className="text-tenue">—</span>
  return <span title={`${c.respondidas} de ${c.total} preguntas`}>{p} %</span>
}

/**
 * Arrastrar con el mouse mueve la tabla, como con el dedo en el celular: la
 * barra de desplazamiento queda al final de la tabla y no hace falta bajar a
 * buscarla. Lo horizontal mueve la tabla; lo vertical, la página. Los botones y
 * enlaces siguen funcionando: un arrastre de más de 5 px no cuenta como clic.
 */
function useArrastre() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let inicio: { x: number; y: number; izq: number; arriba: number } | null = null
    let movio = false
    const abajo = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return
      inicio = { x: e.clientX, y: e.clientY, izq: el.scrollLeft, arriba: window.scrollY }
      movio = false
    }
    const mover = (e: PointerEvent) => {
      if (!inicio) return
      const dx = e.clientX - inicio.x, dy = e.clientY - inicio.y
      if (!movio && Math.hypot(dx, dy) < 5) return
      if (!movio) { movio = true; el.style.cursor = 'grabbing'; document.body.style.userSelect = 'none' }
      el.scrollLeft = inicio.izq - dx
      window.scrollTo({ top: inicio.arriba - dy })
    }
    const soltar = () => {
      if (!inicio) return
      inicio = null
      el.style.cursor = ''; document.body.style.userSelect = ''
    }
    // Si hubo arrastre, el clic que llega al soltar no debe abrir nada.
    const clic = (e: MouseEvent) => { if (movio) { e.stopPropagation(); e.preventDefault(); movio = false } }
    el.addEventListener('pointerdown', abajo)
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    el.addEventListener('click', clic, true)
    return () => {
      el.removeEventListener('pointerdown', abajo)
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      el.removeEventListener('click', clic, true)
    }
  }, [])
  return ref
}

function Tabla({ filas, totalHa, numeroExcel }: { filas: FilaLeyArbol[]; totalHa: number; numeroExcel: boolean }) {
  const arrastre = useArrastre()
  return (
    <div ref={arrastre} className="vidrio cursor-grab overflow-x-auto rounded-3xl" title="Arrastra para mover la tabla">
      <table className="w-full min-w-[1180px] border-collapse">
        <thead>
          <tr className="border-b border-linea">
            <th className={th} rowSpan={2}>N°</th>
            <th className={th} rowSpan={2}>Propietario · predio</th>
            <th className={`${th} text-center`} colSpan={7}>Insumos</th>
            <th className={th} rowSpan={2}>Comentarios</th>
            <th className={`${th} text-center`} colSpan={2}>Productos</th>
          </tr>
          <tr className="border-b border-linea">
            {['Encuesta socioeconómica', '%', 'Encuesta biofísica', '%', 'Delimitación en campo (ha)',
              'Doc. legal completos', 'Doc. legales analizados'].map((t, i) => (
              // «%» sale dos veces: la llave va con la posición.
              <th key={`${i}-${t}`}className={`${th} text-center normal-case tracking-normal`}>{t}</th>
            ))}
            <th className={`${th} text-center normal-case tracking-normal`}>Contrato LA</th>
            <th className={`${th} text-center normal-case tracking-normal`}>Plan de Restauración</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={f.predio_id} className={`border-b border-linea/70 ${f.rechazado ? 'opacity-55' : ''}`}>
              <td className={`${td} text-tenue`}>{numeroExcel ? f.orden_excel : i + 1}</td>
              <td className={`${td} min-w-[190px]`}>
                <p className="font-medium">{f.propietario ?? 'Sin propietario'}</p>
                <p className="text-[12px] text-suave">{f.predio}{f.municipio && ` · ${f.municipio}`}</p>
              </td>
              <td className={`${td} text-center`}><SiNo si={!!f.socio && f.socio.respondidas > 0} /></td>
              <td className={`${td} text-center`}><Pct c={f.socio} /></td>
              <td className={`${td} text-center`}><SiNo si={!!f.bio && f.bio.respondidas > 0} /></td>
              <td className={`${td} text-center`}><Pct c={f.bio} /></td>
              <td className={`${td} text-center tabular-nums`}>
                {f.sitios > 0 ? f.ha.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : <span className="text-tenue">—</span>}
              </td>
              <td className={`${td} text-center`}>
                {f.docs_completos ? <SiNo si /> : (
                  <Detalle titulo="Documentos legales incompletos" boton={<span className="text-tenue underline decoration-dotted underline-offset-2">No</span>}>
                    <p className="mb-1.5">Falta en jurídica:</p>
                    <ul className="list-disc space-y-0.5 pl-4">{f.docs_faltan.map((d) => <li key={d}>{d}</li>)}</ul>
                  </Detalle>
                )}
              </td>
              <td className={`${td} text-center`}><Analisis fila={f} /></td>
              <td className={`${td} min-w-[240px] text-[12.5px] leading-snug text-suave`}>{f.comentarios.join(' ') || '—'}</td>
              <td className={`${td} text-center`}><Contrato producto={f.contrato} /></td>
              {/* El plan no se sube: se arma de la base con la plantilla de Corpoamazonia. */}
              <td className={`${td} text-center`}>
                <Link href={`/intranet/ejecutivo/plan/${f.predio_id}`} target="_blank"
                  title="Abre el plan armado con lo que hay en la base; lo que falta sale en amarillo"
                  className="inline-flex items-center gap-1.5 rounded-full border border-bosque/40 px-3 py-1.5 text-[12px] font-medium text-bosque transition-colors hover:bg-bosque/10">
                  <FileText size={13} /> Ver plan
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className={td} colSpan={6} />
            <td className={`${td} text-center font-semibold tabular-nums`}>
              {totalHa.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </td>
            <td className={td} colSpan={5} />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Contrato({ producto }: { producto: Producto | null }) {
  const [ocupado, setOcupado] = useState(false)
  if (!producto) return <span className="text-[12px] text-tenue" title="Lo carga Jurídica en la ficha del predio">Sin cargar</span>
  const fecha = new Date(producto.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' })
  return (
    <div className="flex flex-col items-center gap-1">
      <button type="button" disabled={ocupado} title={`Descargar ${producto.nombre}`}
        onClick={async () => {
          setOcupado(true)
          try { await descargarContrato(producto.id) } catch (e) { alert((e as Error).message) } finally { setOcupado(false) }
        }}
        className="inline-flex items-center gap-1.5 rounded-full bg-bosque px-3 py-1.5 text-[12px] font-medium text-hueso transition-opacity hover:opacity-90 disabled:opacity-60">
        {ocupado ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} Descargar
      </button>
      <span className="text-[11px] text-tenue">{fecha}</span>
    </div>
  )
}
