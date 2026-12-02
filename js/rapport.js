// Affichage du rapport et version texte (copie). Les chiffres viennent de calcul.js.

import { el, vider } from './dom.js';
import { fourchette, nombre } from './calcul.js';

const euros = f => `${nombre(f.bas)} à ${nombre(f.haut)} €`;

function section(nom, classe, ...enfants) {
  return el('section', { class: `bande ${classe || ''}`.trim(), dataset: { section: nom } }, el('div', { class: 'wrap' }, ...enfants));
}

function enTete(r, contenu, etat) {
  const h = contenu.hypotheses;
  const curseur = el('input', {
    type: 'range', id: 'cout-horaire', min: h.cout_horaire_min, max: h.cout_horaire_max, step: 1, value: etat.cout,
    'aria-describedby': 'cout-aide'
  });
  const valeurCout = el('span', { id: 'cout-valeur' }, String(etat.cout));
  const montant = el('b', { id: 'montant' }, euros(r.euros));
  curseur.addEventListener('input', () => {
    etat.cout = Number(curseur.value);
    valeurCout.textContent = String(etat.cout);
    montant.textContent = euros(fourchette(contenu, r.total, etat.cout));
  });
  curseur.addEventListener('change', () => etat.surCout && etat.surCout(etat.cout));

  return section('chiffrage', 'rapport-tete',
    el('p', { class: 'muted petit' }, `Rapport pour : ${etat.profil}${etat.demo ? ' · exemple calculé sur des réponses fictives' : ''}`),
    el('div', { class: 'tete-grille' },
      el('div', {},
        el('h1', { class: 'titre-rapport' }, `Environ ${nombre(r.total)} heures par mois pourraient être récupérées dans votre entreprise.`),
        el('p', { class: 'grand-chiffre', 'aria-hidden': 'true' }, el('span', { class: 'trait' }, nombre(r.total)), el('small', {}, 'h / mois')),
        el('p', { class: 'euros' }, 'Soit ', montant, ' par an au coût horaire choisi.')
      ),
      el('div', { class: 'carte reglage' },
        el('label', { for: 'cout-horaire' }, 'Coût horaire chargé : ', valeurCout, ' €'),
        curseur,
        el('p', { class: 'muted petit', id: 'cout-aide' },
          `${h.cout_horaire} € correspond à peu près à un salaire brut de 2\u00a0500\u00a0€ par mois, charges comprises. Ajustez selon les postes concernés.`)
      )
    )
  );
}

function detail(r, contenu) {
  const max = Math.max(1, ...r.lignes.map(l => l.heures));
  const f = Math.round(contenu.hypotheses.fourchette * 100);
  return section('detail', '',
    el('h2', {}, 'D\'où viennent ces heures'),
    el('div', { class: 'barres' }, r.lignes.map(l =>
      el('div', { class: 'barre' },
        el('div', { class: 'barre-titre' }, l.titre, el('span', {}, l.hypothese)),
        el('div', { class: 'piste' }, el('i', { class: l.marche ? '' : 'integration', style: { width: `${(l.heures / max) * 100}%` } })),
        el('div', { class: 'barre-valeur' }, `${nombre(l.heures)} h/mois`)
      ))),
    el('div', { class: 'legende' },
      el('span', {}, el('i', { class: 'pastille-marche' }), 'Faisable avec un outil du marché'),
      el('span', {}, el('i', { class: 'pastille-integration' }), 'Demande une intégration à vos outils')),
    el('p', { class: 'muted petit note' },
      `Estimation prudente, à vérifier sur vos chiffres réels. La fourchette en euros va de −${f} % à +${f} % autour du calcul.`,
      r.sansTableauDeBord ? ' Vous n\'avez pas de tableau de bord régulier : ici, le gain tient surtout à de meilleures décisions, que ce calcul ne mesure pas.' : '')
  );
}

function priorites(r) {
  return section('priorites', 'bande-creuse',
    el('h2', {}, 'Vos 3 priorités'),
    el('p', { class: 'muted intro' }, 'Classées par gain et par effort. Pour chacune : la solution, ce qu\'elle change, et deux façons de la mettre en place.'),
    el('div', { class: 'priorites' }, r.priorites.map((p, i) =>
      el('article', { class: 'priorite' },
        el('div', { class: 'priorite-tete' },
          el('p', { class: 'priorite-num' }, String(i + 1)),
          el('h3', {}, p.titre),
          el('p', { class: 'priorite-heures' }, `${nombre(p.heures)} h par mois`)),
        el('div', {},
          el('p', { class: 'priorite-solution' }, p.solution),
          el('p', { class: 'muted' }, p.quotidien)),
        el('div', { class: 'voies' },
          el('div', { class: 'voie' }, el('b', {}, 'Pour tester seul'), el('p', {}, p.seul)),
          el('div', { class: 'voie voie-sur-mesure' }, el('b', {}, 'Version sur mesure'), el('p', {}, p.sur_mesure)))
      ))),
    el('p', { class: 'muted petit note' }, 'Les versions sur mesure sont le type d\'outils que Manica conçoit et développe pour des enseignes et des e-commerçants.')
  );
}

function risques(r) {
  const niveau = Math.max(1, r.risque.score);
  return section('risques', '',
    el('div', { class: 'risques' },
      el('div', {},
        el('h2', {}, `Risque sur vos données : ${r.risque.niveau}`),
        el('div', { class: 'jauge', role: 'img', 'aria-label': `Niveau ${niveau} sur 4` },
          [1, 2, 3, 4].map(n => el('i', { class: n <= niveau ? 'pleine' : '' }))),
        el('p', { class: 'muted petit' }, 'Calculé à partir de vos réponses sur l\'usage actuel et les règles en place.')),
      el('ul', { class: 'constats' }, r.risque.constats.map(c => el('li', {}, c)))
    )
  );
}

function planSection(r) {
  return section('plan', '',
    el('h2', {}, 'Votre plan sur 90 jours'),
    el('div', { class: 'plan' }, r.plan.map(p => el('div', { class: 'carte' }, el('b', {}, p.periode), el('p', {}, p.texte))))
  );
}

function prompts(r, etat) {
  const kit = r.lignes.filter(l => l.marche && l.prompt);
  if (!kit.length) return null;
  return section('prompts', '',
    el('div', { class: 'colonne-texte' },
      el('h2', {}, 'Vos prompts prêts à l\'emploi'),
      el('p', { class: 'muted' }, 'Remplacez les crochets, puis testez-les dans l\'outil validé par votre entreprise. Ne collez pas de données clients dans un compte personnel.'),
      kit.map((l, i) => {
        const d = el('details', { open: i === 0 },
          el('summary', {}, l.titre),
          el('pre', {}, l.prompt),
          el('button', { type: 'button', class: 'btn btn-encre', onclick: () => etat.surPrompt && etat.surPrompt(l) }, 'Copier le prompt'));
        // Le premier prompt est ouvert d'office : seule une ouverture par la personne compte.
        const affiche = Date.now();
        d.addEventListener('toggle', () => { if (d.open && Date.now() - affiche > 500 && etat.surOuverture) etat.surOuverture(l); });
        return d;
      })
    )
  );
}

function fin(r, contenu, etat) {
  return section('fin', '',
    el('div', { class: 'bloc-foret', 'data-theme': 'foret' },
      el('h2', {}, 'Gardez ce rapport'),
      el('p', { class: 'chapo' }, 'Copiez-le pour le partager avec votre équipe, puis remplacez nos hypothèses par vos chiffres réels au bout d\'un mois de test.'),
      el('p', { class: 'petit discret' }, `Une question sur votre rapport ? ${contenu.contact.interlocuteur}, de Manica, répond volontiers : `,
        el('a', { href: contenu.contact.lien_rdv, target: '_blank', rel: 'noopener', onclick: () => etat.surRdv && etat.surRdv() }, 'prendre 30 minutes'), '.')
    )
  );
}

/** Construit le rapport dans le conteneur. */
export function afficher(conteneur, r, contenu, etat) {
  vider(conteneur).append(
    enTete(r, contenu, etat),
    detail(r, contenu),
    priorites(r),
    risques(r),
    planSection(r),
    prompts(r, etat) || '',
    fin(r, contenu, etat)
  );
}

/** Version texte, pour la copie. */
export function texte(r, contenu, etat) {
  const f = fourchette(contenu, r.total, etat.cout);
  return [
    `Check-up IA Manica · ${etat.profil}`, '',
    `Heures récupérables : environ ${nombre(r.total)} h par mois, soit ${euros(f)} par an (coût horaire ${etat.cout} €).`, '',
    'Détail :', ...r.lignes.map(l => `- ${l.titre} : ${nombre(l.heures)} h/mois (${l.hypothese})`), '',
    'Priorités :', ...r.priorites.map((p, i) =>
      `${i + 1}. ${p.titre} (${nombre(p.heures)} h/mois)\n   Solution : ${p.solution}\n   Pour tester seul : ${p.seul}\n   Version sur mesure : ${p.sur_mesure}\n   Premier pas : ${p.premier_pas}`), '',
    `Risque sur les données : ${r.risque.niveau}`, ...r.risque.constats.map(c => `- ${c}`), '',
    'Plan 90 jours :', ...r.plan.map(p => `- ${p.periode} : ${p.texte}`)
  ].join('\n');
}
