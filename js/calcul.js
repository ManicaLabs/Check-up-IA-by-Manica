// Calcul du rapport à partir des réponses. Fonctions pures, sans DOM : testées par tools/test-v2.mjs.

/** Une question s'affiche-t-elle pour l'activité choisie (première réponse) ? */
export function visible(contenu, reponses, i) {
  const q = contenu.questions[i];
  return !q.pour || q.pour.includes(reponses[0]);
}

/** Index des questions affichées, dans l'ordre, pour l'activité choisie. */
export function parcours(contenu, reponses) {
  return contenu.questions.map((q, i) => i).filter(i => visible(contenu, reponses, i));
}

/** Valeur numérique de la réponse donnée à une question (par son id). 0 si la question est masquée. */
export function valeur(contenu, reponses, id) {
  const i = contenu.questions.findIndex(q => q.id === id);
  if (i < 0) throw new Error(`Question inconnue : ${id}`);
  const q = contenu.questions[i];
  if (!visible(contenu, reponses, i)) return 0;
  const choix = reponses[i];
  if (!q.options || choix === null || choix === undefined || !q.options[choix]) return 0;
  return q.options[choix][1];
}

/** Libellé de la réponse donnée (questions de profil comprises). */
export function libelle(contenu, reponses, i) {
  const q = contenu.questions[i];
  const choix = reponses[i];
  if (i > 0 && !visible(contenu, reponses, i)) return '';
  if (choix === null || choix === undefined) return '';
  if (q.profil) return contenu.profil[q.profil][choix] || '';
  return q.options[choix] ? q.options[choix][0] : '';
}

const nombre = n => Math.round(n).toLocaleString('fr-FR');
const decimal = n => String(n).replace('.', ',');

/** Heures récupérables par mois, cas par cas, avec l'hypothèse affichée. */
export function lignes(contenu, reponses) {
  const h = contenu.hypotheses;
  const v = id => valeur(contenu, reponses, id);
  const fiches = v('fiches'), messages = v('messages'), avis = v('avis');
  const magasins = v('magasins'), ressaisies = v('ressaisies'), reporting = v('reporting');
  const commandes = v('commandes'), devis = v('devis'), tickets = v('tickets');
  const documentation = v('documentation'), reunions = v('comptes_rendus'), recherche = v('recherche');
  const pct = x => Math.round(x * 100);

  const brut = [
    { id: 'fiches', heures: fiches * h.fiche_minutes / 60 * h.fiche_part,
      hypothese: `${nombre(fiches)} fiches par mois × ${h.fiche_minutes} min × ${Math.round(h.fiche_part * 100)} % automatisable` },
    { id: 'messages', heures: messages * h.semaines_par_mois * h.message_minutes / 60 * h.message_part,
      hypothese: `${nombre(messages)} messages par semaine × ${h.message_minutes} min × ${Math.round(h.message_part * 100)} % gagné sur la rédaction` },
    { id: 'avis', heures: avis * h.avis_part,
      hypothese: `${avis} h par mois de lecture ou de synthèse × ${Math.round(h.avis_part * 100)} %` },
    { id: 'magasins', heures: magasins * h.remontee_heures_par_magasin * h.remontee_part,
      hypothese: `${magasins} points de vente × ${decimal(h.remontee_heures_par_magasin)} h de remontées par mois × ${Math.round(h.remontee_part * 100)} %` },
    { id: 'ressaisies', heures: ressaisies * h.semaines_par_mois * h.ressaisie_part,
      hypothese: `${decimal(ressaisies)} h de ressaisie par semaine × ${Math.round(h.ressaisie_part * 100)} % supprimable` },
    { id: 'reporting', heures: reporting * h.semaines_par_mois * h.reporting_part,
      hypothese: `${reporting} h de reporting par semaine × ${Math.round(h.reporting_part * 100)} % automatisable` },
    { id: 'commandes', heures: commandes * h.semaines_par_mois * h.commande_minutes / 60 * h.commande_part,
      hypothese: `${nombre(commandes)} commandes par semaine × ${h.commande_minutes} min × ${pct(h.commande_part)} % automatisable` },
    { id: 'devis', heures: devis * h.devis_minutes / 60 * h.devis_part,
      hypothese: `${nombre(devis)} devis par mois × ${h.devis_minutes} min × ${pct(h.devis_part)} % gagné sur la rédaction` },
    { id: 'tickets', heures: tickets * h.semaines_par_mois * h.ticket_minutes / 60 * h.ticket_part,
      hypothese: `${nombre(tickets)} tickets par semaine × ${h.ticket_minutes} min × ${pct(h.ticket_part)} % gagné sur la réponse` },
    { id: 'documentation', heures: documentation * h.semaines_par_mois * h.documentation_part,
      hypothese: `${documentation} h par semaine de documentation ou de réponses répétées × ${pct(h.documentation_part)} %` },
    { id: 'comptes_rendus', heures: reunions * h.semaines_par_mois * h.compte_rendu_minutes / 60 * h.compte_rendu_part,
      hypothese: `${reunions} réunions par semaine × ${h.compte_rendu_minutes} min de compte rendu × ${pct(h.compte_rendu_part)} %` },
    { id: 'recherche', heures: recherche * h.semaines_par_mois * h.recherche_part,
      hypothese: `${decimal(recherche)} h de recherche par semaine × ${pct(h.recherche_part)} % évitable` }
  ];

  return brut
    .map(l => ({ ...l, ...contenu.cas[l.id], heures: Math.round(l.heures) }))
    .filter(l => l.heures > 0)
    .sort((a, b) => b.heures - a.heures);
}

/** Fourchette en euros par an pour un total d'heures par mois et un coût horaire. */
export function fourchette(contenu, heuresParMois, coutHoraire) {
  const h = contenu.hypotheses;
  const annuel = heuresParMois * 12 * coutHoraire;
  const arrondi = x => Math.round(x / h.arrondi_euros) * h.arrondi_euros;
  return { bas: arrondi(annuel * (1 - h.fourchette)), haut: arrondi(annuel * (1 + h.fourchette)) };
}

/** Les 3 priorités : gain divisé par l'effort (une intégration pèse plus qu'un outil du marché). */
export function priorites(contenu, liste) {
  const poids = l => (l.marche ? 1 : contenu.hypotheses.poids_integration);
  return [...liste].sort((a, b) => b.heures / poids(b) - a.heures / poids(a)).slice(0, 3);
}

/** Niveau de risque (0 à 4) et constats sur les données. */
export function risque(contenu, reponses) {
  const t = contenu.risques;
  const iUsage = contenu.questions.findIndex(q => q.id === 'usage');
  const iRegles = contenu.questions.findIndex(q => q.id === 'regles');
  const usage = reponses[iUsage], regles = reponses[iRegles];
  const score = Math.min(4, valeur(contenu, reponses, 'usage') + valeur(contenu, reponses, 'regles'));

  const constats = [];
  if (usage === 0) constats.push(t.usage_aucun.replace('{effectif}', nombre(valeur(contenu, reponses, 'effectif'))));
  if (usage === 1) constats.push(t.usage_perso);
  if (usage >= 2) constats.push(t.usage_entreprise);
  if (regles >= 2) constats.push(t.regles_aucune);
  if (regles === 1) constats.push(t.regles_orales);
  constats.push(t.ai_act, t.options);

  return { score, niveau: t.niveaux[score], constats };
}

/** Plan sur 90 jours tiré des priorités. */
export function plan(top) {
  const [p1, p2, p3] = top;
  return [
    { periode: 'Jours 1 à 30',
      texte: `Écrire une charte d'usage de l'IA (une page). Lancer « ${p1 ? p1.titre : 'un premier cas'} » sur un petit périmètre et mesurer le temps réel.` },
    { periode: 'Jours 31 à 60',
      texte: p2 ? `Étendre le premier cas s'il tient ses promesses. Démarrer « ${p2.titre} ».` : 'Étendre le premier cas à toute l\'équipe concernée.' },
    { periode: 'Jours 61 à 90',
      texte: p3
        ? `${p3.marche ? `Démarrer « ${p3.titre} ». ` : `Cadrer « ${p3.titre} » : outils concernés, données, budget. `}Faire le bilan des heures réellement gagnées.`
        : 'Faire le bilan des heures réellement gagnées et choisir le cas suivant.' }
  ];
}

/** Rapport complet. */
export function rapport(contenu, reponses, coutHoraire) {
  const liste = lignes(contenu, reponses);
  const total = liste.reduce((s, l) => s + l.heures, 0);
  const top = priorites(contenu, liste);
  return {
    lignes: liste,
    total,
    euros: fourchette(contenu, total, coutHoraire),
    priorites: top,
    risque: risque(contenu, reponses),
    plan: plan(top),
    sansTableauDeBord: valeur(contenu, reponses, 'reporting') === 1
  };
}

export { nombre };
