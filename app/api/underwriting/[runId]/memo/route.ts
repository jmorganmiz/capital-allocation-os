import { NextResponse } from 'next/server'
import { createIcMemoPdf } from '@/lib/ic-memo-pdf'
import { createClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/types/database'

export const runtime = 'nodejs'

export async function GET(_: Request, { params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })
  const { data: run } = await supabase.from('underwriting_runs').select('*, deals(title, market)').eq('id', runId).eq('run_type', 'full_underwrite').single()
  if (!run || run.status !== 'completed' || !run.output_snapshot || !run.deals) return NextResponse.json({ error: 'Completed underwrite not found.' }, { status: 404 })
  const [{ data: evidence }, { data: checkpoints, error: checkpointError }] = await Promise.all([
    supabase.from('underwriting_assumptions')
      .select('label, value, unit, source_reference, source_excerpt, confidence')
      .eq('run_id', runId)
      .eq('approval_status', 'approved')
      .order('created_at'),
    supabase.from('underwriting_steps').select('label, artifact')
      .eq('run_id', runId)
      .in('step_key', ['scenario_reconciliation', 'source_coverage'])
      .order('position'),
  ])
  if (checkpointError) return NextResponse.json({ error: 'Could not load the workstream reviews.' }, { status: 500 })

  const output = run.output_snapshot as Record<string, Json>
  const notes = (checkpoints ?? []).flatMap(({ label, artifact }) => {
    const note = artifact?.analyst_review?.note
    return typeof note === 'string' ? [`${label} review: ${note}`] : []
  })
  const warnings = Array.isArray(output.warnings) ? output.warnings : []
  const input = run.input_snapshot as Record<string, Json>
  const locked = (input.locked_preflight ?? {}) as Record<string, Json>
  const deal = run.deals as unknown as { title: string; market: string | null }
  const pdf = await createIcMemoPdf({ title: deal.title, market: deal.market, output: { ...output, warnings: [...warnings, ...notes] }, locked, evidence: evidence ?? [] })
  return new NextResponse(new Uint8Array(pdf), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${deal.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-ic-memo.pdf"`, 'Cache-Control': 'private, no-store' } })
}
