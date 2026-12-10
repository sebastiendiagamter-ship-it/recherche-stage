# Mon stage d'été

Appli web (iPhone et PC) pour trouver le stage d'été à l'étranger de Charlotte : annonces du jour, tri, candidatures, lettres en anglais, relances, bilan et préparation du départ.

## Mise en route

1. Créer un dépôt public `recherche-stage` sur GitHub et y mettre tous les fichiers de ce dossier (y compris `.github`).
2. **Settings → Pages** : source « Deploy from a branch », branche `main`, dossier `/ (root)`. L'appli sera sur `https://<compte>.github.io/recherche-stage/`.
3. **Actions** : ouvrir « Offres du jour » puis cliquer *Run workflow*. Les vraies annonces remplacent les exemples en 5 à 10 minutes. Ensuite, le robot passe seul chaque matin vers 6 h 20.

Aucun secret n'est nécessaire : la source (EURES, le portail européen de l'emploi) est ouverte.

## Installer l'appli

- **iPhone** : ouvrir le lien dans Safari → Partager → « Sur l'écran d'accueil ».
- **PC** : ouvrir le lien dans Chrome ou Edge → icône « Installer » dans la barre d'adresse.

## Réglages utiles

- **Pays** : dans l'appli, Réglages → « Pays du stage ». Pour que le robot fouille un pays de plus, l'ajouter dans `config.json` (`{ "code": "nl", "nom": "Pays-Bas" }`).
- **Domaines** : `motsCles` dans `config.json`, en anglais. L'étude du CV dans l'appli en ajoute automatiquement si un jeton GitHub est réglé.
- **Synchronisation iPhone ↔ PC** : jeton GitHub (droits `gist` et `public_repo`) et phrase secrète, dans Réglages. Ce sont des réglages séparés de l'appli de Claire.

## Confidentialité

Le dépôt ne contient que le code et des annonces publiques. Le CV, les lettres et les candidatures restent sur l'appareil, ou dans un Gist secret, chiffrés avec la phrase secrète.
