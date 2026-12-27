import type { Ctx } from './App'
import { addDays, diffDays, fmt, monday } from './dates'
import { CYCLES, blockAt, tiredReason, type Cycles } from './cycles'
import { db, refreshPlan } from './db'
import { Card, Confirm, Empty } from './ui'

const D = { day: 'numeric', month: 'short' } as const, LONG = { day: 'numeric', month: 'long', year: 'numeric' } as const
export function Timeline({ cy, now }: { cy: Cycles; now: string }) {
  const total = cy.blocks.reduce((s, b) => s + b.weeks, 0)
  if (!total) return null
  const W = 340, u = W / total, at = diffDays(cy.blocks[0].start, monday(now)) / 7
  let n = 0
  return (
    <svg className="timeline" viewBox={`0 0 ${W} 66`} role="img" aria-label={`Frise de ${total} semaines, semaine ${at + 1} en cours`}>
      {cy.blocks.map((b, i) => {
        const x = n * u, w = b.weeks * u - 2; n += b.weeks
        return <g key={i}><rect x={x} y="18" width={Math.max(1, w)} height="34" rx="4" fill={CYCLES[b.id].color} opacity={at >= n ? .4 : 1} />{w > 11 && <text x={x + w / 2} y="39.5" textAnchor="middle" fill={at >= n ? '#fff3f6' : CYCLES[b.id].ink}>{i + 1}</text>}</g>
      })}
      {Array.from({ length: total }, (_, i) => <rect key={i} x={i * u} y="57" width={Math.max(1, u - 2)} height="5" rx="2" className={i === at ? 'here' : 'tick'} />)}
      {at >= 0 && at < total && <path className="here" d={`M${(at + .5) * u - 5 - 1} 5h10l-5 8z`} />}
    </svg>
  )
}
export function RaceList({ c }: { c: Ctx }) {
  if (!c.races.length) return <Empty>Aucune compétition enregistrée.</Empty>
  return <>{c.races.map(r => <div className="race-row" key={r.id}><b>{r.name}</b><small>{fmt(r.date, LONG)}{r.format && ` · ${r.format}`} · {r.priority === 'A' ? 'objectif principal' : 'préparation'}{r.date < c.now && ' · passée'}</small>
    <div className="actions"><button className="link" onClick={() => c.open({ t: 'race', r })}>Modifier</button><Confirm className="link" label="Supprimer" ask={`Supprimer « ${r.name} » et recalculer les cycles ?`} onYes={async () => { await db.races.delete(r.id); await refreshPlan() }} /></div></div>)}</>
}
export function CyclesView({ c }: { c: Ctx }) {
  const cy = c.cycles, mon = monday(c.now), cur = blockAt(cy, mon), tired = tiredReason(c.checkins, c.now), touched = c.meta.find(m => m.key === `week:${mon}`)?.value?.touched
  return (
    <>
      <Card title={cur ? CYCLES[cur.id].name : 'Cycles'} aside={cur && <span className="tag">semaine {diffDays(cur.start, mon) / 7 + 1} sur {cur.weeks}</span>}>
        {cur && <p className="muted">{CYCLES[cur.id].aim}</p>}
        <Timeline cy={cy} now={c.now} />
        {cy.warnings.map(w => <p className="error" key={w}>{w}</p>)}
        <p className="muted small">{cy.race ? `Plan construit jusqu’à « ${cy.race.name} », le ${fmt(cy.race.date, LONG)}.` : 'Aucune compétition à venir : le plan développe le fond, sans affûtage. Ajoutez une date pour obtenir tous les cycles.'}</p>
        <ol className="cycles">{cy.blocks.map((b, i) => { const end = addDays(b.start, 7 * b.weeks - 1); return <li key={i} className={b === cur ? 'now' : end < mon ? 'past' : ''}><i style={{ background: CYCLES[b.id].color, color: CYCLES[b.id].ink }}>{i + 1}</i><div><b>{CYCLES[b.id].name}</b><small>{fmt(b.start, D)} au {fmt(end, D)} · {b.weeks} semaine{b.weeks > 1 ? 's' : ''}{b === cur ? ' · en cours' : end < mon ? ' · terminé' : ''}</small></div></li> })}</ol>
      </Card>
      <Card title="Pourquoi ce plan">
        {[...cy.notes, ...(tired ? [tired] : [])].map(n => <p className="note" key={n}>{n}</p>)}
        {!cy.notes.length && !tired && <Empty>Aucun ajustement : la répartition standard s’applique.</Empty>}
        {tired && touched && <p className="muted small">Vous avez modifié cette semaine : utilisez « Recalculer cette semaine » dans la vue Semaine pour l’alléger.</p>}
        <p className="muted small">Les tests et le questionnaire peuvent déplacer une étape d’une semaine. Les séances sont créées pour la semaine en cours et la suivante, selon leur cycle.</p>
      </Card>
      <Card title="Compétitions" aside={<button className="link" onClick={() => c.open({ t: 'race' })}>Ajouter</button>}><RaceList c={c} /></Card>
    </>
  )
}
export const cycleLabel = (c: Ctx) => { const b = blockAt(c.cycles, monday(c.now)); return b ? CYCLES[b.id].name : '' }
