'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Una ventanita que sale del botón que se tocó y dice el porqué.
 *
 * Se dibuja en document.body (portal), no dentro de la tabla: la tabla va en una
 * superficie de vidrio, y el `backdrop-filter` del vidrio hace que una caja
 * `fixed` de adentro se ubique contra la tabla y no contra la pantalla (la
 * ventana salía en cualquier parte) y además la volvía translúcida. Sigue al
 * botón si la página o la tabla se mueven.
 */
export function Detalle({ boton, titulo, children }: { boton: ReactNode; titulo: string; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  const caja = useRef<HTMLDivElement>(null)
  const [abierta, setAbierta] = useState(false)
  const [pos, setPos] = useState<{ x: number; y: number; flecha: number; arriba: boolean } | null>(null)

  const ubicar = useCallback(() => {
    const b = ref.current?.getBoundingClientRect()
    if (!b) return
    const ancho = Math.min(340, window.innerWidth - 16)
    const alto = caja.current?.offsetHeight ?? 220
    const centro = b.left + b.width / 2
    const x = Math.min(Math.max(centro - ancho / 2, 8), window.innerWidth - ancho - 8)
    // Abajo del botón si cabe; si no, arriba.
    const arriba = b.bottom + 10 + alto > window.innerHeight - 8 && b.top - 10 - alto > 8
    setPos({ x, y: arriba ? b.top - 10 - alto : b.bottom + 10, flecha: centro - x, arriba })
  }, [])

  useEffect(() => {
    if (!abierta) return
    // En el cuadro siguiente: ya dibujada (fuera de la pantalla), se sabe su altura real.
    const raf = requestAnimationFrame(ubicar)
    const fuera = (e: PointerEvent) => {
      if (caja.current?.contains(e.target as Node) || ref.current?.contains(e.target as Node)) return
      setAbierta(false)
    }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierta(false) }
    window.addEventListener('pointerdown', fuera)
    window.addEventListener('keydown', tecla)
    window.addEventListener('scroll', ubicar, true)
    window.addEventListener('resize', ubicar)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointerdown', fuera)
      window.removeEventListener('keydown', tecla)
      window.removeEventListener('scroll', ubicar, true)
      window.removeEventListener('resize', ubicar)
    }
  }, [abierta, ubicar])

  return (
    <>
      <button ref={ref} type="button" onClick={() => setAbierta((a) => !a)} aria-expanded={abierta}
        className="rounded-full px-1.5 py-0.5 transition-colors hover:bg-bosque/10">{boton}</button>
      {abierta && createPortal(
        <div ref={caja} role="dialog" aria-label={titulo}
          style={{ left: pos?.x ?? -9999, top: pos?.y ?? -9999, width: 'min(340px, calc(100vw - 16px))' }}
          className="sin-vidrio fixed z-50 rounded-2xl border border-linea bg-[#fffdf9] p-4 text-left text-[12.5px] leading-relaxed text-tinta shadow-[0_12px_32px_rgba(32,40,33,0.22)]">
          {/* Flecha que apunta al botón */}
          {pos && (
            <span aria-hidden style={{ left: Math.min(Math.max(pos.flecha - 7, 14), 340 - 28) }}
              className={`absolute h-3.5 w-3.5 rotate-45 border-linea bg-[#fffdf9] ${pos.arriba ? '-bottom-[8px] border-r border-b' : '-top-[8px] border-l border-t'}`} />
          )}
          <p className="mb-2 font-display text-[13px] font-semibold">{titulo}</p>
          {children}
        </div>,
        document.body,
      )}
    </>
  )
}
