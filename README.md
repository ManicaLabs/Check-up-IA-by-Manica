# Check-up IA by Manica

Test gratuit en ligne pour les enseignes, e-commerçants et têtes de réseau : 12 questions sur l'activité, puis, contre un email professionnel, un rapport chiffré (heures et euros récupérables, 3 priorités, risques sur les données, plan sur 90 jours, prompts). Calcul dans le navigateur ; contacts reçus dans une Google Sheet (voir docs/LEADS.md et docs/CHECKUP.md).

**App** : https://checkup-ia.manica.fr/

## Modifier le contenu

Tout le contenu (questions, cas d'usage, hypothèses de calcul, textes des risques, adresse de réception des contacts) est dans `data/contenu.json`. Puis vérifier avant de pousser :

```bash
node tools/test.mjs
```

## Tester en local

```bash
python3 -m http.server 8000
# puis http://localhost:8000/
```

## Déployer

`git push origin main` : GitHub Pages publie automatiquement (~1 min, cache ~10 min).

Documentation complète : [docs/CHECKUP.md](docs/CHECKUP.md).

## Version précédente (archive)

L'ancien test (10 questions de connaissances, score sur 100) est archivé dans `v1/`, toujours consultable à https://checkup-ia.manica.fr/v1/ (non indexé), avec ses outils dans `v1/outils/` et son cahier des charges dans `v1/docs/CDC.md`. Son dernier état complet est aussi gardé dans la branche git `archive-v1`.
