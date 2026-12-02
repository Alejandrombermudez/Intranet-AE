'use client'

/**
 * Un proyecto del panel directivo: siete botones centrados y, debajo, la
 * sección elegida. Cada punto muestra los documentos que lo explican (se abren
 * aquí mismo) y sus observaciones: quién lo dijo, cuándo y dónde.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'next/navigation'
import {
  Archive, ArrowDown, ArrowUp, ExternalLink, FileClock, FileText, Link2, MessageSquarePlus, Pencil, Plus, Quote,
  Unlink, Upload,
} from 'lucide-react'
import { Aviso, Boton, Cabecera, Cargando, Contenido, MarcaEstado, Vacio } from '@/app/components/marca'
import {
  ACEPTA, ESTADOS, IDS_ESTADO, IDS_TIPO, SECCIONES, TIPOS_DOCUMENTO, fechaCorta,
  type Documento, type Observacion, type ProyectoCompleto, type Punto, type Seccion, type SeccionPuntos,
} from '@/lib/directivo'
import { accionDirectivo, leerDirectivo, subirArchivo, useAccesoProyectos } from '../datos'
import { Campo, Ventana, claseCampo } from '../formularios'
import VisorDocumento from '../VisorDocumento'

type VentanaAbierta =
  | { tipo: 'punto'; punto?: Punto; seccion: SeccionPuntos }
  | { tipo: 'observacion'; punto: Punto }
  | { tipo: 'vincular'; punto: Punto }
  | { tipo: 'documento'; documento?: Documento }
  | { tipo: 'archivo'; documento: Documento }
  | { tipo: 'archivar'; que: string; accion: Record<string, unknown> }

const esSeccion = (s: string | null): s is Seccion => SECCIONES.some((x) => x.id === s)

export default function ProyectoPage() {
  const { slug } = useParams<{ slug: string }>()
  const acceso = useAccesoProyectos()
  const [proyecto, setProyecto] = useState<ProyectoCompleto | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [seccion, setSeccion] = useState<Seccion>('consiste')
  const [editando, setEditando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [ventana, setVentana] = useState<VentanaAbierta | null>(null)
  const [visor, setVisor] = useState<{ documento: Documento; parte?: string | null } | null>(null)
  const cerrarVisor = useCallback(() => setVisor(null), [])

  const cargar = useCallback(async () => {
    try {
      setProyecto(await leerDirectivo<ProyectoCompleto>(`/api/directivo/proyectos/${encodeURIComponent(slug)}`))
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [slug])

  useEffect(() => {
    if (!acceso) return
    const iniciar = async () => {
      // La sección va en la dirección: se puede compartir «Qué falta» con un enlace.
      const s = new URLSearchParams(window.location.search).get('seccion')
      if (esSeccion(s)) setSeccion(s)
      await cargar()
    }
    iniciar()
  }, [acceso, cargar])

  const elegir = (s: Seccion) => {
    setSeccion(s)
    window.history.replaceState(null, '', `?seccion=${s}`)
  }

  /** Cambio sin formulario (mover, quitar un vínculo). */
  const hacer = async (accion: Record<string, unknown>) => {
    if (ocupado) return
    setOcupado(true)
    try { await accionDirectivo(accion); await cargar() }
    catch (e) { setError((e as Error).message) }
    finally { setOcupado(false) }
  }

  if (!acceso || (!proyecto && !error)) return <Cargando texto="Abriendo el proyecto…" />
  if (!proyecto) {
    return (
      <div className="min-h-screen bg-papel">
        <Cabecera compacta ancho="estrecho" volver={{ href: '/intranet/sistema/proyectos', label: 'Proyectos' }} titulo="Proyecto" />
        <Contenido ancho="estrecho"><Aviso tono="arcilla">{error}</Aviso></Contenido>
      </div>
    )
  }

  const actual = SECCIONES.find((s) => s.id === seccion)!
  const puntos = proyecto.puntos.filter((p) => p.seccion === seccion)
  const cuantos = (s: Seccion) =>
    s === 'documentos' ? proyecto.documentos.length : proyecto.puntos.filter((p) => p.seccion === s).length

  return (
    <div className="min-h-screen bg-papel">
      <Cabecera
        compacta
        ancho="estrecho"
        volver={{ href: '/intranet/sistema/proyectos', label: 'Proyectos' }}
        modulo="Proyecto"
        titulo={proyecto.nombre}
        descripcion={proyecto.resumen}
        acciones={
          <Boton variante={editando ? 'luz' : 'claro'} icono={<Pencil size={14} />} onClick={() => setEditando((v) => !v)}>
            {editando ? 'Terminar edición' : 'Editar'}
          </Boton>
        }
      />

      <Contenido ancho="estrecho" className="!pt-8">
        <nav aria-label="Secciones del proyecto" className="mx-auto flex max-w-3xl flex-wrap justify-center gap-2.5">
          {SECCIONES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-current={s.id === seccion ? 'true' : undefined}
              onClick={() => elegir(s.id)}
              className={`min-h-11 rounded-full px-5 py-2.5 text-[13.5px] font-medium transition-colors ${
                s.id === seccion ? 'bg-bosque text-hueso shadow-md' : 'vidrio text-tinta hover:bg-white/85'
              }`}
            >
              {s.nombre}
              <span className={`ml-2 text-[12px] tabular-nums ${s.id === seccion ? 'text-hueso/70' : 'text-tenue'}`}>
                {cuantos(s.id)}
              </span>
            </button>
          ))}
        </nav>

        {error && <Aviso tono="arcilla" className="mt-6">{error}</Aviso>}

        <section className="mt-10">
          <header className="mx-auto mb-8 max-w-2xl text-center">
            <h2 className="text-[1.9rem] font-medium leading-tight text-tinta">{actual.nombre}</h2>
            <p className="mt-1.5 text-[14px] font-light text-suave">{actual.que}</p>
          </header>

          {seccion === 'documentos' ? (
            <ListaDocumentos
              proyecto={proyecto}
              editando={editando}
              onVer={(documento) => setVisor({ documento })}
              onAbrir={setVentana}
            />
          ) : (
            <>
              {puntos.length === 0 && <Vacio>Esta sección todavía no tiene puntos.</Vacio>}
              <ol className="space-y-4">
                {puntos.map((p, i) => (
                  <TarjetaPunto
                    key={p.id}
                    punto={p}
                    n={i + 1}
                    ultimo={i === puntos.length - 1}
                    documentos={proyecto.documentos}
                    editando={editando}
                    ocupado={ocupado}
                    onVer={(documento, parte) => setVisor({ documento, parte })}
                    onAbrir={setVentana}
                    onHacer={hacer}
                  />
                ))}
              </ol>
              {editando && (
                <div className="mt-6 text-center">
                  <Boton icono={<Plus size={15} />} onClick={() => setVentana({ tipo: 'punto', seccion })}>Agregar punto</Boton>
                </div>
              )}
            </>
          )}
        </section>
      </Contenido>

      {ventana && (
        <Ventanas
          ventana={ventana}
          proyecto={proyecto}
          onCerrar={() => setVentana(null)}
          onListo={async () => { await cargar(); setVentana(null) }}
        />
      )}
      {visor && <VisorDocumento documento={visor.documento} parte={visor.parte} onCerrar={cerrarVisor} />}
    </div>
  )
}

// ─── Un punto ─────────────────────────────────────────────────────────────────

function TarjetaPunto({
  punto, n, ultimo, documentos, editando, ocupado, onVer, onAbrir, onHacer,
}: {
  punto: Punto
  n: number
  ultimo: boolean
  documentos: Documento[]
  editando: boolean
  ocupado: boolean
  onVer: (d: Documento, parte: string | null) => void
  onAbrir: (v: VentanaAbierta) => void
  onHacer: (accion: Record<string, unknown>) => void
}) {
  const estado = punto.estado ? ESTADOS[punto.estado] : null
  return (
    <li className="vidrio rounded-3xl p-5 sm:p-7">
      <div className="flex gap-4 sm:gap-5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-bosque text-[14px] font-semibold tabular-nums text-hueso">
          {n}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <h3 className="font-titulo text-[1.2rem] font-medium leading-snug text-tinta">{punto.titulo}</h3>
            {estado && <MarcaEstado color={estado.color} className="pt-1">{estado.nombre}</MarcaEstado>}
          </div>
          {punto.detalle && (
            <p className="mt-2 max-w-[72ch] whitespace-pre-line text-[14.5px] font-light leading-relaxed text-suave">{punto.detalle}</p>
          )}
          {punto.responsable && (
            <p className="mt-2.5 text-[13px] text-suave">
              <span className="font-medium text-tinta">Responsable:</span> {punto.responsable}
            </p>
          )}

          {punto.documentos.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {punto.documentos.map(({ id, parte }) => {
                const d = documentos.find((x) => x.id === id)
                return d && (
                  <li key={id} className="flex max-w-full items-center gap-1">
                    <BotonDocumento documento={d} parte={parte} onVer={() => onVer(d, parte)} />
                    {editando && (
                      <Icono
                        titulo={`Quitar «${d.nombre}» de este punto`}
                        disabled={ocupado}
                        onClick={() => onHacer({ accion: 'desvincular', punto_id: punto.id, documento_id: id })}
                      >
                        <Unlink size={14} />
                      </Icono>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {punto.observaciones.length > 0 && (
            <ul className="mt-5 space-y-3 border-t border-linea/70 pt-4">
              {punto.observaciones.map((o) => (
                <li key={o.id} className="flex gap-3">
                  <Quote size={15} className="mt-1 shrink-0 text-ambar" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="max-w-[72ch] whitespace-pre-line text-[14px] leading-relaxed text-tinta">{o.texto}</p>
                    <Procedencia o={o} />
                  </div>
                  {editando && (
                    <Icono
                      titulo="Archivar esta observación"
                      onClick={() => onAbrir({ tipo: 'archivar', que: 'esta observación', accion: { accion: 'archivar_observacion', id: o.id } })}
                    >
                      <Archive size={14} />
                    </Icono>
                  )}
                </li>
              ))}
            </ul>
          )}

          {editando && (
            <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-linea/70 pt-3">
              <Enlace icono={<Pencil size={13} />} onClick={() => onAbrir({ tipo: 'punto', punto, seccion: punto.seccion })}>Editar</Enlace>
              <Enlace icono={<MessageSquarePlus size={13} />} onClick={() => onAbrir({ tipo: 'observacion', punto })}>Observación</Enlace>
              <Enlace icono={<Link2 size={13} />} onClick={() => onAbrir({ tipo: 'vincular', punto })}>Documento</Enlace>
              <span className="ml-auto flex">
                <Icono titulo="Subir el punto" disabled={ocupado || n === 1} onClick={() => onHacer({ accion: 'mover_punto', id: punto.id, hacia: 'arriba' })}>
                  <ArrowUp size={15} />
                </Icono>
                <Icono titulo="Bajar el punto" disabled={ocupado || ultimo} onClick={() => onHacer({ accion: 'mover_punto', id: punto.id, hacia: 'abajo' })}>
                  <ArrowDown size={15} />
                </Icono>
                <Icono
                  titulo="Archivar el punto"
                  onClick={() => onAbrir({ tipo: 'archivar', que: `el punto «${punto.titulo}»`, accion: { accion: 'archivar_punto', id: punto.id } })}
                >
                  <Archive size={15} />
                </Icono>
              </span>
            </div>
          )}
        </div>
      </div>
    </li>
  )
}

function Procedencia({ o }: { o: Observacion }) {
  const partes = [o.autor, o.fecha && fechaCorta(o.fecha), o.fuente].filter(Boolean)
  return partes.length > 0 ? <p className="mt-1 text-[12.5px] text-tenue">{partes.join(' · ')}</p> : null
}

/** Un documento con archivo se abre; sin archivo, se ve que falta subirlo. */
function BotonDocumento({ documento, parte, onVer }: { documento: Documento; parte: string | null; onVer: () => void }) {
  const texto = (
    <span className="min-w-0 text-left">
      <span className="block truncate text-[13px] font-medium">{documento.nombre}</span>
      {parte && <span className="block truncate text-[11.5px] opacity-75">{parte}</span>}
    </span>
  )
  if (documento.versiones.length === 0) {
    return (
      <span className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-2xl border border-dashed border-linea px-3.5 py-2 text-suave">
        <FileClock size={16} className="shrink-0" aria-hidden />
        {texto}
        <span className="shrink-0 text-[11.5px] text-red-700">Falta el archivo</span>
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={onVer}
      className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-2xl border border-bosque/25 bg-white px-3.5 py-2 text-bosque transition-colors hover:border-bosque hover:bg-emerald-50"
    >
      <FileText size={16} className="shrink-0" aria-hidden />
      {texto}
    </button>
  )
}

// ─── Documentos ───────────────────────────────────────────────────────────────

function ListaDocumentos({
  proyecto, editando, onVer, onAbrir,
}: {
  proyecto: ProyectoCompleto
  editando: boolean
  onVer: (d: Documento) => void
  onAbrir: (v: VentanaAbierta) => void
}) {
  return (
    <>
      {proyecto.documentos.length === 0 && <Vacio>Todavía no hay documentos.</Vacio>}
      {IDS_TIPO.map((tipo) => {
        const lista = proyecto.documentos.filter((d) => d.tipo === tipo)
        return lista.length > 0 && (
          <div key={tipo} className="mb-9">
            <h3 className="mb-3 font-titulo text-[1.2rem] font-medium text-tinta">{TIPOS_DOCUMENTO[tipo]}</h3>
            <ul className="space-y-3">
              {lista.map((d) => (
                <li key={d.id} className="vidrio flex flex-wrap items-center gap-x-5 gap-y-3 rounded-3xl p-5">
                  <div className="min-w-0 flex-1 basis-72">
                    <p className="text-[15px] font-medium text-tinta">{d.nombre}</p>
                    {d.descripcion && <p className="mt-1 max-w-[68ch] text-[13.5px] font-light leading-relaxed text-suave">{d.descripcion}</p>}
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-tenue">
                      {d.fecha_documento && <span>{fechaCorta(d.fecha_documento)}</span>}
                      {d.versiones.length > 1 && <span>{d.versiones.length} versiones</span>}
                      {d.fuente_url && (
                        <a href={d.fuente_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-bosque underline underline-offset-2">
                          Original <ExternalLink size={12} aria-hidden />
                        </a>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {editando && (
                      <>
                        <Enlace icono={<Pencil size={13} />} onClick={() => onAbrir({ tipo: 'documento', documento: d })}>Editar</Enlace>
                        <Icono
                          titulo={`Archivar «${d.nombre}»`}
                          onClick={() => onAbrir({ tipo: 'archivar', que: `el documento «${d.nombre}»`, accion: { accion: 'archivar_documento', id: d.id } })}
                        >
                          <Archive size={15} />
                        </Icono>
                      </>
                    )}
                    {(editando || d.versiones.length === 0) && (
                      <Boton variante="secundario" icono={<Upload size={14} />} onClick={() => onAbrir({ tipo: 'archivo', documento: d })}>
                        {d.versiones.length === 0 ? 'Subir archivo' : 'Nueva versión'}
                      </Boton>
                    )}
                    {d.versiones.length > 0 && (
                      <Boton icono={<FileText size={14} />} onClick={() => onVer(d)}>Ver</Boton>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
      {editando && (
        <div className="text-center">
          <Boton icono={<Plus size={15} />} onClick={() => onAbrir({ tipo: 'documento' })}>Agregar documento</Boton>
        </div>
      )}
    </>
  )
}

// ─── Botones pequeños ─────────────────────────────────────────────────────────

function Icono({ titulo, children, ...resto }: { titulo: string; children: ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-suave hover:bg-white hover:text-tinta disabled:opacity-30"
      {...resto}
    >
      {children}
    </button>
  )
}

function Enlace({ icono, children, onClick }: { icono: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-bosque hover:bg-white">
      {icono}{children}
    </button>
  )
}

// ─── Ventanas de edición ──────────────────────────────────────────────────────

function Ventanas({
  ventana, proyecto, onCerrar, onListo,
}: {
  ventana: VentanaAbierta
  proyecto: ProyectoCompleto
  onCerrar: () => void
  onListo: () => Promise<void>
}) {
  // Si el documento se crea pero el archivo falla, el reintento no lo crea otra vez.
  const creado = useRef<string | null>(null)
  const guardar = (accion: (f: FormData) => Record<string, unknown>) => async (f: FormData) => {
    await accionDirectivo(accion(f))
    await onListo()
  }

  switch (ventana.tipo) {
    case 'punto': {
      const p = ventana.punto
      return (
        <Ventana
          titulo={p ? 'Editar punto' : 'Nuevo punto'}
          onCerrar={onCerrar}
          onGuardar={guardar((f) => ({
            accion: 'guardar_punto', id: p?.id, proyecto_id: proyecto.id, seccion: ventana.seccion,
            titulo: f.get('titulo'), detalle: f.get('detalle'),
            estado: f.get('estado') || null, responsable: f.get('responsable'),
          }))}
        >
          <Campo rotulo="Título"><input name="titulo" required maxLength={240} defaultValue={p?.titulo} className={claseCampo} /></Campo>
          <Campo rotulo="Explicación"><textarea name="detalle" rows={6} maxLength={4000} defaultValue={p?.detalle ?? ''} className={claseCampo} /></Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Estado">
              <select name="estado" defaultValue={p?.estado ?? ''} className={claseCampo}>
                <option value="">Sin estado (informativo)</option>
                {IDS_ESTADO.map((e) => <option key={e} value={e}>{ESTADOS[e].nombre}</option>)}
              </select>
            </Campo>
            <Campo rotulo="Responsable"><input name="responsable" maxLength={200} defaultValue={p?.responsable ?? ''} className={claseCampo} /></Campo>
          </div>
        </Ventana>
      )
    }

    case 'observacion':
      return (
        <Ventana
          titulo="Nueva observación"
          onCerrar={onCerrar}
          onGuardar={guardar((f) => ({
            accion: 'crear_observacion', punto_id: ventana.punto.id,
            texto: f.get('texto'), autor: f.get('autor'), fecha: f.get('fecha'), fuente: f.get('fuente'),
          }))}
        >
          <Campo rotulo="Qué se dijo"><textarea name="texto" required rows={4} maxLength={2000} className={claseCampo} /></Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Quién lo dijo"><input name="autor" maxLength={120} className={claseCampo} /></Campo>
            <Campo rotulo="Fecha"><input name="fecha" type="date" className={claseCampo} /></Campo>
          </div>
          <Campo rotulo="Dónde (correo, reunión, documento…)"><input name="fuente" maxLength={300} className={claseCampo} /></Campo>
        </Ventana>
      )

    case 'vincular': {
      const libres = proyecto.documentos.filter((d) => !ventana.punto.documentos.some((x) => x.id === d.id))
      return (
        <Ventana
          titulo="Agregar un documento al punto"
          guardar="Agregar"
          onCerrar={onCerrar}
          onGuardar={guardar((f) => ({
            accion: 'vincular', punto_id: ventana.punto.id, documento_id: f.get('documento'), parte: f.get('parte'),
          }))}
        >
          <Campo rotulo="Documento">
            <select name="documento" required defaultValue="" className={claseCampo}>
              <option value="" disabled>Elige un documento</option>
              {libres.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </Campo>
          <Campo rotulo="Qué parte lo explica (opcional)">
            <input name="parte" maxLength={200} placeholder="Numeral 5, hoja Plan monitoreo…" className={claseCampo} />
          </Campo>
          <p className="text-[12.5px] text-suave">Si no está en la lista, primero agrégalo en «Documentos y anexos».</p>
        </Ventana>
      )
    }

    case 'documento': {
      const d = ventana.documento
      return (
        <Ventana
          titulo={d ? 'Editar documento' : 'Nuevo documento'}
          onCerrar={onCerrar}
          onGuardar={async (f) => {
            const r = await accionDirectivo<{ id: string }>({
              accion: 'guardar_documento', id: d?.id ?? creado.current, proyecto_id: proyecto.id,
              tipo: f.get('tipo'), nombre: f.get('nombre'), descripcion: f.get('descripcion'),
              fecha_documento: f.get('fecha_documento'), fuente_url: f.get('fuente_url'),
            })
            creado.current = r.id
            const archivo = f.get('archivo')
            if (archivo instanceof File && archivo.name) await subirArchivo(r.id, archivo)
            await onListo()
          }}
        >
          <Campo rotulo="Nombre"><input name="nombre" required maxLength={240} defaultValue={d?.nombre} className={claseCampo} /></Campo>
          <Campo rotulo="De qué se trata"><textarea name="descripcion" rows={3} maxLength={1000} defaultValue={d?.descripcion ?? ''} className={claseCampo} /></Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Tipo">
              <select name="tipo" defaultValue={d?.tipo ?? 'anexo'} className={claseCampo}>
                {IDS_TIPO.map((t) => <option key={t} value={t}>{TIPOS_DOCUMENTO[t]}</option>)}
              </select>
            </Campo>
            <Campo rotulo="Fecha del documento"><input name="fecha_documento" type="date" defaultValue={d?.fecha_documento ?? ''} className={claseCampo} /></Campo>
          </div>
          <Campo rotulo="Enlace al original (opcional)">
            <input name="fuente_url" type="url" pattern="https://.*" placeholder="https://…" defaultValue={d?.fuente_url ?? ''} className={claseCampo} />
          </Campo>
          {!d && <Campo rotulo="Archivo"><input name="archivo" type="file" accept={ACEPTA} className={claseCampo} /></Campo>}
        </Ventana>
      )
    }

    case 'archivo':
      return (
        <Ventana
          titulo={ventana.documento.versiones.length ? 'Subir una versión nueva' : 'Subir el archivo'}
          guardar="Subir"
          onCerrar={onCerrar}
          onGuardar={async (f) => {
            const archivo = f.get('archivo')
            if (!(archivo instanceof File) || !archivo.name) throw new Error('Elige un archivo.')
            await subirArchivo(ventana.documento.id, archivo)
            await onListo()
          }}
        >
          <p className="text-[14px] text-suave">{ventana.documento.nombre}</p>
          <Campo rotulo="PDF, Word (.docx), Excel, imagen, texto o .zip con shapefile. Máximo 50 MB">
            <input name="archivo" type="file" required accept={ACEPTA} className={claseCampo} />
          </Campo>
          {ventana.documento.versiones.length > 0 && (
            <p className="text-[12.5px] text-suave">La versión actual no se borra: queda guardada como anterior.</p>
          )}
        </Ventana>
      )

    case 'archivar':
      return (
        <Ventana titulo="Archivar" guardar="Archivar" onCerrar={onCerrar} onGuardar={guardar(() => ventana.accion)}>
          <p className="text-[14px] leading-relaxed text-suave">
            Vas a archivar {ventana.que}. Deja de verse en el panel, pero no se borra de la base.
          </p>
        </Ventana>
      )
  }
}
