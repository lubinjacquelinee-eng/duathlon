import type { Activity, Checkin, Profile, Race, Session, Test, TestType } from './types'
import { addDays, diffDays, dur, fmt, monday, n1 } from './dates'
import { TESTS, readiness, type Phase } from './engine'
import { LAB, LAB_IDS, isLab, type LabId } from './lab'

/* ---------- Résultats ---------- */
const LOWER: TestType[] = ['run3k', 'run5k', 'run10k', 'bikeEnd']
export const lowerIsBetter = (t: TestType) => LOWER.includes(t)
export const testSport = (t: TestType): 'run' | 'bike' => isLab(t) ? LAB[t].sport : t === 'vma' || t === 'lthrRun' ? 'run' : 'bike'
/** Progrès en % entre deux résultats du même test (positif = mieux). */
export const progress = (prev: Test, cur: Test) => lowerIsBetter(cur.type) ? (prev.value / cur.value - 1) * 100 : (cur.value / prev.value - 1) * 100
export const history = (tests: Test[], type: TestType) => tests.filter(t => t.type === type).sort((a, b) => a.date.localeCompare(b.date))
/** Vitesse moyenne du test de course, en km/h. */
export const testSpeed = (t: Test): number | undefined =>
  t.type === 'run6' ? t.value / 100 : t.type === 'run12' ? t.value / 200 : t.type === 'runSub' ? t.value * 3 / 1000
    : t.type === 'run3k' ? 180 / t.value : t.type === 'run5k' ? 300 / t.value : t.type === 'run10k' ? 600 / t.value : undefined
export const COGGAN = [['Z1', 'Récupération active', 0, .55], ['Z2', 'Endurance', .56, .75], ['Z3', 'Tempo', .76, .90], ['Z4', 'Seuil', .91, 1.05], ['Z5', 'PMA', 1.06, 1.20], ['Z6', 'Capacité anaérobie', 1.21, 1.50], ['Z7', 'Puissance neuromusculaire', 1.51, 0]] as const

/* ---------- Verrouillage des tests ---------- */
export interface GateCtx { profile: Profile; acts: Activity[]; checkins: Checkin[]; races: Race[]; tests: Test[] }
export const altTest = (sport: 'run' | 'bike', p: Profile): LabId => sport === 'run' ? 'runSub' : p.gear.hr ? 'bikeEnd' : 'bikeCad'
export function testGate(id: LabId, c: GateCtx, now: string): { locked: boolean; reasons: string[]; alt?: LabId } {
  const t = LAB[id], p = c.profile, reasons: string[] = []
  const recent = c.checkins.filter(x => x.date <= now && x.date > addDays(now, -7)).sort((a, b) => b.date.localeCompare(a.date))
  const pain = Math.max(0, ...recent.map(x => x.pain))
  if (p.injured) reasons.push('Votre profil signale une blessure douloureuse.')
  if (!t.max) {
    if (pain >= 4) reasons.push(`Douleur à ${pain}/10 cette semaine : attendez qu’elle disparaisse.`)
    return { locked: reasons.length > 0, reasons }
  }
  // Volume enregistré. Le volume déclaré ne compte que sans arrêt récent de ce sport.
  const mine = c.acts.filter(a => a.sport === t.sport && a.date <= now)
  const week = mine.filter(a => a.date > addDays(now, -28)).reduce((s, a) => s + a.minutes, 0) / 4
  const isNew = !mine.some(a => diffDays(a.date, now) >= 21)
  const trust = isNew && (t.sport === 'bike' || p.runBreakMonths === 0)
  const vol = trust ? Math.max(week, t.sport === 'run' ? p.runMin : p.bikeMin) : week
  if (vol < t.minWeek) reasons.push(`Volume de ${t.sport === 'run' ? 'course' : 'vélo'} : ${dur(vol)} par semaine sur 28 jours, ${dur(t.minWeek)} nécessaires.`)
  if (t.sport === 'run' && !trust) {
    const ok = [0, 1, 2, 3].filter(k => mine.filter(a => a.date <= addDays(now, -7 * k) && a.date > addDays(now, -7 * k - 7)).length >= 2).length
    if (ok < 3) reasons.push(`Reprise trop récente : ${ok} semaine${ok > 1 ? 's' : ''} sur 4 avec au moins deux courses, 3 nécessaires.`)
  }
  if (!recent.length || diffDays(recent[0].date, now) > 3) reasons.push('Aucun questionnaire récent : vos sensations sont inconnues.')
  else {
    const s = Math.round(recent.slice(0, 3).reduce((x, r) => x + readiness(r), 0) / Math.min(3, recent.length))
    if (s < 70) reasons.push(`Forme récente à ${s}/100, 70 nécessaires.`)
    if (pain >= 2) reasons.push(`Douleur à ${pain}/10 cette semaine.`)
  }
  const last = c.tests.find(x => isLab(x.type) && LAB[x.type].max && x.date <= now && diffDays(x.date, now) < 7)
  if (last) reasons.push(`Un test maximal date du ${fmt(last.date, { day: 'numeric', month: 'long' })} : laissez passer 7 jours.`)
  const race = c.races.find(r => r.date >= now && diffDays(now, r.date) <= 7)
  if (race) reasons.push(`« ${race.name} » a lieu dans moins de 8 jours.`)
  return { locked: reasons.length > 0, reasons, alt: altTest(t.sport, p) }
}

/* ---------- Réévaluation toutes les 6 à 8 semaines ---------- */
export const lastTest = (tests: Test[], sport: 'run' | 'bike') => tests.filter(t => testSport(t.type) === sport).sort((a, b) => b.date.localeCompare(a.date))[0]
export function dueTest(c: GateCtx, o: { monday: string; weekIndex: number; deload: boolean; runBase: number; sessions: Session[]; now: string }) {
  for (const sport of ['run', 'bike'] as const) {
    const last = lastTest(c.tests, sport), weeks = last ? diffDays(last.date, addDays(o.monday, 6)) / 7 : undefined
    if (weeks === undefined ? o.weekIndex < 2 : !(weeks >= 7 || (weeks >= 6 && o.deload))) continue
    // Pas de relance chaque semaine si le test vient d'être proposé.
    if (o.sessions.some(s => s.test && testSport(s.test) === sport)) continue
    if (sport === 'run' && (o.runBase < 45 || c.profile.injured)) continue
    const prev = c.tests.filter(t => isLab(t.type) && LAB[t.type].max && LAB[t.type].sport === sport).sort((a, b) => b.date.localeCompare(a.date))[0]
    let type: LabId = (prev?.type as LabId | undefined) ?? (sport === 'run' ? 'run6' : 'ftp20')
    if ((sport === 'bike' && !c.profile.gear.power) || testGate(type, c, o.now).locked) type = altTest(sport, c.profile)
    if (!testGate(type, c, o.now).locked) return { type, sport, duration: LAB[type].total }
  }
  return undefined
}

/* ---------- Cycles ---------- */
export type CycleId = 'reprise' | 'general' | 'aerobie' | 'specifique' | 'prepa' | 'affutage' | 'competition' | 'recuperation'
export const CYCLES: Record<CycleId, { name: string; phase: Phase; aim: string; color: string; ink: string }> = {
  reprise: { name: 'Reprise', phase: 'Reprise', aim: 'Retrouver la régularité, courir sans douleur.', color: '#7d3f56', ink: '#fff3f6' },
  general: { name: 'Développement général', phase: 'Base', aim: 'Construire le fond et la force en endurance.', color: '#c97b95', ink: '#22060f' },
  aerobie: { name: 'Développement aérobie', phase: 'Développement', aim: 'Élever le seuil et allonger les efforts.', color: '#e39bb2', ink: '#22060f' },
  specifique: { name: 'Travail spécifique', phase: 'Spécifique', aim: 'Approcher l’intensité de course.', color: '#ffb8ca', ink: '#22060f' },
  prepa: { name: 'Préparation duathlon', phase: 'Préparation duathlon', aim: 'Enchaîner vélo et course chaque semaine.', color: '#ff7ba6', ink: '#22060f' },
  affutage: { name: 'Affûtage', phase: 'Affûtage', aim: 'Réduire le volume, garder du rythme.', color: '#ff3d7f', ink: '#22060f' },
  competition: { name: 'Compétition', phase: 'Semaine de course', aim: 'Arriver frais et courir juste.', color: '#fff3f6', ink: '#22060f' },
  recuperation: { name: 'Récupération', phase: 'Récupération', aim: 'Récupérer avant un nouveau cycle.', color: '#5d3444', ink: '#fff3f6' },
}
export interface Block { id: CycleId; start: string; weeks: number }
export interface Cycles { blocks: Block[]; race?: Race; warnings: string[]; notes: string[] }
const PREP = ['reprise', 'general', 'aerobie', 'specifique', 'prepa'] as const
type Prep = typeof PREP[number]
const IDEAL: Record<Prep, number> = { reprise: 3, general: 3, aerobie: 3, specifique: 2, prepa: 2 }
// Ordre de conservation quand il n'y a pas une semaine pour chaque cycle.
const KEEP: Prep[] = ['reprise', 'general', 'prepa', 'aerobie', 'specifique']
const recWeeks = (r: Race) => (r.bikeKm ?? 0) >= 40 || (r.run1Km ?? 0) + (r.run2Km ?? 0) >= 15 ? 2 : 1
const endOf = (r: Race) => addDays(monday(r.date), 7 * (1 + recWeeks(r)))

export function allocate(total: number, w: Record<Prep, number>): [Prep, number][] {
  if (total <= 0) return []
  const keep = KEEP.filter(k => w[k] > 0).slice(0, total), ids = PREP.filter(k => keep.includes(k))
  const sum = ids.reduce((s, k) => s + w[k], 0), want = ids.map(k => total * w[k] / sum), got = want.map(x => Math.max(1, Math.floor(x)))
  const all = () => got.reduce((a, b) => a + b, 0)
  while (all() < total) { const d = want.map((x, i) => x - got[i]); got[d.indexOf(Math.max(...d))]++ }
  while (all() > total) { const d = want.map((x, i) => got[i] > 1 ? got[i] - x : -Infinity); got[d.indexOf(Math.max(...d))]-- }
  return ids.map((k, i) => [k, got[i]])
}
const meanForm = (cs: Checkin[]) => cs.reduce((s, x) => s + readiness(x), 0) / cs.length
/** Fatigue ou douleur répétée sur 7 jours : la semaine en cours est allégée. */
export function tiredReason(checkins: Checkin[], now: string): string | undefined {
  const r = checkins.filter(x => x.date <= now && x.date > addDays(now, -7))
  if (r.filter(x => x.pain >= 4).length >= 2) return 'Douleur de 4/10 ou plus signalée plusieurs fois en 7 jours : semaine en cours allégée.'
  if (r.length >= 3 && meanForm(r) < 55) return `Forme moyenne à ${Math.round(meanForm(r))}/100 sur ${r.length} questionnaires : semaine en cours allégée.`
}
function trend(tests: Test[]) {
  let best: { pct: number; type: LabId } | undefined
  for (const type of LAB_IDS) {
    const h = LAB[type].max ? history(tests, type) : []
    if (h.length < 2) continue
    const pct = progress(h[h.length - 2], h[h.length - 1])
    if (!best || Math.abs(pct) > Math.abs(best.pct)) best = { pct, type }
  }
  return best
}
export function buildCycles(i: { profile: Profile; races: Race[]; tests: Test[]; checkins: Checkin[]; planStart: string; ref: string }): Cycles {
  const { profile: p, ref } = i, warnings: string[] = [], notes: string[] = []
  const races = [...i.races].sort((a, b) => a.date.localeCompare(b.date)), anyA = races.some(r => r.priority === 'A')
  const active = races.filter(r => endOf(r) > ref), race = active.find(r => r.priority === 'A') ?? active[0]
  const prev = races.filter(r => endOf(r) <= ref && (r.priority === 'A' || !anyA)).pop()
  const after = !!prev && endOf(prev) > i.planStart, anchor = after ? endOf(prev!) : i.planStart
  const needRun = !after && (p.runBreakMonths >= 1 || p.runMin < 60 || p.injured || p.goal === 'reprise')
  const w: Record<Prep, number> = { reprise: needRun ? (p.goal === 'reprise' ? .32 : .22) : 0, general: .22, aerobie: .24, specifique: .18, prepa: .14 }
  if (needRun) notes.push(p.goal === 'reprise' ? 'Objectif de reprise : le premier cycle est allongé.' : 'Retour à la course : un cycle de reprise ouvre le plan.')
  const open = p.days.filter(d => d >= 20), mins = open.reduce((a, b) => a + b, 0)
  if (open.length <= 3 || mins < 180) {
    w.aerobie *= 1.25; w.general *= 1.15; w.specifique *= .75
    notes.push(`Disponibilités de ${dur(mins)} sur ${open.length} jour${open.length > 1 ? 's' : ''} : plus de temps pour le fond, moins pour le spécifique.`)
  }
  const chain = (list: [CycleId, number][]) => { let s = anchor; return list.filter(x => x[1] > 0).map(([id, weeks]): Block => { const b = { id, start: s, weeks }; s = addDays(s, 7 * weeks); return b }) }
  if (!race) {
    const done = Math.max(0, Math.round(diffDays(anchor, ref) / 7)), before = (needRun ? 4 : 0) + 4
    return { blocks: chain([['reprise', needRun ? 4 : 0], ['general', 4], ['aerobie', Math.max(4, done + 8 - before)]]), warnings, notes }
  }
  const W = Math.max(0, Math.round(diffDays(anchor, monday(race.date)) / 7)), taper = W >= 4 ? (W >= 16 && recWeeks(race) === 2 ? 2 : 1) : 0
  const prep = allocate(W - taper, w), kept = prep.map(x => x[0]), wanted = PREP.filter(k => w[k] > 0), need = wanted.reduce((s, k) => s + IDEAL[k], 0) + 1
  if (W < need) {
    const lost = wanted.filter(k => !kept.includes(k)).map(k => CYCLES[k].name.toLowerCase()); if (!taper) lost.push('affûtage')
    warnings.push(`Délai court : ${W} semaine${W > 1 ? 's' : ''} avant la semaine de course, ${need} conseillées. Les cycles sont raccourcis${lost.length ? ` et ces étapes sont supprimées : ${lost.join(', ')}` : ''}. Visez l’arrivée plutôt qu’un chrono.`)
  }
  const blocks = chain([...prep, ['affutage', taper], ['competition', 1], ['recuperation', recWeeks(race)]])
  // Une semaine au plus par frontière, d'après les données antérieures à celle-ci :
  // le résultat reste stable une fois la date passée.
  const starts = blocks.map(b => b.start)
  for (let k = 1; k < prep.length; k++) {
    const S = starts[k], a = blocks[k - 1], b = blocks[k], cs = i.checkins.filter(x => x.date < S && x.date >= addDays(S, -14))
    const low = cs.length >= 4 && meanForm(cs) < 55, t = b.id === 'specifique' ? trend(i.tests.filter(x => x.date < S)) : undefined
    const what = t && `${TESTS[t.type].label} en ${t.pct > 0 ? 'progrès' : 'recul'} de ${n1(Math.abs(t.pct))} %`
    if (low && b.weeks > 1) { a.weeks++; b.weeks--; notes.push(`Forme moyenne à ${Math.round(meanForm(cs))}/100 avant « ${CYCLES[b.id].name} » : « ${CYCLES[a.id].name} » dure une semaine de plus.`) }
    else if (t && t.pct <= -3 && b.weeks > 1) { a.weeks++; b.weeks--; notes.push(`${what} : une semaine de plus en « ${CYCLES[a.id].name} ».`) }
    else if (t && t.pct >= 3 && !low && a.weeks > 1) { a.weeks--; b.weeks++; notes.push(`${what} : le travail spécifique commence une semaine plus tôt.`) }
  }
  let s = anchor
  for (const b of blocks) { b.start = s; s = addDays(s, 7 * b.weeks) }
  return { blocks, race, warnings, notes }
}
export const blockAt = (c: Cycles, mon: string) => c.blocks.find(b => mon >= b.start && mon < addDays(b.start, 7 * b.weeks))
