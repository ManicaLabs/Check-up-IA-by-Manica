/**
 * Check-up IA by Manica — réception des contacts (leads) dans une Google Sheet.
 *
 * Installation : voir docs/LEADS.md (5 minutes, une seule fois).
 * Le test (index.html) envoie un POST JSON (Content-Type text/plain) à l'URL de cette application web,
 * renseignée dans config.json → leads.url.
 *
 * À chaque contact :
 *   1. une ligne est ajoutée dans l'onglet ONGLET de la feuille (créé au besoin) ;
 *   2. une notification mise en forme est envoyée à NOTIFIER : coordonnées, score, axes, priorités et
 *      corrigé complet, avec le diagnostic en PDF joint (pour le suivi) ;
 *   3. si ENVOYER_RECAP et que le test l'annonce (recap = true), le visiteur reçoit son diagnostic complet
 *      par e-mail, avec le même PDF.
 * Un même id n'est jamais enregistré deux fois (le test peut renvoyer un contact après une coupure réseau).
 */

const NOTIFIER = 'hello@manica.fr';        // destinataire des notifications ('' pour aucune)
const ENVOYER_RECAP = true;                // e-mail récapitulatif au visiteur
const JOINDRE_PDF = true;                  // diagnostic en PDF joint aux deux e-mails
const EXPEDITEUR_NOM = 'Cédric Delalande — Manica';
const REPONDRE_A = 'hello@manica.fr';
const ONGLET = 'Leads';

// Demandes du formulaire de contact de manica.fr (envoyées par le serveur du site, public/api/contact.php).
// Elles vont dans un onglet séparé. Si le site le demande (notifier = true), le script envoie aussi le courriel de
// notification à NOTIFIER depuis Google Workspace (signé DKIM, réponse directe à la personne) ; le serveur du site
// n'envoie alors plus rien lui-même et ne garde son propre envoi (OVH) qu'en secours.
// CLE_CONTACT_SITE doit être identique à « leads_cle » dans www/api/_lib/config.php ; vide = demandes du site refusées.
// Ce dépôt est public : renseigner la clé SEULEMENT dans l'éditeur Apps Script, jamais dans ce fichier versionné.
const ONGLET_CONTACTS = 'Contacts site';
const CLE_CONTACT_SITE = '';
const COLONNES_CONTACTS = [
  'Date', 'Nom', 'E-mail', 'Entreprise', 'Sujet', 'Structure', 'Échéance', 'Comment nous a connus', 'Message',
  'Page d\'origine', 'Paramètres', 'Courriel', 'Id'
];

const COLONNES = [
  'Date', 'Nom', 'E-mail', 'Profil', 'Métier précisé', 'Score', 'Niveau', 'Bonnes réponses',
  'Axes', 'Priorités', 'Réponses', 'Accepte lives et contenus', 'Source', 'Page', 'Id'
];

// Couleurs de la charte (index.html).
const C = { navy: '#101B33', slate: '#2C3E5C', amber: '#E8874A', paper: '#F7F5F1', muted: '#4A566D', line: '#D9D4CA',
  ok: '#1D6940', okBg: '#E3F0E7', ko: '#9E3D2B', koBg: '#F6E4DF', mid: '#2C3E5C', midBg: '#E6EAF1' };

function doPost(e) {
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.type === 'contact-site') return contactSite_(d);
    if (d.type === 'checkup-v2') return checkupV2_(d);
    if (d.type === 'checkup-v2-suivi') return suiviV2_(d);
    const email = String(d.email || '').trim().slice(0, 120);
    const nom = String(d.nom || '').trim().slice(0, 80);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || nom.length < 2) return repondre({ ok: false, erreur: 'champs' });

    const verrou = LockService.getScriptLock();
    verrou.waitLock(10000);
    let nouveau = false;
    try {
      const feuille = onglet_();
      const id = String(d.id || '').slice(0, 60);
      if (!id || !dejaRecu_(feuille, id)) {
        feuille.appendRow([
          new Date(),
          nom,
          email,
          texte_(d.profil),
          texte_(d.precision),
          Number(d.score) || 0,
          texte_(d.niveau),
          `${Number(d.bonnes) || 0} / ${Number(d.total) || 0}`,
          axes_(d).map(a => `${a.libelle} : ${a.pct} %`).join('\n'),
          priorites_(d).map((p, i) => `${i + 1}. ${p.titre}`).join('\n'),
          reponses_(d).map((r, i) => `${i + 1}. ${r.juste ? '✓' : '✗'} [${r.axe}] ${r.question}\n   → ${r.reponse}${r.juste ? '' : `\n   ✓ ${r.bonne}`}`).join('\n').slice(0, 45000),
          d.optin ? 'oui' : 'non',
          source_(d),
          texte_(d.page),
          id
        ].map(protegerFormule_));
        nouveau = true;
      }
    } finally {
      verrou.releaseLock();
    }

    if (nouveau) {
      const pdf = JOINDRE_PDF ? pdf_(d, nom) : null;
      if (NOTIFIER) essayer_(() => notifier_(d, nom, email, pdf));
      if (ENVOYER_RECAP && d.recap) essayer_(() => envoyerRecap_(d, nom, email, pdf));
    }
    return repondre({ ok: true });
  } catch (err) {
    console.error(err);
    return repondre({ ok: false, erreur: 'serveur' });
  }
}

// Demande du formulaire de contact de manica.fr : une ligne dans l'onglet « Contacts site », rien d'autre.
function contactSite_(d) {
  if (!CLE_CONTACT_SITE || String(d.cle || '') !== CLE_CONTACT_SITE) return repondre({ ok: false, erreur: 'cle' });
  const email = String(d.email || '').trim().slice(0, 160);
  const nom = String(d.nom || '').trim().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || nom.length < 1) return repondre({ ok: false, erreur: 'champs' });
  const verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    const classeur = SpreadsheetApp.getActiveSpreadsheet();
    let feuille = classeur.getSheetByName(ONGLET_CONTACTS);
    if (!feuille) {
      feuille = classeur.insertSheet(ONGLET_CONTACTS);
      feuille.appendRow(COLONNES_CONTACTS);
      feuille.setFrozenRows(1);
      feuille.getRange(1, 1, 1, COLONNES_CONTACTS.length).setFontWeight('bold');
    }
    const id = String(d.id || '').slice(0, 60);
    const derniere = feuille.getLastRow();
    if (id && derniere >= 2) {
      const debut = Math.max(2, derniere - 199);
      const ids = feuille.getRange(debut, COLONNES_CONTACTS.length, derniere - debut + 1, 1).getValues();
      if (ids.some(([v]) => v === id)) return repondre({ ok: true, doublon: true, notifie: true });
    }
    let notifie = false;
    if (d.notifier && NOTIFIER) {
      try {
        MailApp.sendEmail({
          to: NOTIFIER,
          replyTo: email,
          name: 'Site manica.fr',
          subject: texte_(d.courriel_sujet, 200) || `Demande site manica.fr : ${nom}`,
          body: texte_(d.courriel_corps, 8000)
        });
        notifie = true;
      } catch (err) {
        console.error(err);
      }
    }
    feuille.appendRow([
      new Date(), nom, email, texte_(d.entreprise, 160), texte_(d.sujet), texte_(d.structure), texte_(d.echeance),
      texte_(d.connu_par), texte_(d.message, 4000), texte_(d.page), texte_(d.parametres, 300),
      d.notifier ? (notifie ? 'envoyé par Google' : 'échec Google, secours OVH') : texte_(d.courriel, 20), id
    ].map(protegerFormule_));
    return repondre({ ok: true, notifie: notifie });
  } finally {
    verrou.releaseLock();
  }
}

// Ouvrir l'URL dans un navigateur affiche ce message : utile pour vérifier le déploiement.
function doGet() {
  return repondre({ ok: true, service: 'Check-up IA by Manica — réception des contacts' });
}

function repondre(objet) {
  return ContentService.createTextOutput(JSON.stringify(objet)).setMimeType(ContentService.MimeType.JSON);
}

function onglet_() {
  const classeur = SpreadsheetApp.getActiveSpreadsheet();
  let feuille = classeur.getSheetByName(ONGLET);
  if (!feuille) {
    feuille = classeur.insertSheet(ONGLET);
    feuille.appendRow(COLONNES);
    feuille.setFrozenRows(1);
    feuille.getRange(1, 1, 1, COLONNES.length).setFontWeight('bold');
  }
  return feuille;
}

function dejaRecu_(feuille, id) {
  const derniere = feuille.getLastRow();
  if (derniere < 2) return false;
  const debut = Math.max(2, derniere - 199);
  const ids = feuille.getRange(debut, COLONNES.length, derniere - debut + 1, 1).getValues();
  return ids.some(([v]) => v === id);
}

// --- Lecture prudente des données reçues ---

function texte_(v, max) {
  return String(v === undefined || v === null ? '' : v).slice(0, max || 500);
}

function axes_(d) {
  return (Array.isArray(d.axes) ? d.axes : []).slice(0, 10)
    .map(a => ({ libelle: texte_(a.libelle, 80), pct: Number(a.pct) || 0 }));
}

function priorites_(d) {
  return (Array.isArray(d.priorites) ? d.priorites : []).slice(0, 5)
    .map(p => ({ titre: texte_(p.titre, 150), texte: texte_(p.texte, 1000) }));
}

function reponses_(d) {
  return (Array.isArray(d.reponses) ? d.reponses : []).slice(0, 30).map(r => ({
    id: texte_(r.id, 30),
    juste: Boolean(r.juste),
    axe: texte_(r.axe, 80),
    question: texte_(r.question, 400) || texte_(r.id, 30),
    reponse: texte_(r.reponse, 300),
    bonne: texte_(r.bonne, 300),
    explication: texte_(r.explication, 1000)
  }));
}

function source_(d) {
  return Object.entries(d.source || {}).slice(0, 10).map(([k, v]) => `${texte_(k, 30)}=${texte_(v, 200)}`).join(' ; ');
}

// Une valeur saisie qui commence par = + - @ serait interprétée comme une formule : on la neutralise.
function protegerFormule_(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v;
}

function html_(v) {
  return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function essayer_(fn) {
  try { fn(); } catch (err) { console.error(err); }
}

// --- Contenu du diagnostic (HTML commun aux e-mails et au PDF) ---

function ton_(pct) {
  if (pct >= 60) return { fg: C.ok, bg: C.okBg, libelle: 'Acquis' };
  if (pct >= 30) return { fg: C.mid, bg: C.midBg, libelle: 'En cours' };
  return { fg: C.ko, bg: C.koBg, libelle: 'À renforcer' };
}

function blocDiagnostic_(d) {
  const score = Number(d.score) || 0;
  const reponses = reponses_(d);
  const ratees = reponses.filter(r => !r.juste).length;
  const h2 = t => `<h2 style="font-size:18px;color:${C.navy};margin:28px 0 10px;border-bottom:2px solid ${C.amber};padding-bottom:4px">${t}</h2>`;

  const axes = axes_(d).map(a => {
    const t = ton_(a.pct);
    return `<tr>
      <td style="padding:6px 8px 6px 0;color:${C.navy}">${html_(a.libelle)}</td>
      <td style="padding:6px 8px;width:45%"><div style="background:${C.line};border-radius:4px;height:8px"><div style="background:${t.fg};width:${Math.max(2, Math.min(100, a.pct))}%;height:8px;border-radius:4px"></div></div></td>
      <td style="padding:6px 0 6px 8px;white-space:nowrap;text-align:right"><strong>${a.pct} %</strong> <span style="background:${t.bg};color:${t.fg};font-size:12px;padding:2px 6px;border-radius:10px">${t.libelle}</span></td>
    </tr>`;
  }).join('');

  const priorites = priorites_(d).map((p, i) => `
    <div style="margin:0 0 12px;padding:10px 12px;background:${C.paper};border-left:3px solid ${C.amber}">
      <div style="font-weight:bold;color:${C.navy}">${i + 1}. ${html_(p.titre)}</div>
      <div style="margin-top:4px;color:${C.slate}">${html_(p.texte)}</div>
    </div>`).join('');

  const corrige = reponses.map((r, i) => `
    <div style="margin:0 0 14px;padding:10px 12px;border:1px solid ${C.line};border-left:4px solid ${r.juste ? C.ok : C.ko};border-radius:4px">
      <div style="font-size:12px;color:${C.muted}">Question ${i + 1} · ${html_(r.axe)} · <strong style="color:${r.juste ? C.ok : C.ko}">${r.juste ? '✓ Juste' : '✗ À revoir'}</strong></div>
      <div style="font-weight:bold;color:${C.navy};margin:4px 0 6px">${html_(r.question)}</div>
      <div>Réponse donnée : <span style="color:${r.juste ? C.ok : C.ko}">${html_(r.reponse)}</span></div>
      ${r.juste ? '' : `<div>Bonne réponse : <span style="color:${C.ok}">${html_(r.bonne)}</span></div>`}
      ${r.explication ? `<div style="margin-top:6px;color:${C.slate};font-size:14px">${html_(r.explication)}</div>` : ''}
    </div>`).join('');

  return `
    <div style="text-align:center;padding:18px;background:${C.paper};border-radius:8px">
      <div style="font-size:40px;font-weight:bold;color:${C.navy};line-height:1">${score}<span style="font-size:18px;color:${C.muted}"> /100</span></div>
      <div style="margin-top:6px;color:${C.slate}">Niveau <strong>${html_(texte_(d.niveau, 40))}</strong> · ${Number(d.bonnes) || 0} bonne(s) réponse(s) sur ${Number(d.total) || 0}</div>
    </div>
    ${h2('Détail par axe')}
    <table style="width:100%;border-collapse:collapse;font-size:15px">${axes}</table>
    ${h2('Vos 3 priorités')}
    ${priorites}
    ${h2(`Le corrigé, question par question${ratees ? ` (${ratees} à revoir)` : ''}`)}
    ${corrige}`;
}

function page_(titre, contenu) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${html_(titre)}</title></head>
  <body style="margin:0;padding:0;background:#ffffff">
    <div style="max-width:640px;margin:0 auto;padding:20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:${C.navy}">
      ${contenu}
      <p style="margin-top:28px;font-size:12px;color:${C.muted}">Check-up IA by Manica · <a href="https://manica.fr" style="color:${C.muted}">manica.fr</a></p>
    </div>
  </body></html>`;
}

function pdf_(d, nom) {
  try {
    const date = Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy');
    const contenu = `
      <h1 style="font-size:22px;color:${C.navy};margin:0 0 4px">Check-up IA — diagnostic</h1>
      <p style="margin:0 0 18px;color:${C.muted}">${html_(nom)} · ${html_(texte_(d.profil, 120))} · ${date}</p>
      ${blocDiagnostic_(d)}`;
    return Utilities.newBlob(page_('Check-up IA', contenu), 'text/html', 'diagnostic.html')
      .getAs('application/pdf')
      .setName(`Check-up IA - ${nom.replace(/[\\/:*?"<>|]/g, '')}.pdf`);
  } catch (err) {
    console.error(err);
    return null;   // l'e-mail part quand même, sans pièce jointe
  }
}

// --- E-mails ---

function notifier_(d, nom, email, pdf) {
  const score = Number(d.score) || 0;
  const src = source_(d) || 'directe';
  const fiche = [
    ['Contact', `<a href="mailto:${html_(email)}">${html_(nom)} &lt;${html_(email)}&gt;</a>`],
    ['Profil', html_(texte_(d.profil, 120))],
    ['Lives et contenus', d.optin ? '<strong>oui</strong>' : 'non'],
    ['Source', html_(src)],
    ['Feuille', `<a href="${SpreadsheetApp.getActiveSpreadsheet().getUrl()}">ouvrir la feuille des leads</a>`]
  ].map(([k, v]) => `<tr><td style="padding:3px 12px 3px 0;color:${C.muted};white-space:nowrap">${k}</td><td style="padding:3px 0">${v}</td></tr>`).join('');

  const contenu = `
    <h1 style="font-size:20px;color:${C.navy};margin:0 0 12px">Nouveau Check-up IA : ${html_(nom)}</h1>
    <table style="border-collapse:collapse;font-size:15px;margin-bottom:18px">${fiche}</table>
    ${blocDiagnostic_(d)}`;

  const texte = [
    `${nom} <${email}>`,
    `Profil : ${texte_(d.profil)}`,
    `Score : ${score}/100 (niveau ${texte_(d.niveau)})`,
    '',
    ...reponses_(d).map((r, i) => `${i + 1}. ${r.juste ? 'juste' : 'faux'} — ${r.question}\n   Réponse : ${r.reponse}${r.juste ? '' : `\n   Bonne réponse : ${r.bonne}`}`),
    '',
    `Lives et contenus : ${d.optin ? 'oui' : 'non'}`,
    `Source : ${src}`
  ].join('\n');

  MailApp.sendEmail({
    to: NOTIFIER,
    replyTo: email,
    subject: `Check-up IA : ${nom} — ${score}/100 (${texte_(d.profil)})`,
    body: texte,
    htmlBody: page_('Nouveau Check-up IA', contenu),
    attachments: pdf ? [pdf] : []
  });
}

function envoyerRecap_(d, nom, email, pdf) {
  const prenom = nom.split(/\s+/)[0];
  const score = Number(d.score) || 0;
  const lien = texte_(d.lien_rdv);
  const bouton = /^https:\/\//.test(lien)
    ? `<p style="text-align:center;margin:24px 0"><a href="${html_(lien)}" style="display:inline-block;background:${C.amber};color:${C.navy};font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:24px">Réserver mon échange offert (30 min)</a></p>`
    : '';

  const contenu = `
    <p>Bonjour ${html_(prenom)},</p>
    <p>Merci d'avoir fait le Check-up IA by Manica. Voici votre diagnostic complet${pdf ? ', également en PDF joint pour le garder ou le transmettre' : ''}.</p>
    ${blocDiagnostic_(d)}
    ${h2Simple_('On en parle 30 minutes ?')}
    <p>L'échange est offert et sans engagement, et part de vos résultats : j'aurai votre diagnostic sous les yeux.</p>
    ${bouton}
    <p>Vous pouvez aussi simplement répondre à cet e-mail.</p>
    <p>Cédric Delalande<br><span style="color:${C.muted}">Manica — IA utile et accompagnée</span></p>`;

  const texte = [
    `Bonjour ${prenom},`,
    '',
    'Merci d\'avoir fait le Check-up IA by Manica. Voici votre diagnostic.',
    '',
    `Votre score : ${score}/100 (niveau ${texte_(d.niveau)})`,
    '',
    'Par axe :',
    ...axes_(d).map(a => `- ${a.libelle} : ${a.pct} %`),
    '',
    'Vos 3 priorités :',
    ...priorites_(d).map((p, i) => `${i + 1}. ${p.titre}\n${p.texte}`),
    '',
    'Le corrigé :',
    ...reponses_(d).map((r, i) => `${i + 1}. ${r.question}\n   Votre réponse : ${r.reponse}${r.juste ? ' (juste)' : `\n   Bonne réponse : ${r.bonne}`}\n   ${r.explication}`),
    '',
    'On en parle 30 minutes ? L\'échange est offert et sans engagement, et part de vos résultats :',
    lien,
    '',
    'Vous pouvez aussi simplement répondre à cet e-mail.',
    '',
    'Cédric Delalande',
    'Manica — IA utile et accompagnée'
  ].join('\n');

  MailApp.sendEmail({
    to: email,
    replyTo: REPONDRE_A,
    name: EXPEDITEUR_NOM,
    subject: `Votre Check-up IA : ${score}/100`,
    body: texte,
    htmlBody: page_('Votre Check-up IA', contenu),
    attachments: pdf ? [pdf] : []
  });
}

function h2Simple_(t) {
  return `<h2 style="font-size:18px;color:${C.navy};margin:28px 0 10px;border-bottom:2px solid ${C.amber};padding-bottom:4px">${html_(t)}</h2>`;
}

// À lancer une fois depuis l'éditeur (bouton Exécuter) pour accorder les autorisations et créer l'onglet.
function installer() {
  onglet_();
  console.log('Onglet prêt : ' + SpreadsheetApp.getActiveSpreadsheet().getUrl());
}

// À lancer depuis l'éditeur pour recevoir un exemple des deux e-mails (sur NOTIFIER), sans toucher à la feuille.
function testerEmails() {
  const d = {
    nom: 'Test Manica', email: NOTIFIER, profil: 'Dirigeant·e', score: 60, niveau: 'Pratiquant', bonnes: 6, total: 10, optin: true,
    axes: [{ libelle: 'Fondamentaux', pct: 100 }, { libelle: 'Usages concrets', pct: 50 }, { libelle: 'Limites & fiabilité', pct: 0 }],
    priorites: [{ titre: 'Encadrer la fiabilité', texte: 'Définissez, par type d’usage, le niveau de contrôle attendu.' }],
    reponses: [
      { id: 'x-01', juste: true, axe: 'Fondamentaux', question: 'Question juste ?', reponse: 'La bonne', explication: 'Explication.' },
      { id: 'x-02', juste: false, axe: 'Limites & fiabilité', question: 'Question ratée ?', reponse: 'Mauvaise', bonne: 'La bonne', explication: 'Explication.' }
    ],
    source: { utm_source: 'test' }, lien_rdv: 'https://manica.fr', recap: true
  };
  const pdf = JOINDRE_PDF ? pdf_(d, d.nom) : null;
  notifier_(d, d.nom, NOTIFIER, pdf);
  envoyerRecap_(d, d.nom, NOTIFIER, pdf);
}

// =====================================================================================================
// Check-up IA v2 (dossier v2/) : rapport chiffré. Voir docs/V2.md.
// Deux onglets : « Leads v2 » (un contact par ligne) et « Suivi v2 » (ce que le contact fait dans son rapport).
// =====================================================================================================

const ONGLET_V2 = 'Leads v2';
const COLONNES_V2 = [
  'Date', 'E-mail', 'Prénom', 'Entreprise', 'Profil', 'Heures par mois', 'Coût horaire', 'Euros par an',
  'Priorités', 'Risque', 'Réponses', 'Durée (s)', 'Retours en arrière', 'Source', 'Page', 'Id'
];
const ONGLET_SUIVI_V2 = 'Suivi v2';
const COLONNES_SUIVI_V2 = ['Date', 'E-mail', 'Action', 'Détail', 'Secondes depuis l\'arrivée', 'Id'];

function ongletAvec_(nom, colonnes) {
  const classeur = SpreadsheetApp.getActiveSpreadsheet();
  let feuille = classeur.getSheetByName(nom);
  if (!feuille) {
    feuille = classeur.insertSheet(nom);
    feuille.appendRow(colonnes);
    feuille.setFrozenRows(1);
    feuille.getRange(1, 1, 1, colonnes.length).setFontWeight('bold');
  }
  return feuille;
}

// Cherche un id dans la dernière colonne des 500 dernières lignes ; renvoie la ligne trouvée ou null.
function ligneParId_(feuille, nbColonnes, id) {
  const derniere = feuille.getLastRow();
  if (!id || derniere < 2) return null;
  const debut = Math.max(2, derniere - 499);
  const valeurs = feuille.getRange(debut, 1, derniere - debut + 1, nbColonnes).getValues();
  return valeurs.find(l => l[nbColonnes - 1] === id) || null;
}

const nombreFr_ = n => Math.round(Number(n) || 0).toLocaleString('fr-FR');
const liste_ = (v, max) => (Array.isArray(v) ? v.slice(0, max || 20) : []);

function checkupV2_(d) {
  const email = String(d.email || '').trim().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return repondre({ ok: false, erreur: 'champs' });
  const id = texte_(d.id, 60);
  const prenom = texte_(d.prenom, 80).trim();

  const verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  let nouveau = false;
  try {
    const feuille = ongletAvec_(ONGLET_V2, COLONNES_V2);
    if (!id || !ligneParId_(feuille, COLONNES_V2.length, id)) {
      const euros = d.euros || {};
      feuille.appendRow([
        new Date(),
        email,
        prenom,
        texte_(d.entreprise, 120),
        texte_(d.profil, 120),
        Number(d.heures) || 0,
        Number(d.cout_horaire) || 0,
        `${nombreFr_(euros.bas)} à ${nombreFr_(euros.haut)} €`,
        liste_(d.priorites, 3).map((p, i) => `${i + 1}. ${texte_(p.titre, 80)} (${Number(p.heures) || 0} h/mois)`).join('\n'),
        texte_(d.risque && d.risque.niveau, 20),
        liste_(d.reponses, 20).map((r, i) => `${i + 1}. ${texte_(r.question, 160)}\n   → ${texte_(r.reponse, 120)}`).join('\n').slice(0, 45000),
        Number(d.parcours && d.parcours.secondes) || 0,
        Number(d.parcours && d.parcours.retours) || 0,
        source_(d),
        texte_(d.page, 200),
        id
      ].map(protegerFormule_));
      nouveau = true;
    }
  } finally {
    verrou.releaseLock();
  }

  if (nouveau) {
    if (NOTIFIER) essayer_(() => notifierV2_(d, email, prenom));
    if (ENVOYER_RECAP && d.recap) essayer_(() => recapV2_(d, email, prenom));
  }
  return repondre({ ok: true });
}

function suiviV2_(d) {
  const id = texte_(d.id, 60);
  if (!/^v2-[a-z0-9]+$/.test(id)) return repondre({ ok: false, erreur: 'id' });
  const verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    const lead = ligneParId_(ongletAvec_(ONGLET_V2, COLONNES_V2), COLONNES_V2.length, id);
    if (!lead) return repondre({ ok: false, erreur: 'inconnu' });
    ongletAvec_(ONGLET_SUIVI_V2, COLONNES_SUIVI_V2).appendRow([
      new Date(), lead[1], texte_(d.action, 40), texte_(d.detail, 120), Number(d.secondes) || 0, id
    ].map(protegerFormule_));
  } finally {
    verrou.releaseLock();
  }
  return repondre({ ok: true });
}

// --- E-mails v2 ---

function blocRapportV2_(d) {
  const euros = d.euros || {};
  const lignes = liste_(d.lignes, 10).map(l =>
    `<tr><td style="padding:6px 0;border-bottom:1px solid ${C.line}">${html_(texte_(l.titre, 80))}<br><span style="font-size:12px;color:${C.muted}">${html_(texte_(l.hypothese, 160))}</span></td>
     <td style="padding:6px 0;border-bottom:1px solid ${C.line};text-align:right;white-space:nowrap"><b>${Number(l.heures) || 0} h/mois</b></td></tr>`).join('');
  const prios = liste_(d.priorites, 3).map((p, i) => `
    <div style="margin:0 0 14px;padding:14px 16px;border:1px solid ${C.line};border-radius:12px">
      <p style="margin:0 0 6px"><b>${i + 1}. ${html_(texte_(p.titre, 80))}</b> · ${Number(p.heures) || 0} h par mois</p>
      <p style="margin:0 0 6px">${html_(texte_(p.solution, 300))}</p>
      <p style="margin:0 0 4px;font-size:14px"><b>Pour tester seul :</b> ${html_(texte_(p.seul, 300))}</p>
      <p style="margin:0 0 4px;font-size:14px"><b>Version sur mesure :</b> ${html_(texte_(p.sur_mesure, 300))}</p>
      <p style="margin:0;font-size:14px;color:${C.muted}"><b>Premier pas :</b> ${html_(texte_(p.premier_pas, 400))}</p>
    </div>`).join('');
  const risque = d.risque || {};
  const plan = liste_(d.plan, 3).map(p => `<li style="margin-bottom:6px"><b>${html_(texte_(p.periode, 30))}</b> : ${html_(texte_(p.texte, 300))}</li>`).join('');
  return `
    <p style="font-size:28px;font-weight:bold;margin:8px 0 0">${nombreFr_(d.heures)} h par mois</p>
    <p style="margin:0 0 4px">récupérables, soit <b>${nombreFr_(euros.bas)} à ${nombreFr_(euros.haut)} €</b> par an (coût horaire ${Number(d.cout_horaire) || 0} €).</p>
    ${h2Simple_('D\'où viennent ces heures')}
    <table style="width:100%;border-collapse:collapse">${lignes}</table>
    ${h2Simple_('Vos 3 priorités')}
    ${prios}
    ${h2Simple_(`Risque sur vos données : ${texte_(risque.niveau, 20)}`)}
    <ul style="padding-left:20px">${liste_(risque.constats, 8).map(c => `<li style="margin-bottom:6px">${html_(texte_(c, 400))}</li>`).join('')}</ul>
    ${h2Simple_('Votre plan sur 90 jours')}
    <ul style="padding-left:20px">${plan}</ul>`;
}

function notifierV2_(d, email, prenom) {
  const contenu = `
    <p><b>Nouveau Check-up IA v2</b> : ${html_(email)}${prenom ? ` (${html_(prenom)})` : ''}${d.entreprise ? `, ${html_(texte_(d.entreprise, 120))}` : ''}</p>
    <p style="color:${C.muted}">${html_(texte_(d.profil, 120))} · ${html_(source_(d) || 'accès direct')}</p>
    ${blocRapportV2_(d)}
    ${h2Simple_('Ses réponses')}
    <ol style="padding-left:20px">${liste_(d.reponses, 20).map(r => `<li style="margin-bottom:4px">${html_(texte_(r.question, 160))}<br><b>${html_(texte_(r.reponse, 120))}</b></li>`).join('')}</ol>`;
  MailApp.sendEmail({
    to: NOTIFIER,
    replyTo: email,
    name: 'Check-up IA v2',
    subject: `Check-up IA v2 : ${email} · ${nombreFr_(d.heures)} h/mois`,
    htmlBody: page_('Nouveau Check-up IA v2', contenu)
  });
}

function recapV2_(d, email, prenom) {
  const lien = texte_(d.lien_rdv);
  const bouton = /^https:\/\//.test(lien)
    ? `<p style="text-align:center;margin:24px 0"><a href="${html_(lien)}" style="display:inline-block;background:${C.amber};color:${C.navy};font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:24px">Prendre 30 minutes pour en parler</a></p>`
    : '';
  const contenu = `
    <p>Bonjour${prenom ? ` ${html_(prenom)}` : ''},</p>
    <p>Voici le rapport de votre Check-up IA. Les chiffres reposent sur des hypothèses prudentes, affichées ligne par ligne : remplacez-les par vos chiffres réels au bout d'un mois de test.</p>
    ${blocRapportV2_(d)}
    ${h2Simple_('Une question sur votre rapport ?')}
    <p>Répondez simplement à cet e-mail, ou prenez 30 minutes avec moi.</p>
    ${bouton}
    <p>Cédric Delalande<br><span style="color:${C.muted}">Manica · IA utile et accompagnée</span></p>`;
  const texte = [
    `Bonjour${prenom ? ` ${prenom}` : ''},`, '',
    `Votre Check-up IA : environ ${nombreFr_(d.heures)} h par mois récupérables.`, '',
    'Vos 3 priorités :', ...liste_(d.priorites, 3).map((p, i) => `${i + 1}. ${texte_(p.titre, 80)} : ${texte_(p.solution, 300)}`), '',
    lien ? `Prendre 30 minutes : ${lien}` : '', '', 'Cédric Delalande', 'Manica'
  ].join('\n');
  MailApp.sendEmail({
    to: email,
    replyTo: REPONDRE_A,
    name: EXPEDITEUR_NOM,
    subject: `Votre Check-up IA : ${nombreFr_(d.heures)} h par mois récupérables`,
    body: texte,
    htmlBody: page_('Votre Check-up IA', contenu)
  });
}

// À lancer depuis l'éditeur pour créer les onglets v2.
function installerV2() {
  ongletAvec_(ONGLET_V2, COLONNES_V2);
  ongletAvec_(ONGLET_SUIVI_V2, COLONNES_SUIVI_V2);
  console.log('Onglets v2 prêts : ' + SpreadsheetApp.getActiveSpreadsheet().getUrl());
}

// À lancer depuis l'éditeur pour recevoir un exemple des deux e-mails v2 (sur NOTIFIER), sans toucher à la feuille.
function testerEmailsV2() {
  const d = {
    email: NOTIFIER, prenom: 'Test', entreprise: 'Enseigne test', profil: 'Dirigeant·e · Enseigne avec magasins',
    heures: 168, cout_horaire: 35, euros: { bas: 49500, haut: 91500 },
    lignes: [{ titre: 'Brouillons de réponse aux clients', heures: 76, hypothese: '500 messages par semaine × 6 min × 35 %' }],
    priorites: [{ titre: 'Brouillons de réponse aux clients', heures: 76, solution: 'Un assistant qui prépare les brouillons.', seul: 'Le prompt fourni.', sur_mesure: 'Un assistant intégré au SAV.', premier_pas: 'Lister les 10 questions fréquentes.' }],
    risque: { niveau: 'élevé', constats: ['Sans règle écrite, chacun décide seul.'] },
    plan: [{ periode: 'Jours 1 à 30', texte: 'Écrire une charte.' }],
    reponses: [{ question: 'Quelle est votre activité ?', reponse: 'Enseigne avec magasins' }],
    source: { utm_source: 'test' }, lien_rdv: 'https://manica.fr', recap: true
  };
  notifierV2_(d, NOTIFIER, 'Test');
  recapV2_(d, NOTIFIER, 'Test');
}
