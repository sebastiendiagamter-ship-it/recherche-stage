# Projet : Mon stage d'été (Charlotte)

Copie adaptée de l'appli « Ma recherche d'emploi » de Claire (dépôt `recherche-emploi`), pour le stage d'été obligatoire à l'étranger de Charlotte (BUT TC, IUT de Bordeaux) : 1 à 3 mois entre le 8 juin et le 22 août 2027, de préférence rémunéré, en vente / marketing / communication / hôtellerie. Tout est en français, y compris le code.

- `index.html` : toute l'appli (HTML + CSS + JS vanilla, Leaflet via cdnjs). Pas de build.
- **Clés de stockage distinctes de l'appli de Claire** (même domaine github.io, donc même localStorage) : `rechercheStage.v1`, `rechercheStage.appareil`, `rechercheStage.journalDev`, Gist `recherche-stage-charlotte.json`. Ne jamais revenir aux clés `rechercheEmploi.*`.
- Zone : pas de cercle autour du domicile. `S.zone.pays` = pays cochés dans Réglages (vide = tous) ; `dansZone(o)` filtre sur `o.pays`. `dist` vaut toujours `null`. Les fonctions de carte de zone (`dessinerCarteZone`, `centrerAdresse`) restent dans le code mais ne sont plus appelées.
- Contrats : `STAGE`, `SAI` (job d'été), `CDD` (contrat court), `CDI`. Score : bonus stage, `ete`, `remunere`, `loge`, `anglais` (drapeaux calculés par le robot).
- Annonce qui n'est pas un stage : bandeau « propose-le en stage conventionné », et la consigne de lettre le demande aussi.
- Lettres : en anglais par défaut (`langueLettre`), français si l'annonce est en français ; contexte BUT TC dans `CONTEXTE_STAGE`. Préparation d'entretien : en visio, questions dans la langue de l'entretien.
- Étude du CV : propose des postes de stagiaire, mots-clés **en anglais** (ajoutés à `config.json` → `motsCles`).
- Bilan : carte « Mon stage d'été » (`departHTML`) avec compte à rebours, `CHECKLIST` (convention, bourse, CEAM, logement…) dans `S.checklist`, synchronisée.
- Offres : bloc repliable « Chercher aussi sur LinkedIn, Indeed, Erasmus Intern » (`carteRechercheHTML`, `liensRecherche(q, pays)`).
- Robot : `scripts/fetch-offres.mjs`, lancé par `.github/workflows/offres.yml` chaque matin, **sans secret**. Source unique : EURES (`jv-search/search`, `locationCodes: [pays]`). Par pays : 1) offres `positionOfferingCodes: ['internship']` touchant un domaine de `motsCles` ; 2) par mot-clé, offres de tout type de contrat dont l'intitulé contient le mot-clé (l'Irlande et Chypre n'utilisent pas « seasonal »). Grèce : codes EURES `el` et `gr` envoyés ensemble. Détail par `jv/id/{id}`. Lieu = région NUTS 2 (table `REGIONS`) ou pays, coordonnées approximatives + petit décalage stable. Si EURES tombe, les annonces de la veille sont reprises.
- **Workable** (2e source, sans clé) : recherche globale `jobs.workable.com/api/v1/jobs?query=…&location=<pays en anglais>` (`pageToken` pour la suite). Requêtes `intern`, `internship`, `trainee` (intitulé filtré par `MOT_STAGE`, et domaine de `motsCles` ou hôtellerie) puis chaque mot-clé (dans l'intitulé). Id `WK…`, source `Workable`. Doublons avec EURES écartés (intitulé + entreprise).
- **Traduction** : `traduire()` en fin de passage, via GitHub Models (`models.github.ai/inference/chat/completions`, `GITHUB_TOKEN` du workflow avec `permissions: models: read`, gratuit). Lots de 5 annonces, description coupée à 1 500 caractères (« […] »), 110 requêtes max par passage (`config.traductionsParJour`), 4,5 s entre deux. Champs `intituleFr` / `descriptionFr`, repris de la veille si l'intitulé n'a pas changé. Limite atteinte (429) : la suite le lendemain. Rapport `etat.Traduction`.
- Appli : `titreAff` / `texteAff` affichent le français, bouton « Voir l'original » (`filtres.original`, action `langueOffre`) ; annonce pas encore traduite : lien « Traduire avec Google ». Les lettres de motivation partent toujours du texte d'origine.
- `config.json` : `pays`, `motsCles`, `publieeDepuis`, `pagesStages`, `pagesEte`, `maxDetails`, `exclusions` (écrites par l'appli).
- `data/offres.json` démarre avec 8 annonces d'EXEMPLE (`exemple: true`), remplacées au premier passage du robot.
- Ne jamais mettre de données personnelles (CV, candidatures) dans le dépôt.
- Version : `<meta name="version-appli">` à mettre à jour (heure UTC) à chaque publication de index.html.
