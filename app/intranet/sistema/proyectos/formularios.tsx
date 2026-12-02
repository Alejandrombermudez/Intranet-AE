'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Boton } from '@/app/components/marca'

export const claseCampo =
  'w-full rounded-xl border border-linea bg-white px-3.5 py-2.5 text-[14px] text-tinta outline-none focus:border-bosque focus:ring-2 focus:ring-bosque/20'

export function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12.5px] font-medium text-suave">{rotulo}</span>
      {children}
    </label>
  )
}

/**
 * Ventana con formulario. `onGuardar` recibe los campos; si falla, el mensaje
 * sale aquí mismo y no se pierde lo escrito. Cierra quien la abrió.
 */
export function Ventana({
  titulo,
  children,
  guardar = 'Guardar',
  onGuardar,
  onCerrar,
}: {
  titulo: string
  children: ReactNode
  guardar?: string
  onGuardar: (campos: FormData) => Promise<void>
  onCerrar: () => void
}) {
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const idTitulo = useId()
  const dialogo = useRef<HTMLDialogElement>(null)

  // <dialog> modal: el navegador encierra el foco y atiende la tecla Escape.
  useEffect(() => { dialogo.current?.showModal() }, [])

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      onCancel={(e) => { e.preventDefault(); if (!guardando) onCerrar() }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-3xl bg-papel p-0 text-tinta shadow-2xl backdrop:bg-tinta/45"
    >
      <form
        className="max-h-[88vh] space-y-4 overflow-y-auto p-6 sm:p-7"
        onSubmit={async (e) => {
          e.preventDefault()
          const campos = new FormData(e.currentTarget)
          setGuardando(true); setError(null)
          try {
            await onGuardar(campos)
          } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo guardar.')
            setGuardando(false)
          }
        }}
      >
        <h2 id={idTitulo} className="text-[1.4rem] font-medium leading-tight">{titulo}</h2>
        {children}
        {error && <p role="alert" className="text-[13px] text-red-700">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
          <Boton type="submit" disabled={guardando}>{guardando ? 'Guardando…' : guardar}</Boton>
        </div>
      </form>
    </dialog>
  )
}
