# Check-up IA by Manica

Test gratuit en ligne : 10 questions sur 5 axes adaptées au métier (tirées dans une banque de 85), un score sur 100 affiché tout de suite, puis un diagnostic détaillé contre nom + e-mail, et un échange de 30 min réservable dans la page.
Score calculé dans le navigateur ; le diagnostic détaillé se débloque avec nom + e-mail (contacts reçus dans une Google Sheet, voir docs/LEADS.md).

**App** : https://checkup-ia.manica.fr/

## Modifier le contenu

- Questions : `questions.json` (passer `statut` à `valide` après relecture)
- Profils, lien de rendez-vous, adresse de réception des leads, niveaux, recommandations, FAQ, textes : `config.json` (après une modification de la FAQ ou du bloc « Qui est derrière » : `node tools/seo.mjs`, qui réécrit aussi `llms.txt`, `sitemap.xml` et le JSON-LD)
- Réception des contacts (Google Sheet) : `docs/LEADS.md`

Puis valider avant de pousser :

```bash
node tools/validate.mjs
# Test de bout en bout dans Chrome (une fois : cd tools && npm install)
node tools/e2e.mjs
```

## Tester en local

```bash
python3 -m http.server 8000
# puis http://localhost:8000/
```

## Déployer

`git push origin main` : GitHub Pages publie automatiquement (~1 min, cache ~10 min).

Documentation complète : [docs/CDC.md](docs/CDC.md).

## Version 2 (rapport chiffré)

Dans `v2/`, servie à https://checkup-ia.manica.fr/v2/ : 12 questions sur l'activité, puis un rapport chiffré (heures et euros récupérables, 3 priorités, risques, plan sur 90 jours) contre un email professionnel. Contenu dans `v2/data/contenu.json`, vérification avec `node tools/test-v2.mjs`. Détails et mise en service de la collecte : [docs/V2.md](docs/V2.md).
