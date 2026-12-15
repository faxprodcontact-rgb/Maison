import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aVerifier, mouvementsDepuis, prochainJourOuvre, soldeAttendu, soldeAu } from '../src/lib/mensuel.ts'
import type { LigneMensuelle, ReleveCompte } from '../src/lib/types.ts'

// Le cas réel de décembre 2026 : solde saisi le dimanche 6, alors que des prélèvements
// prévus le 5 et le 6 sont passés à la banque le 7 et le 8, à cause du week-end.

function ligne(titre: string, montant: number, jour: number | null, plus: Partial<LigneMensuelle> = {}): LigneMensuelle {
  return {
    id: titre,
    sens: 'depense',
    titre,
    montant,
    frequence: 'mensuel',
    qui: null,
    debut: '2026-12-01',
    fin: null,
    suite_de: null,
    jour,
    cree_par: 'simon',
    cree_le: '2026-12-03T18:00:00Z',
    ...plus,
  }
}

const lignes = [
  ligne('frais', 7.74, 5),
  ligne('electricite', 150, 5),
  ligne('credit', 110, 6),
  ligne('assurance', 39.4, 6),
  ligne('maison', 1196.99, 6),
  ligne('gaz', 200, 10),
  ligne('box', 28.98, 20),
  ligne('romane', 1000, 5, { sens: 'revenu' }),
  ligne('poubelle', 141, null, { frequence: 'ponctuel', debut: '2026-12-15', cree_le: '2026-12-15T18:01:45Z' }),
]

const attente = (...ids: [string, string][]) => ids.map(([ligne, le]) => ({ ligne, le }))

function releve(plus: Partial<ReleveCompte> = {}): ReleveCompte {
  return {
    id: 'r',
    solde: 929.13,
    le: '2026-12-06',
    cree_par: 'simon',
    cree_le: '2026-12-06T20:29:21Z',
    en_attente: attente(['electricite', '2026-12-05'], ['credit', '2026-12-06'], ['assurance', '2026-12-06']),
    ...plus,
  }
}

test('les prélèvements en attente sont retirés après le relevé : on retrouve le vrai solde', () => {
  assert.equal(soldeAu(lignes, releve(), '2026-12-15'), 288.73)
})

test('le jour du relevé, le solde reste celui de la banque', () => {
  assert.equal(soldeAu(lignes, releve(), '2026-12-06'), 929.13)
  assert.equal(soldeAu(lignes, releve(), '2026-12-07'), 629.73)
})

test('sans rien en attente, ou avec un ancien relevé, le calcul ne change pas', () => {
  assert.equal(soldeAu(lignes, releve({ en_attente: [] }), '2026-12-15'), 588.13)
  assert.equal(soldeAu(lignes, releve({ en_attente: undefined }), '2026-12-15'), 588.13)
})

test('un virement pas encore arrivé est ajouté après', () => {
  const r = releve({ en_attente: attente(['romane', '2026-12-05']) })
  assert.equal(soldeAu(lignes, r, '2026-12-07'), 1929.13)
})

test('le prochain jour ouvré saute le week-end', () => {
  assert.equal(prochainJourOuvre('2026-12-04'), '2026-12-07') // vendredi → lundi
  assert.equal(prochainJourOuvre('2026-12-06'), '2026-12-07')
  assert.equal(prochainJourOuvre('2026-12-31'), '2027-01-01')
})

test('une ligne effacée est ignorée, une ligne déplacée n’est pas comptée deux fois', () => {
  const r = releve({ en_attente: attente(['effacee', '2026-12-05'], ['electricite', '2026-12-05']) })
  const deplacees = lignes.map((l) => (l.id === 'electricite' ? { ...l, jour: 12 } : l))
  const elec = mouvementsDepuis(deplacees, r, '2026-12-31').filter((m) => m.ligne.id === 'electricite')
  assert.deepEqual(elec.map((m) => m.le), ['2026-12-12'])
  assert.equal(soldeAu(deplacees, r, '2026-12-31'), 409.15)
})

test('si le montant a changé entre-temps, la suite de la ligne est retirée', () => {
  const r = releve({ en_attente: attente(['electricite', '2026-12-05']) })
  const suivies = [
    ligne('electricite', 150, 5, { debut: '2026-11-01', fin: '2026-11-01' }),
    ligne('electricite2', 160, 5, { suite_de: 'electricite' }),
  ]
  assert.equal(soldeAu(suivies, r, '2026-12-08'), 769.13)
})

test('à vérifier : les mouvements des 10 derniers jours, tous passés au départ', () => {
  const liste = aVerifier(lignes, null, '2026-12-06')
  assert.deepEqual(liste.map((v) => v.ligne.id).sort(), ['assurance', 'credit', 'electricite', 'frais', 'maison', 'romane'])
  assert.ok(liste.every((v) => v.passe))
})

test('à vérifier : ce qui était en attente le reste tant que le jour ouvré suivant n’est pas venu', () => {
  const passe = (jour: string) => aVerifier(lignes, releve(), jour).find((v) => v.ligne.id === 'electricite')?.passe
  assert.equal(passe('2026-12-06'), false)
  assert.equal(passe('2026-12-08'), true)
})

test('à vérifier : un mouvement en attente reste proposé même s’il est ancien', () => {
  const ids = aVerifier(lignes, releve(), '2026-12-25').map((v) => v.ligne.id)
  assert.ok(ids.includes('electricite'))
  assert.ok(!ids.includes('gaz'))
})

test('le solde attendu remet ce que l’app avait retiré trop tôt', () => {
  // Le 15, poubelle retirée par l'app mais pas encore passée à la banque
  const liste = aVerifier(lignes, releve(), '2026-12-15')
  assert.equal(soldeAttendu(288.73, liste, (v) => v.ligne.id !== 'poubelle'), 429.73)
  assert.equal(soldeAttendu(288.73, liste, () => true), 288.73)
})
