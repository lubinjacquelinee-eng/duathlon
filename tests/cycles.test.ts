import { describe, expect, it } from 'vitest'
import type { Activity, Checkin, Profile, Race, Test } from '../src/types'
import { addDays, monday } from '../src/dates'
import { KINDS, adapt, buildWorkout, computeZones, planWeek } from '../src/engine'
import { CYCLES, blockAt, buildCycles, dueTest, progress, testGate, testSpeed, tiredReason } from '../src/cycles'
import { LAB, LAB_IDS } from '../src/lab'

const now = '2026-12-28' // lundi
const P: Profile = { id: 'me', sex: 'Homme', age: 30, height: 180, weight: 63, old10k: '42:00', runBreakMonths: 2, cyclingPast: '', days: [60, 60, 60, 60, 0, 150, 120], goal: 'finir', goalText: '', gear: { trainer: false, power: true, hr: true, coros: false, igpsport: false }, runMin: 0, bikeMin: 150, injuries: '', injured: false, createdAt: '' }
const C = (date: string, o: Partial<Checkin> = {}): Checkin => ({ date, sleepH: 8, sleepQ: 5, fatigue: 1, legs: 1, pain: 0, motivation: 5, stress: 1, recovery: 5, ...o })
const low = { fatigue: 5, legs: 5, recovery: 1, sleepQ: 1 }
const T = (type: Test['type'], date: string, value: number): Test => ({ id: type + date, type, date, value })
const R = (weeks: number, o: Partial<Race> = {}): Race => ({ id: 'r' + weeks, name: 'D', date: addDays(now, weeks * 7 + 6), format: '', priority: 'A', ...o })
const runs: Activity[] = Array.from({ length: 12 }, (_, i) => ({ id: 'a' + i, date: addDays(now, -Math.floor(i * 7 / 3)), sport: 'run', minutes: 30, source: 'Saisie' }))
const base = { profile: P, races: [] as Race[], tests: [] as Test[], checkins: [] as Checkin[], acts: [] as Activity[] }
const cyc = (o: object = {}) => buildCycles({ ...base, planStart: now, ref: now, ...o })

describe('laboratoire', () => {
  it('fiches complètes et étapes cohérentes', () => {
    expect(LAB_IDS).toHaveLength(11)
    for (const id of LAB_IDS) {
      const t = LAB[id], s = buildWorkout(t.sport === 'run' ? 'testRun' : 'testBike', t.total, '', id)
      expect(s.reduce((a, x) => a + x.min, 0)).toBeCloseTo(t.total); expect(s[1].min).toBe(t.body); expect(t.steps.length).toBeGreaterThan(2)
    }
  })
  it('zones issues des seuls tests prévus', () => {
    const z = (t: Test) => computeZones([t], now)
    expect(testSpeed(T('run6', now, 1500))).toBe(15); expect(z(T('run6', now, 1500)).runSpeed).toBeCloseTo(12.9)
    expect(testSpeed(T('run12', now, 2800))).toBe(14); expect(z(T('run12', now, 2800)).runSpeed!).toBeLessThan(14); expect(testSpeed(T('run5k', now, 25))).toBe(12)
    expect(z(T('ftp20', now, 200)).ftp).toBe(190)
    for (const k of ['runSub', 'ramp', 'pShort', 'bikeEnd', 'bikeCad'] as const) { const r = z(T(k, now, 100)); expect(r.runSpeed ?? r.ftp).toBeUndefined() }
    expect(progress(T('run5k', now, 25), T('run5k', now, 24))).toBeGreaterThan(0); expect(progress(T('ftp20', now, 200), T('ftp20', now, 190))).toBeCloseTo(-5)
  })
  it('verrouillage expliqué', () => {
    const g = testGate('run6', base, now); expect(g.locked).toBe(true); expect(g.alt).toBe('runSub'); expect(g.reasons).toHaveLength(3)
    const ok = { ...base, acts: runs, checkins: [C(now)] }
    expect(testGate('run6', ok, now).reasons).toEqual([]); expect(testGate('run10k', ok, now).locked).toBe(true)
    expect(testGate('run6', { ...ok, checkins: [C(now, { pain: 3 })] }, now).locked).toBe(true); expect(testGate('run6', { ...ok, checkins: [C(now, low)] }, now).locked).toBe(true)
    expect(testGate('ftp20', { ...base, checkins: [C(now)] }, now).locked).toBe(false); expect(testGate('runSub', base, now).locked).toBe(false)
    expect(adapt('testRun', 40, C(now, { fatigue: 4, legs: 4, recovery: 2 })).kind).toBe('runEasy'); expect(adapt('testRun', 40, C(now)).kind).toBe('testRun')
  })
  it('réévaluation entre 6 et 8 semaines', () => {
    const o = { monday: now, weekIndex: 9, deload: false, runBase: 90, sessions: [], now }
    const at = (d: number) => ({ ...base, tests: [T('run6', addDays(now, 6 - d), 1500), T('ftp20', addDays(now, -7), 200)] })
    expect(dueTest(at(35), o)).toBeUndefined(); expect(dueTest(at(42), o)).toBeUndefined(); expect(dueTest(at(42), { ...o, deload: true })?.type).toBe('runSub'); expect(dueTest(at(49), o)?.type).toBe('runSub')
    expect(dueTest({ ...at(56), acts: runs, checkins: [C(now)] }, o)?.type).toBe('run6')
    const x = planWeek({ profile: P, monday: now, weekIndex: 4, base: { run: 90, bike: 150 }, races: [], phase: 'Base', test: { type: 'run6', sport: 'run', duration: 40 } })
    expect(x.items.filter(i => i.test)).toHaveLength(1); expect(x.items.find(i => i.test)).toMatchObject({ kind: 'testRun', duration: 40 })
  })
})
describe('cycles', () => {
  it('la frise couvre exactement le délai, de 0 à 45 semaines', () => {
    for (let w = 0; w <= 45; w++) {
      const c = cyc({ races: [R(w)] }), comp = c.blocks.find(b => b.id === 'competition')!
      expect(comp.start, `${w}`).toBe(monday(R(w).date)); expect(c.blocks.every(b => b.weeks >= 1)).toBe(true); expect(c.warnings.length, `${w}`).toBe(w < 14 ? 1 : 0)
      c.blocks.forEach((b, i) => { if (i) expect(b.start).toBe(addDays(c.blocks[i - 1].start, 7 * c.blocks[i - 1].weeks)) })
    }
    expect(cyc({ races: [R(20)] }).blocks.map(b => b.id)).toEqual(['reprise', 'general', 'aerobie', 'specifique', 'prepa', 'affutage', 'competition', 'recuperation'])
    expect(cyc().race).toBeUndefined(); expect(blockAt(cyc(), now)!.id).toBe('reprise')
  })
  it('ajustements expliqués et stables', () => {
    const race = [R(20)], b0 = cyc({ races: race }), sp = b0.blocks.find(b => b.id === 'specifique')!, len = (c: ReturnType<typeof cyc>, id: string) => c.blocks.find(b => b.id === id)!.weeks
    const two = (a: number, b: number) => [T('ftp20', addDays(sp.start, -60), a), T('ftp20', addDays(sp.start, -5), b)], down = cyc({ races: race, tests: two(210, 200) })
    expect(len(cyc({ races: race, tests: two(200, 210) }), 'specifique')).toBe(sp.weeks + 1); expect(len(down, 'specifique')).toBe(sp.weeks - 1)
    expect(cyc({ races: race, tests: two(210, 200), ref: addDays(sp.start, 7) }).blocks).toEqual(down.blocks)
    const g = b0.blocks[1], t = cyc({ races: race, checkins: [1, 3, 5, 7].map(k => C(addDays(g.start, -k), low)) })
    expect(t.blocks[0].weeks).toBe(b0.blocks[0].weeks + 1); expect(t.notes.length).toBe(b0.notes.length + 1)
    expect(cyc({ races: race, profile: { ...P, days: [0, 45, 0, 45, 0, 60, 0] } }).notes.some(n => n.startsWith('Disponibilités'))).toBe(true)
    expect(tiredReason([0, 1, 2].map(k => C(addDays(now, -k), low)), now)).toBeTruthy(); expect(tiredReason([C(now, low)], now)).toBeUndefined()
  })
  it('après la course : récupération puis nouveau départ', () => {
    const races = [R(6), R(24)], rec = addDays(now, 49), n = addDays(now, 56), c = cyc({ races, ref: n })
    expect(blockAt(cyc({ races, ref: rec }), rec)!.id).toBe('recuperation'); expect(c.race!.id).toBe('r24'); expect(c.blocks[0]).toMatchObject({ id: 'general', start: n })
  })
  it('les séances suivent le cycle', () => {
    const w = (id: keyof typeof CYCLES, tired = false) => planWeek({ profile: P, monday: now, weekIndex: 5, base: { run: 130, bike: 200 }, races: [], phase: CYCLES[id].phase, tired }).items
    expect(w('prepa').some(i => i.kind === 'brick')).toBe(true); expect(w('general').some(i => i.kind === 'bikeTempo')).toBe(true); expect(w('reprise').some(i => i.kind === 'brick' || i.kind === 'runThreshold')).toBe(false)
    expect(w('recuperation').every(i => !KINDS[i.kind].hard)).toBe(true); expect(w('aerobie', true).every(i => !KINDS[i.kind].hard)).toBe(true)
  })
})
