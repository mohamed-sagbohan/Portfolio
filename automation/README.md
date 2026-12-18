# Mise à jour automatique des projets

Toutes les 6 heures, GitHub Actions lance `sync.mjs`, qui :

1. cherche les nouveaux projets sur GitHub ;
2. relit les informations de chaque projet ;
3. photographie les sites en ligne et remplace les captures qui ont changé ;
4. régénère la section Projets de `index.html` et la publie s'il y a du nouveau.

Pour ne pas attendre : onglet **Actions** > **Mise à jour des projets** > **Run workflow**.

## Ajouter un projet

Sur la page GitHub du dépôt, roue dentée de **About** :

- ajouter le topic `portfolio` (sans lui, le dépôt n'est jamais affiché) ;
- remplir la description (obligatoire) et l'adresse du site.

Les technologies sont détectées d'après `package.json`, `composer.json` ou les langages du dépôt.

## Choisir les textes

Placer un fichier `portfolio.json` à la racine du dépôt du projet. Tous les champs sont facultatifs :

```json
{
  "title": "Mon projet",
  "type": "Boutique en ligne",
  "description": "Une phrase de présentation.",
  "stack": ["React", "Supabase"],
  "url": "https://exemple.com"
}
```

Ordre de priorité : `portfolio.json` du dépôt, puis `projects/projects.json` ici, puis la fiche GitHub.
L'ordre d'affichage est celui de `projects/projects.json` (le premier est mis en avant) ; les projets
trouvés automatiquement viennent à la suite.

## Dépôts privés

Sans jeton, ils ne sont pas détectés : il faut les inscrire dans `projects/projects.json`, avec leur `url`.
Leur capture se met alors à jour, mais pas leurs textes. Pour qu'ils soient lus comme les autres, créer un jeton GitHub « fine-grained » limité à ces dépôts (lecture seule sur **Contents**
et **Metadata**) et l'enregistrer dans les secrets de ce dépôt sous le nom `PORTFOLIO_TOKEN`.

## En local

```sh
cd automation
npm ci
npx playwright install chromium
npm run sync        # tout
npm run sync:text   # sans les captures
```

GitHub suspend les tâches planifiées d'un dépôt public resté 60 jours sans activité : un clic dans l'onglet
Actions les réactive.
