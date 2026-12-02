// Vérifie le Check-up IA sans navigateur : contenu cohérent et calculs justes.
// Usage : node tools/test.mjs (depuis la racine du dépôt).

import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { lignes, rapport, risque, priorites, fourchette, valeur, parcours } from '../js/calcul.js';

const contenu = JSON.parse(readFileSync(new URL('../data/contenu.json', import.meta.url), 'utf8'));
let ok = 0;
const test = (nom, fn) => {
  try { fn(); ok += 1; console.log(`ok  ${nom}`); }
  catch (e) { console.error(`ÉCHEC  ${nom}\n      ${e.message}`); process.exitCode = 1; }
};

// --- Contenu ---

test('ids uniques, profil en premier, jamais masqué', () => {
  const ids = contenu.questions.map(q => q.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids.slice(0, 2), ['secteur', 'role']);
  assert.ok(!contenu.questions[0].pour && !contenu.questions[1].pour);
});

test('chaque question a 2 à 4 options (6 au plus pour le profil)', () => {
  for (const q of contenu.questions) {
    const n = q.profil ? contenu.profil[q.profil].length : q.options.length;
    assert.ok(n >= 2 && n <= (q.profil ? 6 : 4), `${q.id} : ${n} options`);
    if (!q.profil) for (const [l, v] of q.options) assert.ok(l && typeof v === 'number', `${q.id} : option invalide`);
  }
});

test('chaque activité a 10 à 13 questions, et chaque « pour » vise une activité existante', () => {
  const n = contenu.profil.secteurs.length;
  for (const q of contenu.questions) for (const a of q.pour || []) assert.ok(a >= 0 && a < n, `${q.id} : activité ${a}`);
  for (let a = 0; a < n; a++) {
    const nb = parcours(contenu, [a]).length;
    assert.ok(nb >= 10 && nb <= 13, `${contenu.profil.secteurs[a]} : ${nb} questions`);
  }
});

test('chaque cas d\'usage calculé a ses textes', () => {
  for (const id of ['fiches', 'messages', 'avis', 'magasins', 'ressaisies', 'reporting', 'commandes', 'devis', 'tickets', 'documentation', 'comptes_rendus', 'recherche'])
    assert.ok(contenu.cas[id], `cas manquant : ${id}`);
});

test('chaque cas d\'usage a ses textes, et un prompt s\'il se fait avec un outil du marché', () => {
  for (const [id, c] of Object.entries(contenu.cas)) {
    for (const k of ['titre', 'solution', 'quotidien', 'seul', 'sur_mesure', 'premier_pas']) assert.ok(c[k], `${id}.${k} manquant`);
    if (c.marche) assert.ok(c.prompt, `${id} : prompt manquant`);
  }
});

test('l\'exemple répond à toutes les questions avec des choix valides', () => {
  const r = contenu.exemple.reponses;
  assert.equal(r.length, contenu.questions.length);
  const affichees = new Set(parcours(contenu, r));
  contenu.questions.forEach((q, i) => {
    if (!affichees.has(i)) { assert.equal(r[i], null, `${q.id} : masquée mais remplie`); return; }
    const n = q.profil ? contenu.profil[q.profil].length : q.options.length;
    assert.ok(r[i] >= 0 && r[i] < n, `${q.id} : choix ${r[i]} hors liste`);
  });
});

test('adresse de réception des contacts renseignée', () => {
  assert.match(contenu.leads.url, /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/);
});

// --- Mesure d'audience Google ---

test('Google n\'est chargé que par le bandeau de consentement, que la CSP de l\'accueil autorise', () => {
  const lire = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const accueil = lire('index.html');
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(accueil)[1];
  // Hors CSP, aucune page ni aucun script ne nomme Google Analytics : seul js/consentement.js le charge.
  for (const f of ['404.html', 'mentions-legales.html', 'js/main.js', 'js/suivi.js', 'js/rapport.js', 'sw.js']) {
    assert.doesNotMatch(lire(f), /googletagmanager\.com|google-analytics\.com/, f);
  }
  assert.doesNotMatch(accueil.replace(csp, ''), /googletagmanager\.com|google-analytics\.com/);
  assert.match(csp, /script-src [^;]*https:\/\/\*\.googletagmanager\.com/);
  assert.match(csp, /connect-src [^;]*https:\/\/\*\.google-analytics\.com/);
  // Accepter et Refuser sont tous deux présents, et le bandeau est caché tant que le script ne l'affiche pas.
  assert.match(accueil, /<section id="bandeau-consentement"[^>]* hidden/);
  for (const choix of ['accepte', 'refuse']) assert.ok(accueil.includes(`data-consentement="${choix}"`), choix);
  assert.ok(accueil.includes('<script src="js/consentement.js" defer></script>'));
  assert.match(lire('js/consentement.js'), /analytics_storage: 'granted', ad_storage: 'denied'/);
});

// --- Calculs ---

const ex = contenu.exemple.reponses;
const idx = id => contenu.questions.findIndex(q => q.id === id);
// Réponses types pour une activité : 3e option partout, null pour les questions masquées.
const pourActivite = a => {
  const r = contenu.questions.map(() => null);
  r[0] = a; r[1] = 0;
  for (const i of parcours(contenu, r)) if (i > 1) r[i] = 2;
  return r;
};

test('exemple : 168 h par mois et fourchette 49 500 à 91 500 € à 35 €/h', () => {
  const r = rapport(contenu, ex, 35);
  assert.equal(r.total, 168);
  assert.deepEqual(r.euros, { bas: 49500, haut: 91500 });
});

test('exemple : détail cas par cas', () => {
  const parId = Object.fromEntries(lignes(contenu, ex).map(l => [l.id, l.heures]));
  assert.deepEqual(parId, { messages: 76, fiches: 42, ressaisies: 21, reporting: 16, magasins: 9, avis: 4 });
});

test('priorités : un outil du marché passe avant une intégration qui rapporte un peu plus', () => {
  const top = priorites(contenu, lignes(contenu, ex)).map(l => l.id);
  assert.deepEqual(top, ['messages', 'fiches', 'ressaisies']);
});

test('les lignes à 0 h disparaissent (site seul, avis gérés par un outil)', () => {
  const r = [...ex];
  r[idx('magasins')] = 0; // aucun point de vente
  r[idx('avis')] = 3;     // avis : outil dédié
  const ids = lignes(contenu, r).map(l => l.id);
  assert.ok(!ids.includes('magasins') && !ids.includes('avis'));
});

test('risque : compte perso + aucune règle = élevé, charte écrite + outils d\'entreprise = faible', () => {
  const r = [...ex];
  r[idx('usage')] = 1; r[idx('regles')] = 2;
  assert.equal(risque(contenu, r).niveau, 'élevé');
  r[idx('usage')] = 2; r[idx('regles')] = 0;
  assert.equal(risque(contenu, r).niveau, 'faible');
});

test('risque : « personne ne l\'utilise » cite l\'effectif', () => {
  const r = [...ex];
  r[idx('usage')] = 0;
  assert.match(risque(contenu, r).constats[0], /75 salariés/);
});

test('grossiste : les commandes par email et les devis entrent dans le calcul', () => {
  const ids = lignes(contenu, pourActivite(3)).map(l => l.id);
  assert.ok(ids.includes('commandes') && ids.includes('devis'));
  assert.ok(!ids.includes('tickets') && !ids.includes('magasins'));
});

test('éditeur de logiciel : support, documentation, comptes rendus, recherche ; pas de fiches produits', () => {
  const ids = lignes(contenu, pourActivite(4)).map(l => l.id);
  for (const id of ['tickets', 'documentation', 'comptes_rendus', 'recherche']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('fiches') && !ids.includes('avis'));
});

test('changer d\'activité en cours de route ignore les réponses devenues masquées', () => {
  const r = pourActivite(0);          // enseigne : fiches produits remplies
  r[0] = 4;                           // puis la personne revient et choisit éditeur
  assert.equal(valeur(contenu, r, 'fiches'), 0);
  assert.ok(!lignes(contenu, r).some(l => l.id === 'fiches'));
});

test('fourchette arrondie à 500 €', () => {
  const f = fourchette(contenu, 10, 50);
  assert.equal(f.bas % 500, 0);
  assert.equal(f.haut % 500, 0);
});

test('valeur() refuse un id inconnu', () => {
  assert.throws(() => valeur(contenu, ex, 'inconnu'));
});

console.log(`\n${ok} vérifications réussies${process.exitCode ? ', au moins un échec' : ''}.`);
