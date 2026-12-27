import { useState } from 'react'
import type { Test } from './types'
import type { Ctx } from './App'
import { addDays, cap, diffDays, fmt, n1, today, uid } from './dates'
import { TESTS, ZONE_NAMES, paceRange } from './engine'
import { COGGAN, history, lastTest, lowerIsBetter, progress, testGate, testSpeed } from './cycles'
import { LAB, LAB_IDS, testTitle, type LabId } from './lab'
import { db, refreshPlan, saveSession } from './db'
import { Card, Confirm, Empty, Field, Icon, Sheet } from './ui'
import { testValue } from './forms'

const DAY = { day: 'numeric', month: 'long', year: 'numeric' } as const
const SHORT = { day: 'numeric', month: 'long' } as const
const gateCtx = (c: Ctx) => ({ profile: c.profile!, acts: c.acts, checkins: c.checkins, races: c.races, tests: c.tests })

/** Courbe d'évolution : vers le haut = progrès, quel que soit le test. */
function Trend({ list }: { list: Test[] }) {
  if (list.length < 2) return <Empty>{list.length ? 'Premier résultat enregistré. La courbe apparaîtra au deuxième.' : 'Aucun résultat pour ce test.'}</Empty>
  const flip = lowerIsBetter(list[0].type), first = list[0], last = list[list.length - 1]
  const v = list.map(t => t.value), lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1, days = diffDays(first.date, last.date) || 1
  const pts = list.map(t => { const k = (t.value - lo) / span; return [14 + diffDays(first.date, t.date) / days * 292, 14 + (flip ? k : 1 - k) * 82] })
  const at = (x: number) => testValue(list.find(t => t.value === x)!)
  return (
    <figure className="trend"><figcaption><span>Meilleur : <b>{at(flip ? lo : hi)}</b></span><span>Moins bon : {at(flip ? hi : lo)}</span></figcaption>
      <svg viewBox="0 0 320 124" role="img" aria-label={`Évolution sur ${list.length} résultats, de ${testValue(first)} à ${testValue(last)}`}>
        <line x1="0" x2="320" y1="14" y2="14" className="grid" /><line x1="0" x2="320" y1="96" y2="96" className="grid" />
        <polyline points={pts.map(p => p.join(',')).join(' ')} />{pts.map((p, i) => <circle key={list[i].id} cx={p[0]} cy={p[1]} r="4.5" />)}
        <text x="0" y="119">{fmt(first.date, { day: 'numeric', month: 'short' })}</text><text x="320" y="119" textAnchor="end">{fmt(last.date, { day: 'numeric', month: 'short' })}</text>
      </svg></figure>
  )
}
function delta(prev: Test, cur: Test) {
  const p = progress(prev, cur), d = cur.value - prev.value, sign = d > 0 ? '+' : d < 0 ? '−' : ''
  if (cur.type === 'bikeEnd') return `dérive ${d === 0 ? 'identique' : `${sign}${n1(Math.abs(d))} par rapport au précédent`}`
  if (Math.abs(p) < .05) return 'identique au précédent'
  return `${TESTS[cur.type].time ? `${sign}${Math.round(Math.abs(d) * 60)} s` : `${sign}${n1(Math.abs(d))} ${TESTS[cur.type].unit}`}, ${p > 0 ? 'progrès' : 'recul'} de ${n1(Math.abs(p))} %`
}
function reading(t: Test, weight: number) {
  const v = testSpeed(t)
  if (t.type === 'ftp20') return `FTP estimée : ${Math.round(t.value * .95)} W, soit ${n1(t.value * .95 / weight)} W/kg.`
  if (t.type === 'ramp') return `FTP indicative : ${Math.round(t.value * .75)} W. Non utilisée pour les zones.`
  if (t.type === 'pShort') return `${n1(t.value / weight)} W/kg sur 10 s.`
  if (t.type === 'bikeEnd') return `FC de ${t.hr1} puis ${t.hr2} bpm. ${t.value < 5 ? 'Dérive faible : endurance stable à cet effort.' : 'Dérive marquée : poursuivez le travail d’endurance.'}`
  return v ? `Vitesse moyenne : ${n1(v)} km/h.${t.hr ? ` ${n1(v * 1000 / 60 / t.hr, 2)} m par battement à ${t.hr} bpm.` : ''}` : ''
}
const dueText = (t: Test | undefined, now: string) => {
  if (!t) return 'Aucun test enregistré.'
  const a = addDays(t.date, 42), b = addDays(t.date, 56)
  return now >= a ? `Conseillée maintenant. Dernier test le ${fmt(t.date, DAY)}.` : `Conseillée du ${fmt(a, SHORT)} au ${fmt(b, SHORT)}.`
}

export function Laboratory({ c }: { c: Ctx }) {
  const z = c.zones, g = gateCtx(c)
  return (
    <>
      <Card title="Réévaluation">
        {(['run', 'bike'] as const).map(s => <div className="line" key={s}><div><b>{s === 'run' ? 'Course' : 'Vélo'}</b><small>{dueText(lastTest(c.tests, s), c.now)}</small></div></div>)}
        <p className="muted small">Un test est proposé dans le calendrier toutes les 6 à 8 semaines, en version sous-maximale si les conditions ne sont pas réunies.</p>
      </Card>
      <div className="cols">{(['run', 'bike'] as const).map(s => (
        <Card key={s} title={s === 'run' ? 'Tests de course' : 'Tests de vélo'}>
          {LAB_IDS.filter(k => LAB[k].sport === s).map(k => { const last = history(c.tests, k).pop(), gate = testGate(k, g, c.now); return (
            <button key={k} className={`item ${s}`} onClick={() => c.open({ t: 'lab', type: k })}><i /><span><b>{LAB[k].name}</b><small>{gate.locked ? 'Verrouillé' : LAB[k].max ? 'Maximal, disponible' : 'Sous-maximal'} · {last ? testValue(last) : 'aucun résultat'}</small></span><Icon n="right" s={18} /></button>) })}
        </Card>))}</div>
      <Card title="Zones actuelles">
        {!z.runSpeed && !z.ftp && <Empty>Aucune zone. Elles apparaîtront après un test maximal de course ou un test FTP de 20 min.</Empty>}
        {z.runSpeed && z.runFrom && <div className="zones"><h3>Course : {TESTS[z.runFrom.type].label} du {fmt(z.runFrom.date, DAY)}</h3>{ZONE_NAMES.map((n, i) => <div key={n}><b>Z{i + 1}</b><span>{n}</span><em>{paceRange(i + 1, z.runSpeed!)}</em></div>)}</div>}
        {z.ftp && z.bikeFrom && <div className="zones"><h3>Vélo (Coggan) : FTP de {Math.round(z.ftp)} W du {fmt(z.bikeFrom.date, DAY)}</h3>{COGGAN.map(([k, n, a, b]) => <div key={k}><b>{k}</b><span>{n}</span><em>{!a ? `moins de ${Math.round(z.ftp! * b)} W` : !b ? `plus de ${Math.round(z.ftp! * 1.5)} W` : `${Math.round(z.ftp! * a)} à ${Math.round(z.ftp! * b)} W`}</em></div>)}</div>}
        {(z.runSpeed || z.ftp) && <p className="muted small">Les séances à venir utilisent ces zones. Les séances passées gardent celles de leur date.</p>}
      </Card>
    </>
  )
}

export function LabSheet({ id, c, onClose }: { id: LabId; c: Ctx; onClose: () => void }) {
  const t = LAB[id], gate = testGate(id, gateCtx(c), c.now), list = history(c.tests, id)
  const [date, setDate] = useState(today()), [msg, setMsg] = useState('')
  const plan = async () => {
    if (!date || date < today()) return setMsg('Choisissez une date à partir d’aujourd’hui.')
    if (c.sessions.some(s => s.date === date && s.test === id)) return setMsg('Ce test est déjà prévu ce jour-là.')
    await saveSession({ id: uid(), date, kind: t.sport === 'run' ? 'testRun' : 'testBike', test: id, title: testTitle(id), duration: t.total, status: 'planned', auto: false, edited: true })
    setMsg(`Test ajouté au calendrier le ${fmt(date)}.`)
  }
  return (
    <Sheet title={t.name} onClose={onClose}>
      <p className="muted">{t.max ? 'Test maximal' : 'Test sous-maximal'} · environ {t.total} min au total</p>
      {gate.locked && <div className="note lock"><b>Test verrouillé</b><ul>{gate.reasons.map(r => <li key={r}>{r}</li>)}</ul></div>}
      {gate.locked && gate.alt && <button className="btn" onClick={() => c.open({ t: 'lab', type: gate.alt! })}>Voir la version sous-maximale</button>}
      {!gate.locked && <div className="grid2 bottom"><Field label="Date du test"><input type="date" min={today()} value={date} onChange={e => setDate(e.target.value)} /></Field><button className="btn" onClick={plan}>Planifier</button></div>}
      {msg && <p className="note" role="status">{msg}</p>}
      <dl className="why"><dt>Objectif</dt><dd>{t.goal}</dd><dt>Matériel</dt><dd>{t.gear}</dd><dt>Conditions</dt><dd>{t.conditions}</dd><dt>Échauffement</dt><dd>{t.warmup}</dd></dl>
      <div className="results"><h3>Protocole</h3><ol className="guide">{t.steps.map(s => <li key={s}>{s}</li>)}</ol></div>
      <dl className="why"><dt>Consigne</dt><dd>{t.cues}</dd><dt>Récupération</dt><dd>{t.recovery}</dd><dt>Précautions</dt><dd>{t.caution}</dd><dt>Interprétation</dt><dd>{t.reading}</dd></dl>
      <div className="results"><h3>Résultats</h3><Trend list={list} />
        {[...list].reverse().map((r, i, a) => <div className="result" key={r.id}><b>{testValue(r)}</b><small>{cap(fmt(r.date, DAY))}{a[i + 1] ? ` · ${delta(a[i + 1], r)}` : ''}</small><p className="muted small">{reading(r, c.profile!.weight)}</p><Confirm className="link" label="Supprimer" ask="Supprimer ce résultat ? Les zones seront recalculées." onYes={async () => { await db.tests.delete(r.id); await refreshPlan() }} /></div>)}
        <button className="btn ghost" onClick={() => c.open({ t: 'test', type: id })}>{gate.locked ? 'Saisir un résultat déjà réalisé' : 'Saisir un résultat'}</button></div>
    </Sheet>
  )
}
