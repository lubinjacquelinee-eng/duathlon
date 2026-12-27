import type { TestType } from './types'

export type LabId = 'run6' | 'run12' | 'run3k' | 'run5k' | 'run10k' | 'runSub' | 'ftp20' | 'ramp' | 'pShort' | 'bikeEnd' | 'bikeCad'
export interface LabTest {
  sport: 'run' | 'bike'; name: string; max: boolean
  minWeek: number // volume hebdomadaire requis (min) pour les tests maximaux
  body: number; total: number
  goal: string; gear: string; conditions: string; warmup: string; steps: string[]; cues: string; recovery: string; caution: string; reading: string
}
const RUN_WARM = '15 min de footing facile, puis 3 lignes droites de 15 s avec 45 s de marche.'
const RUN_REC = '10 min de marche ou de trot, puis 48 h sans séance intense.'
const RUN_CAUTION = 'À éviter en cas de douleur, de maladie ou de grande fatigue. Arrêtez si une douleur apparaît.'
const FLAT = 'Piste ou parcours plat et mesuré, peu de vent, température modérée.'
const BIKE_WARM = '15 min progressifs, puis 3 accélérations de 30 s avec 1 min souple.'

export const LAB: Record<LabId, LabTest> = {
  run6: {
    sport: 'run', name: 'Test 6 min', max: true, minWeek: 60, body: 6, total: 40,
    goal: 'Estimer la vitesse maximale aérobie (VMA).', gear: 'Montre, piste ou GPS.', conditions: FLAT, warmup: RUN_WARM,
    steps: ['Partez à une allure que vous pensez tenir 6 min.', 'Restez régulier pendant 4 min.', 'Accélérez si possible sur les 2 dernières.', 'Notez la distance en mètres.'],
    cues: 'Un départ trop rapide fausse le test.', recovery: RUN_REC, caution: RUN_CAUTION, reading: 'Vitesse moyenne = distance ÷ 100, proche de la VMA. Le seuil est estimé à 86 % de cette vitesse.',
  },
  run12: {
    sport: 'run', name: 'Test 12 min', max: true, minWeek: 75, body: 12, total: 50,
    goal: 'Mesurer l’endurance aérobie (test de Cooper).', gear: 'Montre, piste ou GPS.', conditions: FLAT, warmup: RUN_WARM,
    steps: ['Partez légèrement en dedans.', 'Gardez une allure stable jusqu’à 9 min.', 'Donnez le reste sur les 3 dernières.', 'Notez la distance en mètres.'],
    cues: 'Cherchez la régularité plutôt qu’un départ rapide.', recovery: RUN_REC, caution: RUN_CAUTION, reading: 'La vitesse moyenne sur 12 min sert à estimer votre vitesse sur une heure.',
  },
  run3k: {
    sport: 'run', name: 'Course 3 km', max: true, minWeek: 75, body: 15, total: 50,
    goal: 'Mesurer la vitesse sur un effort court.', gear: 'Montre, parcours mesuré.', conditions: FLAT, warmup: RUN_WARM,
    steps: ['Premier kilomètre contrôlé.', 'Deuxième à la même allure.', 'Troisième à fond.', 'Notez le temps.'],
    cues: 'Gardez les épaules relâchées.', recovery: RUN_REC, caution: RUN_CAUTION, reading: 'La vitesse moyenne, corrigée par la durée, donne le seuil estimé.',
  },
  run5k: {
    sport: 'run', name: 'Course 5 km', max: true, minWeek: 90, body: 25, total: 60,
    goal: 'Obtenir une référence proche de la première course d’un duathlon court.', gear: 'Montre, parcours mesuré.', conditions: FLAT, warmup: RUN_WARM,
    steps: ['Partez à allure régulière.', 'Gardez cette allure jusqu’au 3e km.', 'Accélérez progressivement.', 'Notez le temps.'],
    cues: 'Le premier kilomètre doit sembler facile.', recovery: RUN_REC, caution: RUN_CAUTION, reading: 'La vitesse moyenne, corrigée par la durée, donne le seuil estimé.',
  },
  run10k: {
    sport: 'run', name: 'Course 10 km', max: true, minWeek: 150, body: 50, total: 80,
    goal: 'Mesurer l’endurance à haute intensité.', gear: 'Montre, parcours mesuré.', conditions: FLAT, warmup: '15 min de footing facile et 2 lignes droites.',
    steps: ['Trois premiers kilomètres en retenue.', 'Stabilisez jusqu’au 7e.', 'Terminez au mieux.', 'Notez le temps.'],
    cues: 'Buvez avant le départ.', recovery: 'Trois à quatre jours faciles.', caution: RUN_CAUTION, reading: 'La plus proche de l’allure sur une heure : estimation du seuil la plus directe.',
  },
  runSub: {
    sport: 'run', name: 'Sous-maximal 20 min', max: false, minWeek: 0, body: 20, total: 35,
    goal: 'Suivre les progrès sans effort maximal.', gear: 'Montre, capteur de FC conseillé.', conditions: 'Toujours le même parcours plat, à la même heure si possible.', warmup: '10 min de marche puis de trot très facile.',
    steps: ['Courez 20 min à RPE 4, conversation possible.', 'Gardez le même effort du début à la fin.', 'Notez la distance et la FC moyenne.'],
    cues: 'Si vous ne pouvez plus parler, ralentissez.', recovery: '5 min de marche. Journée suivante normale.', caution: 'Passez en marche si une douleur apparaît.', reading: 'Plus de distance pour la même FC indique un progrès. Ce test ne donne aucune zone.',
  },
  ftp20: {
    sport: 'bike', name: 'FTP 20 min', max: true, minWeek: 120, body: 20, total: 60,
    goal: 'Estimer la puissance tenable environ une heure.', gear: 'Capteur de puissance, home-trainer ou route dégagée.', conditions: 'Montée régulière ou home-trainer ventilé, sans arrêt.', warmup: '15 min progressifs, 5 min fort, puis 6 min souple.',
    steps: ['Partez sur 20 min à un effort juste tenable.', 'Restez régulier pendant 15 min.', 'Terminez au mieux.', 'Notez la puissance moyenne des 20 min.'],
    cues: 'Les 5 premières minutes doivent sembler contrôlées.', recovery: '10 min souple, puis 48 h sans intensité.', caution: 'Jamais sur route avec circulation. Arrêtez en cas de malaise.', reading: 'FTP = 95 % de la puissance moyenne. Les zones de Coggan en découlent.',
  },
  ramp: {
    sport: 'bike', name: 'Test progressif', max: true, minWeek: 120, body: 20, total: 45,
    goal: 'Trouver la puissance maximale aérobie.', gear: 'Capteur de puissance et home-trainer.', conditions: 'Intérieur ventilé, vélo bien calé.', warmup: '15 min souple.',
    steps: ['Commencez à une puissance très facile.', 'Ajoutez 20 W chaque minute.', 'Continuez jusqu’à ne plus tenir la cadence.', 'Notez la meilleure puissance moyenne sur 1 min.'],
    cues: 'Restez assis, cadence stable.', recovery: '10 min souple, puis 48 h sans intensité.', caution: 'Test jusqu’à l’épuisement : arrêtez en cas de malaise.', reading: 'Environ 75 % de cette valeur donne une FTP indicative. Les zones attendent le test de 20 min.',
  },
  pShort: {
    sport: 'bike', name: 'Puissance courte 10 s', max: true, minWeek: 90, body: 15, total: 45,
    goal: 'Mesurer la puissance de relance.', gear: 'Capteur de puissance.', conditions: 'Route droite sans circulation ou home-trainer stable.', warmup: BIKE_WARM,
    steps: ['Faites un sprint de 10 s à fond.', 'Récupérez 4 min souple.', 'Répétez deux fois.', 'Notez la meilleure moyenne sur 10 s.'],
    cues: 'Braquet moyen, montez vite en cadence.', recovery: '10 min souple, lendemain facile.', caution: 'À éviter en cas de gêne au genou ou au dos.', reading: 'Repère de force et d’explosivité. Ne sert pas à calculer les zones.',
  },
  bikeEnd: {
    sport: 'bike', name: 'Endurance 60 min', max: false, minWeek: 0, body: 60, total: 80,
    goal: 'Vérifier si la FC reste stable à effort constant.', gear: 'Capteur de FC, puissance ou vitesse constante.', conditions: 'Parcours plat ou home-trainer ventilé.', warmup: '10 min souple.',
    steps: ['Roulez 60 min à RPE 3-4, puissance ou vitesse constante.', 'Notez la FC moyenne des 30 premières minutes.', 'Notez celle des 30 dernières.'],
    cues: 'Buvez régulièrement et gardez la même cadence.', recovery: '10 min souple. Lendemain facile.', caution: 'La chaleur augmente la FC et fausse la comparaison.', reading: 'Une dérive sous 5 % indique une bonne endurance à cet effort. Ne donne aucune zone.',
  },
  bikeCad: {
    sport: 'bike', name: 'Cadence', max: false, minWeek: 0, body: 15, total: 40,
    goal: 'Mesurer la vélocité maîtrisée.', gear: 'Capteur de cadence.', conditions: 'Home-trainer ou route plate, petit braquet.', warmup: '15 min souple.',
    steps: ['Tenez 1 min à 90 tr/min, puis 2 min souple.', 'Ajoutez 10 tr/min à chaque palier.', 'Arrêtez quand le bassin rebondit.', 'Notez la dernière cadence tenue 1 min.'],
    cues: 'Peu de force, buste immobile.', recovery: '10 min souple.', caution: 'Arrêtez en cas de gêne au genou.', reading: 'Une valeur plus haute traduit une meilleure coordination. Ne donne aucune zone.',
  },
}
export const LAB_IDS = Object.keys(LAB) as LabId[]
export const isLab = (t: TestType): t is LabId => t in LAB
export const testTitle = (t: LabId) => `Test : ${LAB[t].name}`
