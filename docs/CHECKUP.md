# Check-up IA : rapport chiffré

La v2 ne note plus les connaissances de la personne : elle chiffre ce que l'IA et l'automatisation feraient gagner à **son entreprise**. 12 questions sur l'activité, puis, contre un email professionnel, un rapport :

- heures récupérables par mois et fourchette en euros par an (coût horaire réglable) ;
- détail par cas d'usage, avec l'hypothèse de calcul affichée ;
- 3 priorités : la solution, ce qu'elle change, et deux façons de la mettre en place (« pour tester seul » ou « version sur mesure ») ;
- niveau de risque sur les données (usage actuel, règles, RGPD, AI Act) ;
- plan sur 90 jours et prompts prêts à l'emploi.

Depuis le 2 décembre 2026, c'est la page d'accueil de https://checkup-ia.manica.fr/. L'ancienne version (test de connaissances, score sur 100) est archivée dans `v1/`, servie à `/v1/` sans indexation, avec ses outils (`v1/outils/`) et son cahier des charges (`v1/docs/CDC.md`). La branche git `archive-v1` garde son dernier état complet. L'adresse `/v2/` redirige vers la racine.

## Activités

La première question propose 6 activités : enseigne avec magasins, e-commerçant ou marque, tête de réseau (franchise, groupement, centrale d'achat), grossiste ou distributeur B2B, éditeur de logiciel, autre activité. Une question portant `pour: [index…]` dans `data/contenu.json` ne s'affiche que pour ces activités (11 à 12 questions par parcours). Une réponse donnée à une question devenue masquée (changement d'activité en cours de route) n'entre pas dans le calcul.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Structure des 4 écrans (accueil, question, email, rapport) |
| `data/contenu.json` | Tous les textes, les questions, les cas d'usage, les hypothèses de calcul, l'adresse des leads |
| `css/jetons.css` | Jetons du design system, copiés de la v1 |
| `css/base.css` | Typographie, boutons, champs, en-tête, bloc forêt |
| `css/parcours.css` | Accueil, questions, étape email |
| `css/rapport.css` | Rapport et barre d'action fixe |
| `js/main.js` | Parcours et écrans |
| `js/calcul.js` | Calculs (fonctions pures, testées) |
| `js/rapport.js` | Affichage du rapport |
| `js/pdf.js` | Rapport en PDF téléchargeable (jsPDF, chargé seulement au clic) |
| `js/vendor/jspdf-4.2.1.umd.min.js` | Bibliothèque jsPDF 4.2.1, licence MIT (`LICENSE-jspdf.txt`) |
| `js/suivi.js` | GoatCounter et envoi à Apps Script |
| `js/consentement.js` | Bandeau de consentement ; charge la balise Google Analytics après « Accepter » |
| `js/dom.js` | Création d'éléments (texte toujours via `textContent`), copie, message bref |
| `js/theme.js` | Bouton clair / sombre (même clé que la v1) |
| `tools/test.mjs` | Vérification du contenu et des calculs |

## Modifier le contenu

Tout se fait dans `data/contenu.json` : questions, valeurs des réponses, textes des cas d'usage, hypothèses (`hypotheses`), textes des risques. Puis :

```bash
node tools/test.mjs
python3 -m http.server 8000   # puis http://localhost:8000/
```

Si une hypothèse change, les valeurs attendues de l'exemple dans `tools/test.mjs` changent aussi : c'est voulu, le test oblige à vérifier le nouveau chiffre.

## Règle d'interface

Lien direct : `https://checkup-ia.manica.fr/?demarrer` ouvre la première question sans passer par l'accueil (à utiliser dans les boutons de manica.fr et les campagnes, avec les UTM : `?demarrer&utm_source=manica.fr&utm_medium=hero`).

Le test s'ouvre en surimpression de l'accueil : une fois lancé, on le termine ou on le quitte (bouton « Quitter », touche Échap ou bouton retour du navigateur), ce qui ramène à l'accueil au même endroit. GoatCounter compte les sorties (`v2/quitter-q-NN`, `v2/quitter-email`, `v2/quitter-rapport`).

L'action principale de chaque écran est visible sans défiler, sur téléphone (390 × 700) comme sur ordinateur (1280 × 720) : bouton « Commencer » dans le bloc d'accueil, dernière réponse de chaque question, bouton « Voir mon rapport », barre fixe « Télécharger le rapport (PDF) » sur le rapport.

## Données collectées

**GoatCounter, anonyme** (chemins `v2/…`, sans donnée personnelle) : page vue, début, chaque question affichée (`v2/q-01` à `v2/q-12`), abandon (`v2/abandon-q-07`, `v2/abandon-email`), étape email affichée, email refusé, rapport débloqué, parties lues, prompt copié, coût horaire modifié, rapport téléchargé, clic sur le rendez-vous, exemple ouvert. Le taux d'abandon question par question se lit en comparant `q-NN` et `q-NN+1`.

**Google Analytics, après consentement** (propriété « checkup-ia.manica.fr » du compte Manica Labs, flux `G-30T20JPZHQ`) : la balise Google `GTM-MXRQ8R3Z` n'est chargée que par `js/consentement.js`, sur `checkup-ia.manica.fr`, après « Accepter » dans le bandeau de l'accueil. Elle compte les visites et leur provenance, avec les mesures automatiques de Google (défilement, liens sortants, envoi du formulaire sans son contenu). Cookies limités à ce sous-domaine, 13 mois ; choix gardé 6 mois, modifiable par « Gestion des cookies » en pied de page. Le parcours question par question reste dans GoatCounter.

**Apps Script, après l'email** (même application web que la v1, `leads.url`) :

- `type: "checkup-v2"` → une ligne dans l'onglet **Leads v2** : date, email, prénom, entreprise, profil, heures, coût horaire, euros, priorités, risque, toutes les réponses, durée du test, retours en arrière, provenance (`utm_*`, `ref`, referrer), page, id. Puis une notification à `NOTIFIER` et le rapport envoyé par email au visiteur.
- `type: "checkup-v2-suivi"` → une ligne dans l'onglet **Suivi v2** par action dans le rapport : partie lue, prompt ouvert ou copié, coût horaire modifié, rapport téléchargé, clic sur le rendez-vous, recommencer. Rattachée au contact par son id.

Rien d'identifiant ne part avant que la personne donne son email. Champ piège invisible contre les robots ; contact gardé sur l'appareil et renvoyé à la visite suivante si le réseau coupe.

## Mise en service de la collecte (Cédric, une fois)

Le code v2 est ajouté à `tools/apps-script/Code.gs` (fonctions `checkupV2_`, `suiviV2_`, `installerV2`, `testerEmailsV2`). L'application web déjà déployée ne le connaît pas encore : tant qu'elle n'est pas redéployée, les envois v2 sont refusés sans rien casser.

1. Ouvrir la Google Sheet des leads → **Extensions → Apps Script**, remplacer `Code.gs` par la version du dépôt, enregistrer.
2. Exécuter `installerV2` (crée les onglets Leads v2 et Suivi v2), puis `testerEmailsV2` pour voir les deux e-mails.
3. **Déployer → Gérer les déploiements → ✏️ → Nouvelle version → Déployer.** L'URL ne change pas.

## Encore à faire

- Faire valider les hypothèses de calcul (temps par fiche, par message, parts automatisables) et les textes « version sur mesure ».
- Faire relire la partie « Vos données » de `mentions-legales.html`, mise à jour pour cette version.
- Remplacer `og-image.png` (image de partage), qui montre encore l'ancien test.
- Mettre à jour les textes de manica.fr qui parlent du « score sur 100 ».
- Ajouter les UTM aux liens des campagnes lemlist (`?utm_source=lemlist&utm_campaign=…`).
