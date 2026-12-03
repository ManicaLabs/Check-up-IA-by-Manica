// Parcours du Check-up IA v2 : accueil → 12 questions → email → rapport.

import { $, el, vider, copier, annoncer } from './dom.js';
import { rapport as calculer, libelle, nombre, parcours } from './calcul.js';
import { afficher } from './rapport.js';
import * as suivi from './suivi.js';

const ECRANS = ['ecran-accueil', 'ecran-question', 'ecran-email', 'ecran-rapport'];

let contenu = null;
const etat = {
  reponses: [],
  i: 0,
  cout: 35,
  email: '',
  debloque: false,
  demo: false,
  tempsQuestion: Date.now(),
  retours: 0
};

// L'accueil est la page ; les trois autres écrans s'affichent dans la surimpression #parcours.
// À l'ouverture, une entrée est ajoutée à l'historique : le bouton retour du navigateur ferme le test
// et ramène à l'accueil au lieu de quitter le site.
let entreeHistorique = false;

function haut() {
  $('parcours').scrollTop = 0;
}

function montrer(id) {
  const dansParcours = id !== 'ecran-accueil';
  // L'accueil reste affiché sous la surimpression : on retrouve sa position en revenant.
  for (const e of ECRANS) if (e !== 'ecran-accueil') $(e).hidden = e !== id;
  document.body.dataset.ecran = id;
  if (dansParcours) {
    if ($('parcours').hidden) {
      $('parcours').hidden = false;
      document.body.classList.add('parcours-ouvert');
      if (!entreeHistorique) { history.pushState({ parcours: true }, ''); entreeHistorique = true; }
    }
    haut();
  } else {
    $('ecran-accueil').hidden = false;
    $('parcours').hidden = true;
    document.body.classList.remove('parcours-ouvert');
  }
}

/** Ferme le test et revient à l'accueil (par le bouton, la touche Échap ou le retour du navigateur). */
function fermer(depuisHistorique) {
  if ($('parcours').hidden) return;
  if (!depuisHistorique && entreeHistorique) { history.back(); return; } // popstate rappellera fermer(true)
  const ecran = ecranCourant();
  if (!etat.debloque && ecran === 'ecran-question') suivi.compter(`quitter-q-${contenu.questions[etat.i].id}`, `Quitter à la question ${contenu.questions[etat.i].id}`);
  else if (ecran === 'ecran-email') suivi.compter('quitter-email', 'Quitter à l\'étape email');
  else suivi.compter('quitter-rapport', 'Quitter le rapport');
  entreeHistorique = false;
  etat.reponses = [];
  etat.i = 0;
  etat.demo = false;
  montrer('ecran-accueil');
  $('btn-commencer').focus({ preventScroll: true });
}

function ecranCourant() {
  return document.body.dataset.ecran || 'ecran-accueil';
}

function profil() {
  return `${libelle(contenu, etat.reponses, 1)} · ${libelle(contenu, etat.reponses, 0)}`;
}

function options(q) {
  return q.profil ? contenu.profil[q.profil].map(l => [l]) : q.options;
}

// --- Questions ---

function poserQuestion() {
  const q = contenu.questions[etat.i];
  // Avant le choix de l'activité, on annonce la longueur du parcours le plus fréquent.
  const liste = etat.reponses[0] === undefined || etat.reponses[0] === null ? parcours(contenu, [0]) : parcours(contenu, etat.reponses);
  const rang = Math.max(0, liste.indexOf(etat.i));
  $('q-compteur').textContent = `Question ${rang + 1} sur ${liste.length}`;
  $('q-progression').style.width = `${(rang / liste.length) * 100}%`;
  $('q-titre').textContent = q.titre;
  $('q-aide').textContent = q.aide;
  $('q-retour').hidden = rang === 0;

  vider($('q-options')).append(...options(q).map((o, k) =>
    el('button', {
      type: 'button', class: 'option', id: `option-${q.id}-${k}`,
      'aria-pressed': String(etat.reponses[etat.i] === k),
      onclick: () => repondre(k)
    }, o[0])));

  etat.tempsQuestion = Date.now();
  suivi.compter(`q-${q.id}`, `Question affichée : ${q.id}`);
  haut();
  $('q-options').firstElementChild.focus({ preventScroll: true });
}

function repondre(k) {
  etat.reponses[etat.i] = k;
  const liste = parcours(contenu, etat.reponses);
  const suivante = liste[liste.indexOf(etat.i) + 1];
  if (suivante !== undefined) {
    etat.i = suivante;
    poserQuestion();
  } else {
    demanderEmail();
  }
}

// --- Étape email ---

function demanderEmail() {
  const r = calculer(contenu, etat.reponses, etat.cout);
  $('e-heures').textContent = r.total.toLocaleString('fr-FR');
  montrer('ecran-email');
  suivi.compter('email-affiche', 'Étape email affichée');
  $('e-email').focus({ preventScroll: true });
}

const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function donneesLead(r) {
  return {
    type: 'checkup-v2',
    id: suivi.nouvelId(),
    date: new Date().toISOString(),
    email: etat.email,
    prenom: $('e-prenom').value.trim().slice(0, 80),
    entreprise: $('e-entreprise').value.trim().slice(0, 120),
    profil: profil(),
    reponses: parcours(contenu, etat.reponses).map(i => ({ question: contenu.questions[i].titre, reponse: libelle(contenu, etat.reponses, i) })),
    heures: r.total,
    cout_horaire: etat.cout,
    euros: r.euros,
    lignes: r.lignes.map(l => ({ titre: l.titre, heures: l.heures, hypothese: l.hypothese })),
    priorites: r.priorites.map(p => ({ titre: p.titre, heures: p.heures, solution: p.solution, seul: p.seul, sur_mesure: p.sur_mesure, premier_pas: p.premier_pas })),
    risque: { niveau: r.risque.niveau, constats: r.risque.constats },
    plan: r.plan,
    parcours: { secondes: suivi.dureeSecondes(), retours: etat.retours },
    source: suivi.provenance(),
    page: location.href.split('?')[0],
    lien_rdv: contenu.contact.lien_rdv,
    recap: Boolean(contenu.leads.recap_par_mail)
  };
}

function validerEmail(event) {
  event.preventDefault();
  const champ = $('e-email');
  const email = champ.value.trim();
  if (!EMAIL_VALIDE.test(email)) {
    champ.setAttribute('aria-invalid', 'true');
    $('e-erreur').textContent = 'Vérifiez votre adresse email.';
    suivi.compter('email-erreur', 'Email refusé');
    champ.focus();
    return;
  }
  champ.removeAttribute('aria-invalid');
  $('e-erreur').textContent = '';

  // Champ piège invisible : rempli par un robot, rien n'est envoyé.
  const robot = $('e-site').value !== '';
  etat.email = email;
  etat.debloque = true;
  etat.demo = false;
  const r = calculer(contenu, etat.reponses, etat.cout);
  afficherRapport();
  suivi.compter('rapport-debloque', 'Rapport débloqué');
  // Le rapport s'affiche tout de suite ; l'envoi se fait en arrière-plan.
  if (!robot) suivi.envoyerLead(donneesLead(r));
}

// --- Rapport ---

let observateur = null;

function afficherRapport() {
  const r = calculer(contenu, etat.reponses, etat.cout);
  const vus = new Set();
  afficher($('rapport'), r, contenu, {
    get cout() { return etat.cout; },
    set cout(v) { etat.cout = v; },
    profil: profil(),
    demo: etat.demo,
    surCout: v => { suivi.compter('cout-modifie', 'Coût horaire modifié'); suivi.suivreContact('cout_horaire', String(v)); },
    surPrompt: l => { copier(l.prompt, 'Prompt copié'); suivi.compter(`prompt-copie-${l.id}`, `Prompt copié : ${l.titre}`); suivi.suivreContact('prompt_copie', l.titre); },
    surOuverture: l => suivi.suivreContact('prompt_ouvert', l.titre),
    surRdv: (lieu) => { suivi.compter('rdv', 'Clic : prendre 30 minutes' + (lieu ? ' (' + lieu + ')' : '')); suivi.suivreContact('rdv_clic'); }
  });
  $('barre-heures').textContent = `${r.total.toLocaleString('fr-FR')} h par mois récupérables`;
  montrer('ecran-rapport');

  if (observateur) observateur.disconnect();
  observateur = new IntersectionObserver(entrees => {
    for (const e of entrees) {
      const nom = e.target.dataset.section;
      if (!e.isIntersecting || vus.has(nom) || etat.demo) continue;
      vus.add(nom);
      suivi.compter(`section-${nom}`, `Partie lue : ${nom}`);
      suivi.suivreContact('partie_lue', nom);
    }
  }, { threshold: 0.15 });
  document.querySelectorAll('#rapport [data-section]').forEach(s => observateur.observe(s));
}

async function telechargerRapport() {
  const bouton = $('btn-telecharger');
  const libelleInitial = bouton.textContent;
  bouton.disabled = true;
  bouton.textContent = 'Préparation du PDF…';
  try {
    const { telecharger } = await import('./pdf.js');
    const r = calculer(contenu, etat.reponses, etat.cout);
    await telecharger(r, contenu, { cout: etat.cout, profil: profil() });
    suivi.compter('rapport-telecharge', 'Rapport téléchargé (PDF)');
    suivi.suivreContact('rapport_telecharge');
  } catch (e) {
    annoncer('Le téléchargement n\'a pas abouti. Réessayez.');
  } finally {
    bouton.disabled = false;
    bouton.textContent = libelleInitial;
  }
}

function recommencer() {
  suivi.compter('recommencer', 'Refaire le check-up');
  suivi.suivreContact('recommencer');
  fermer(false);
}

// --- Aperçu du rapport sur l'accueil (calculé sur les réponses fictives de l'exemple) ---

function apercu() {
  const r = calculer(contenu, contenu.exemple.reponses, contenu.hypotheses.cout_horaire);
  const max = Math.max(1, ...r.lignes.map(l => l.heures));
  $('apercu-heures').textContent = nombre(r.total);
  $('apercu-euros').textContent = `soit ${nombre(r.euros.bas)} à ${nombre(r.euros.haut)} € par an`;
  vider($('apercu-barres')).append(...r.lignes.slice(0, 4).map(l =>
    el('div', { class: 'apercu-ligne' },
      el('b', {}, l.titre),
      el('span', {}, `${nombre(l.heures)} h`),
      el('div', { class: 'piste' }, el('i', { class: l.marche ? '' : 'integration', style: { width: `${(l.heures / max) * 100}%` } })))));
}

// --- Démarrage ---

function commencer() {
  etat.demo = false;
  etat.i = 0;
  montrer('ecran-question');
  suivi.compter('debut', 'Check-up commencé');
  poserQuestion();
}

function brancher() {
  const voirExemple = () => {
    etat.demo = true;
    etat.reponses = [...contenu.exemple.reponses];
    suivi.compter('exemple', 'Exemple de rapport ouvert');
    afficherRapport();
  };
  $('btn-commencer').addEventListener('click', commencer);
  $('btn-commencer-2').addEventListener('click', () => { suivi.compter('debut-bas-de-page', 'Commencer (bas de page)'); commencer(); });
  $('btn-commencer-entete').addEventListener('click', () => { suivi.compter('debut-entete', 'Commencer (en-tête)'); commencer(); });
  $('btn-exemple').addEventListener('click', voirExemple);
  $('btn-exemple-2').addEventListener('click', voirExemple);
  $('q-retour').addEventListener('click', () => {
    const liste = parcours(contenu, etat.reponses);
    const rang = liste.indexOf(etat.i);
    if (rang <= 0) return;
    etat.retours += 1;
    etat.i = liste[rang - 1];
    poserQuestion();
  });
  $('e-retour').addEventListener('click', () => {
    etat.retours += 1;
    const liste = parcours(contenu, etat.reponses);
    etat.i = liste[liste.length - 1];
    montrer('ecran-question');
    poserQuestion();
  });
  $('form-email').addEventListener('submit', validerEmail);
  $('btn-quitter').addEventListener('click', () => fermer(false));
  addEventListener('popstate', () => { if (entreeHistorique) { entreeHistorique = false; fermer(true); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('parcours').hidden) fermer(false); });
  $('btn-telecharger').addEventListener('click', telechargerRapport);
  $('btn-rdv').href = contenu.contact.lien_rdv;
  $('btn-rdv').addEventListener('click', () => { suivi.compter('rdv', 'Clic : prendre 30 minutes (barre)'); suivi.suivreContact('rdv_clic'); });
  $('btn-refaire').addEventListener('click', recommencer);

  // Abandon : la page passe en arrière-plan avant le rapport. Anonyme : on note seulement l'étape.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || etat.debloque) return;
    const ecran = ecranCourant();
    if (ecran === 'ecran-question') suivi.compter(`abandon-q-${contenu.questions[etat.i].id}`, `Abandon à la question ${contenu.questions[etat.i].id}`);
    else if (ecran === 'ecran-email') suivi.compter('abandon-email', 'Abandon à l\'étape email');
  });
}

async function demarrer() {
  suivi.compterPageVue();
  try {
    const reponse = await fetch('data/contenu.json', { cache: 'no-cache' });
    contenu = await reponse.json();
  } catch (e) {
    $('erreur-chargement').hidden = false;
    return;
  }
  etat.cout = contenu.hypotheses.cout_horaire;
  suivi.configurer(contenu.leads.url);
  suivi.renvoyerLeadEnAttente();
  brancher();
  apercu();
  $('btn-commencer').disabled = false;
  $('btn-commencer-2').disabled = false;
  $('btn-commencer-entete').disabled = false;
  // Lien direct depuis manica.fr (?demarrer) : la première question s'ouvre sans passer par l'accueil.
  // Quitter ou revenir en arrière ramène alors à l'accueil du check-up.
  const params = new URLSearchParams(location.search);
  if (params.has('demarrer')) {
    // On retire « demarrer » de l'adresse (les UTM restent) : recharger l'accueil ne relance pas le test.
    params.delete('demarrer');
    history.replaceState(null, '', location.pathname + (params.toString() ? `?${params}` : '') + location.hash);
    suivi.compter('debut-lien-direct', 'Check-up ouvert par un lien direct');
    commencer();
  }
}

demarrer();
