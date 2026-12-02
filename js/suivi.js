// Suivi du parcours.
// - GoatCounter (anonyme, sans donnée personnelle) : pages vues, question atteinte, abandon, clics.
//   Les taux d'abandon question par question se lisent dans GoatCounter (chemins v2/…).
// - Application web Apps Script (docs/V2.md) : le contact et ses réponses, puis ce qu'il fait dans son rapport.
//   Rien d'identifiant ne part avant que la personne ait donné son email.

const CLE_ATTENTE = 'checkup-ia:v2:lead-en-attente';

// Hors de checkup-ia.manica.fr (aperçu d'une branche, test en local), rien n'est compté ni envoyé.
const PRODUCTION = location.hostname === 'checkup-ia.manica.fr';

const session = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const debut = Date.now();
let leadId = null;
let urlLeads = '';

export function configurer(url) {
  urlLeads = PRODUCTION ? (url || '') : '';
}

/** Événement anonyme vers GoatCounter. Ne doit jamais gêner le test. */
export function compter(chemin, titre) {
  if (!PRODUCTION) return;
  try {
    const gc = window.goatcounter;
    if (gc && typeof gc.count === 'function') gc.count({ path: `v2/${chemin}`, title: titre || chemin, event: true });
  } catch (e) { /* mesure indisponible */ }
}

/** Page vue, comptée une fois la page visible (même logique que la v1). */
export function compterPageVue() {
  const go = () => {
    if (!PRODUCTION) return;
    try {
      const gc = window.goatcounter;
      if (gc && typeof gc.count === 'function') gc.count({ path: '/', title: 'Check-up IA' });
    } catch (e) { /* mesure indisponible */ }
  };
  addEventListener('load', () => {
    if (document.visibilityState === 'visible') return go();
    const quandVisible = () => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', quandVisible);
      go();
    };
    document.addEventListener('visibilitychange', quandVisible);
  });
}

/** Paramètres de provenance (utm_*, ref) et contexte. */
export function provenance() {
  const qs = new URLSearchParams(location.search);
  const source = {};
  for (const [k, v] of qs) if (/^utm_|^ref$/.test(k)) source[k] = v.slice(0, 200);
  if (document.referrer) source.referrer = document.referrer.slice(0, 200);
  return source;
}

export function dureeSecondes() {
  return Math.round((Date.now() - debut) / 1000);
}

function avecDelai(ms) {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

// Corps en text/plain : requête simple, sans pré-vérification CORS, acceptée par Apps Script.
async function poster(donnees) {
  if (!urlLeads) return false;
  const options = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(donnees) };
  try {
    const r = await fetch(urlLeads, { ...options, signal: avecDelai(15000) });
    const json = await r.json();
    if (json && json.ok) return true;
  } catch (e) { /* réponse illisible : nouvel essai sans la lire */ }
  try {
    await fetch(urlLeads, { ...options, mode: 'no-cors', signal: avecDelai(15000) });
    return true;
  } catch (e) {
    return false;
  }
}

function lireAttente() {
  try { return JSON.parse(localStorage.getItem(CLE_ATTENTE) || 'null'); } catch (e) { return null; }
}
function ecrireAttente(v) {
  try { v ? localStorage.setItem(CLE_ATTENTE, JSON.stringify(v)) : localStorage.removeItem(CLE_ATTENTE); } catch (e) { /* stockage bloqué */ }
}

/** Envoie le contact. En cas d'échec réseau, il est gardé et renvoyé à la visite suivante. */
export async function envoyerLead(donnees) {
  leadId = donnees.id;
  const ok = await poster(donnees);
  if (ok) compter('lead-envoye', 'Lead envoyé');
  else { ecrireAttente(donnees); compter('lead-echec', 'Échec d\'envoi du lead'); }
  return ok;
}

export async function renvoyerLeadEnAttente() {
  const d = lireAttente();
  if (d && d.email && await poster(d)) ecrireAttente(null);
}

export function nouvelId() {
  return `v2-${session}`;
}

/**
 * Ce que fait la personne dans son rapport, une fois son email donné :
 * une ligne par action dans l'onglet « Suivi v2 », rattachée au contact par son id.
 */
export function suivreContact(action, detail) {
  if (!leadId || !urlLeads) return;
  const corps = JSON.stringify({ type: 'checkup-v2-suivi', id: leadId, action, detail: detail || '', secondes: dureeSecondes() });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(urlLeads, new Blob([corps], { type: 'text/plain;charset=utf-8' }))) return;
  } catch (e) { /* on passe par fetch */ }
  fetch(urlLeads, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: corps }).catch(() => {});
}
