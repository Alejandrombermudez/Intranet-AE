'use client'

/**
 * DIRECTIVO — los proyectos de la organización.
 *
 * Empezó de cero el 2026-12-01, a pedido del usuario: las sesiones, los tickets
 * y las indicaciones de mayo eran una prueba que no se usó. El contenido de
 * cada proyecto está en la base, no aquí (el repositorio es público).
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, FolderOpen, Plus } from 'lucide-react'
import { Aviso, Boton, Cabecera, Cargando, Contenido, Vacio } from '@/app/components/marca'
import type { ProyectoResumen } from '@/lib/directivo'
import { Campo, Ventana, claseCampo } from './formularios'
import { accionDirectivo, leerDirectivo, useAccesoProyectos } from './datos'

export default function DirectivoPage() {
  const acceso = useAccesoProyectos()
  const [proyectos, setProyectos] = useState<ProyectoResumen[] | null>(null)
  const [faltaMigracion, setFaltaMigracion] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)

  useEffect(() => {
    if (!acceso) return
    leerDirectivo<{ proyectos: ProyectoResumen[]; falta_migracion?: boolean }>('/api/directivo/proyectos')
      .then((d) => { setProyectos(d.proyectos); setFaltaMigracion(!!d.falta_migracion) })
      .catch((e: Error) => setError(e.message))
  }, [acceso])

  if (!acceso || (!proyectos && !error)) return <Cargando texto="Abriendo los proyectos…" />

  return (
    <div className="min-h-screen bg-papel">
      <Cabecera
        ancho="estrecho"
        volver={{ href: '/intranet/sistema', label: 'El sistema' }}
        modulo="Tecnología"
        titulo="Proyectos"
        descripcion="Qué es cada proyecto, en qué va, qué falta y los documentos que lo sustentan."
        acciones={!faltaMigracion && !error && (
          <Boton variante="luz" icono={<Plus size={15} />} onClick={() => setCreando(true)}>Nuevo proyecto</Boton>
        )}
      />
      <Contenido ancho="estrecho">
        {error && <Aviso tono="arcilla" titulo="No se pudieron abrir los proyectos">{error}</Aviso>}
        {faltaMigracion && (
          <Aviso titulo="El panel todavía no está habilitado">
            Falta correr <code>migration_directivo_proyectos.sql</code> en Supabase.
          </Aviso>
        )}
        {proyectos && !faltaMigracion && proyectos.length === 0 && <Vacio>Todavía no hay proyectos. Crea el primero.</Vacio>}

        <ul className="grid gap-5 sm:grid-cols-2">
          {proyectos?.map((p) => (
            <li key={p.slug}>
              <Link
                href={`/intranet/sistema/proyectos/${p.slug}`}
                className="vidrio group flex h-full flex-col rounded-3xl p-6 transition-shadow hover:shadow-xl sm:p-7"
              >
                <FolderOpen size={22} className="text-bosque" aria-hidden />
                <h2 className="mt-4 text-[1.6rem] font-medium leading-tight text-tinta">{p.nombre}</h2>
                {p.resumen && <p className="mt-2 text-[14px] font-light leading-relaxed text-suave">{p.resumen}</p>}
                <p className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-6 text-[12.5px] text-suave">
                  <span>{p.listos} de {p.puntos} puntos listos</span>
                  <span>
                    {p.documentos} documentos{p.sin_archivo > 0 && `, ${p.sin_archivo} sin archivo`}
                  </span>
                  <ArrowRight size={16} className="ml-auto text-bosque transition-transform group-hover:translate-x-1" aria-hidden />
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </Contenido>

      {creando && <NuevoProyecto onCerrar={() => setCreando(false)} />}
    </div>
  )
}

function NuevoProyecto({ onCerrar }: { onCerrar: () => void }) {
  return (
    <Ventana
      titulo="Nuevo proyecto"
      onCerrar={onCerrar}
      onGuardar={async (f) => {
        const { slug } = await accionDirectivo<{ slug: string }>({
          accion: 'crear_proyecto', nombre: f.get('nombre'), resumen: f.get('resumen'),
        })
        window.location.href = `/intranet/sistema/proyectos/${slug}`
      }}
    >
      <Campo rotulo="Nombre">
        <input name="nombre" required maxLength={120} className={claseCampo} />
      </Campo>
      <Campo rotulo="De qué se trata, en una o dos frases">
        <textarea name="resumen" rows={3} maxLength={600} className={claseCampo} />
      </Campo>
    </Ventana>
  )
}
