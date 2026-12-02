'use client'

/**
 * PLAN DE RESTAURACIÓN DE UN PREDIO — vista previa en el navegador.
 *
 * Arma el «Programa de Siembra o Plantación – Áreas de Vida» (plantilla de
 * Corpoamazonia que mandó Mónica Sarmiento el 1-dic-2026) con lo que la base
 * tiene hoy del predio. Lo que falta sale marcado en amarillo, como en la
 * plantilla: un plan incompleto sirve para ver qué hay que ir a buscar.
 * Las reglas que convierten respuestas en texto están en lib/plan-restauracion.ts.
 *
 * Todavía no se guarda ninguna versión: es una vista. Se imprime o se guarda en
 * PDF desde el navegador.
 */

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Printer } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { fetchConSesion } from '@/lib/fetch-sesion'
import { Aviso, Boton, Cargando } from '@/app/components/marca'
import type { PlanPredio } from '@/lib/plan-restauracion'
import { DocumentoPlan } from './documento'

function usePlan(predioId: string) {
  const router = useRouter()
  const [plan, setPlan] = useState<PlanPredio | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    const iniciar = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/'); return }
      const r = await fetchConSesion(`/api/directivo/ley-arbol/plan/${predioId}`, { cache: 'no-store' })
      const d = await r.json().catch(() => null)
      if (!vivo) return
      if (r.status === 403) { router.push('/intranet'); return }
      if (!r.ok) setError(d?.error ?? 'No se pudo armar el plan.')
      else setPlan(d as PlanPredio)
    }
    iniciar()
    return () => { vivo = false }
  }, [predioId, router])
  return { plan, error }
}

export default function PlanRestauracionPage() {
  const { predioId } = useParams<{ predioId: string }>()
  const { plan, error } = usePlan(predioId)

  if (error) return <div className="mx-auto max-w-3xl p-8"><Aviso tono="arcilla" titulo="No se pudo armar el plan">{error}</Aviso></div>
  if (!plan) return <Cargando texto="Armando el plan de restauración…" />

  return (
    <div className="min-h-screen bg-papel">
      <div className="mx-auto flex max-w-[860px] items-center justify-between gap-3 px-6 pt-6 print:hidden">
        <Boton variante="fantasma" href="/intranet/ejecutivo">← Directivo</Boton>
        <Boton icono={<Printer size={15} />} onClick={() => window.print()}>Imprimir o guardar en PDF</Boton>
      </div>
      <div className="mx-auto max-w-[860px] px-6 pt-4 print:hidden">
        <Aviso titulo="Vista previa, incompleta a propósito">
          Sale de la base tal como está hoy. Lo marcado en amarillo falta: unos campos son manuales en la plantilla
          (empresa, linderos, especies) y otros esperan datos de campo o del SIG. Todavía no se guarda ninguna versión.
        </Aviso>
      </div>

      <DocumentoPlan plan={plan} />
    </div>
  )
}
