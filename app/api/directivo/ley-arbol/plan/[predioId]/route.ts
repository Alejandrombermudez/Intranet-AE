import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { exigirSesion, PUEDE } from '@/lib/auth-api'
import { armarPlan } from '@/lib/plan-restauracion-servidor'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * GET /api/directivo/ley-arbol/plan/[predioId] — lo que la base sabe para el
 * Programa de Siembra de un predio. Lo muestra /intranet/ejecutivo/plan/[predioId].
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ predioId: string }> }) {
  const supabase = createServerSupabaseClient()
  const sesion = await exigirSesion(req, supabase, PUEDE.directivo)
  if (!sesion.ok) return sesion.respuesta

  const { predioId } = await params
  if (!UUID.test(predioId)) return NextResponse.json({ error: 'Predio no válido.' }, { status: 400 })
  try {
    const plan = await armarPlan(supabase, predioId)
    if (!plan) return NextResponse.json({ error: 'No existe ese predio.' }, { status: 404 })
    return NextResponse.json(plan, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('GET /api/directivo/ley-arbol/plan', e)
    return NextResponse.json({ error: 'No se pudo armar el plan de este predio.' }, { status: 500 })
  }
}
