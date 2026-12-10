// Récupère les offres de stage (et de jobs d'été) à l'étranger selon config.json et écrit data/offres.json.
// Lancé chaque matin par GitHub Actions. Node 20+ (fetch natif), aucune dépendance, aucun secret.
//
// Source : EURES, le portail européen de l'emploi (Commission européenne). Son moteur de recherche
// public ne demande pas de clé. Deux recherches par pays choisi :
//   1. les offres de type « stage » (internship), filtrées sur les domaines de config.json ;
//   2. les offres d'été (saisonnier, CDD) dans les mêmes domaines, que l'on peut proposer en stage.
// Si EURES ne répond pas, les annonces de la veille sont gardées.

import { readFile, writeFile, mkdir } from 'node:fs/promises';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sansHtml = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+\n/g, '\n').trim();
const htmlVersTexte = (s) => sansHtml(String(s || '')
  .replace(/<\s*br\s*\/?>/gi, '\n')
  .replace(/<\s*li[^>]*>/gi, '\n- ')
  .replace(/<\/\s*(p|div|li|ul|ol|h[1-6]|tr)\s*>/gi, '\n')
  .replace(/<\s*(p|div|h[1-6])[^>]*>/gi, '\n'))
  .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9α-ω]+/g, ' ').trim();

const config = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
const motsCles = (config.motsCles || []).filter(Boolean);
const pays = (config.pays || []).filter((p) => p && p.code);
const joursMax = Number(config.publieeDepuis || 45);
const pagesStages = Number(config.pagesStages || 3);
const pagesEte = Number(config.pagesEte || 2);
const maxDetails = Number(config.maxDetails || 450);

/* ---------- Lieux : régions (NUTS 2) et pays, pour placer les annonces sur la carte ---------- */
const PAYS = {
  MT: ['Malte', 35.9, 14.45], GR: ['Grèce', 38.5, 23.5], EL: ['Grèce', 38.5, 23.5], CY: ['Chypre', 35.0, 33.2],
  ES: ['Espagne', 40.2, -3.7], IE: ['Irlande', 53.3, -7.8], PT: ['Portugal', 39.6, -8.0], HR: ['Croatie', 45.1, 15.5],
  IT: ['Italie', 42.8, 12.5], NL: ['Pays-Bas', 52.2, 5.3], BE: ['Belgique', 50.6, 4.6], DE: ['Allemagne', 51.1, 10.4],
  AT: ['Autriche', 47.6, 14.1], SE: ['Suède', 59.3, 15.0], DK: ['Danemark', 56.0, 9.5], FI: ['Finlande', 61.9, 25.7],
  NO: ['Norvège', 60.5, 8.5], IS: ['Islande', 64.9, -18.6], LU: ['Luxembourg', 49.8, 6.1], CH: ['Suisse', 46.8, 8.2],
};
const REGIONS = {
  ES70: ['Îles Canaries', 28.3, -15.6], ES53: ['Îles Baléares', 39.6, 2.9], ES61: ['Andalousie', 37.4, -4.6], ES51: ['Catalogne', 41.8, 1.6],
  ES30: ['Madrid', 40.42, -3.7], ES52: ['Valence', 39.4, -0.6], ES62: ['Murcie', 38.0, -1.5], ES41: ['Castille-et-León', 41.8, -4.6],
  ES21: ['Pays basque', 43.0, -2.6], ES11: ['Galice', 42.8, -8.0], ES24: ['Aragon', 41.5, -0.7], ES42: ['Castille-La Manche', 39.5, -3.0],
  ES43: ['Estrémadure', 39.2, -6.1], ES12: ['Asturies', 43.3, -5.9], ES13: ['Cantabrie', 43.2, -4.0], ES22: ['Navarre', 42.7, -1.6], ES23: ['La Rioja', 42.3, -2.5],
  EL30: ['Athènes (Attique)', 38.0, 23.7], EL41: ['Îles de l’Égée du Nord', 39.1, 26.3], EL42: ['Îles de l’Égée du Sud (Cyclades, Dodécanèse)', 36.6, 25.3],
  EL43: ['Crète', 35.2, 24.9], EL62: ['Îles Ioniennes (Corfou…)', 39.0, 20.4], EL52: ['Thessalonique (Macédoine centrale)', 40.6, 22.9],
  EL51: ['Macédoine orientale et Thrace', 41.1, 24.9], EL53: ['Macédoine occidentale', 40.4, 21.6], EL54: ['Épire', 39.6, 20.8], EL61: ['Thessalie', 39.5, 22.2],
  EL63: ['Grèce occidentale', 38.2, 21.7], EL64: ['Grèce centrale', 38.6, 22.9], EL65: ['Péloponnèse', 37.5, 22.3],
  PT11: ['Nord (Porto)', 41.4, -8.3], PT15: ['Algarve', 37.1, -8.2], PT16: ['Centre', 40.2, -8.0], PT19: ['Centre', 40.2, -8.0], PT17: ['Lisbonne', 38.75, -9.15],
  PT1A: ['Lisbonne', 38.75, -9.15], PT1B: ['Péninsule de Setúbal', 38.55, -8.9], PT18: ['Alentejo', 38.4, -7.9], PT1C: ['Alentejo', 38.4, -7.9],
  PT1D: ['Oeste et vallée du Tage', 39.3, -8.8], PT20: ['Açores', 37.8, -25.5], PT30: ['Madère', 32.7, -16.9],
  IE04: ['Nord et Ouest (Galway…)', 53.9, -8.5], IE05: ['Sud (Cork…)', 52.2, -8.5], IE06: ['Dublin et Est', 53.35, -6.4],
  HR03: ['Croatie adriatique (côte)', 44.0, 15.8], HR02: ['Croatie pannonienne', 45.6, 17.5], HR05: ['Zagreb', 45.8, 16.0], HR06: ['Croatie du Nord', 46.1, 16.3],
  ITG1: ['Sicile', 37.6, 14.1], ITG2: ['Sardaigne', 40.1, 9.0], ITI4: ['Latium (Rome)', 41.9, 12.6], ITC4: ['Lombardie (Milan)', 45.6, 9.8],
  ITH3: ['Vénétie', 45.6, 11.9], ITI1: ['Toscane', 43.4, 11.1], ITF3: ['Campanie (Naples)', 40.9, 14.6], ITF4: ['Pouilles', 41.0, 16.6], ITC3: ['Ligurie', 44.4, 8.9],
  CY00: ['Chypre', 35.0, 33.2], MT00: ['Malte', 35.9, 14.45],
};
// Décalage léger et stable, pour que les annonces d'une même région ne se superposent pas sur la carte
function decalage(id) {
  let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return [((h & 0xff) / 255 - 0.5) * 0.25, (((h >> 8) & 0xff) / 255 - 0.5) * 0.35];
}
function lieuDe(x, detailLieu) {
  const [codePays, nuts = []] = Object.entries(x.locationMap || {})[0] || [];
  const cp = String(codePays || '').toUpperCase();
  const p = PAYS[cp] || [cp || 'Pays non précisé', null, null];
  const n = nuts.map((c) => String(c).toUpperCase()).find((c) => REGIONS[c.slice(0, 4)]);
  const r = n ? REGIONS[n.slice(0, 4)] : null;
  const ville = sansHtml(detailLieu?.cityName || '');
  const [dLat, dLng] = decalage(x.id);
  const base = r || (p[1] != null ? [p[0], p[1], p[2]] : null);
  return {
    pays: (cp === 'EL' ? 'GR' : cp).toLowerCase(),
    paysNom: p[0],
    region: r ? r[0] : '',
    lieu: [...new Set([ville || (r ? r[0] : ''), p[0]].filter(Boolean))].join(', '),
    lat: base ? base[1] + dLat : null,
    lng: base ? base[2] + dLng : null,
    zoneLarge: !ville && !r, // seul le pays est connu
  };
}

/* ---------- Pertinence ---------- */
const MOTS_VIDES = new Set(['de', 'des', 'du', 'la', 'le', 'les', 'en', 'et', 'a', 'au', 'aux', 'un', 'une', 'pour', 'the', 'of', 'and', 'in', 'for', 'to']);
const motsSignificatifs = (expr) => norm(expr).split(' ').filter((m) => m.length > 2 && !MOTS_VIDES.has(m));
const racine = (m) => (m.length > 5 ? m.slice(0, Math.max(5, m.length - 2)) : m);
const contientMots = (texte, mots) => { const t = ' ' + norm(texte) + ' '; return mots.every((m) => t.includes(' ' + racine(m))); };
const ETE = /\b(summer|june|july|august|season|seasonal|juin|juillet|aout|ete|saison|saisonnier|verano|junio|julio|agosto|temporada|estate|giugno|luglio|stagionale|verao|junho|julho|καλοκαιρ|σεζον)/;
const LOGE = /\b(accommodation|housing|staff house|room and board|board and lodging|lodging|logement|loge|alojamiento|alloggio|alojamento|διαμονη)/;
const REMUNERE = /\b(paid|salary|stipend|allowance|remuneration|wage|per month|monthly|€|eur\b|remunere|gratification|salario|remunerad|beca|retribui|stipendio|ordenado)/;
const ANGLAIS = /\b(english|anglais|ingles|inglese|ingles)\b/;

/* ---------- EURES ---------- */
const enTete = { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'recherche-stage-perso (usage personnel, 1 passage par jour)' };
// EURES range la Grèce sous « el » (code européen) : on envoie les deux codes
const codesEures = (code) => (code === 'gr' || code === 'el' ? ['el', 'gr'] : [code]);
async function chercher({ pays: code, motCle = '', offres = [], page = 1 }) {
  const corps = {
    resultsPerPage: 50, page, sortSearch: 'MOST_RECENT',
    keywords: motCle ? motsSignificatifs(motCle).map((k) => ({ keyword: k, specificSearchCode: 'EVERYWHERE' })) : [],
    publicationPeriod: null, occupationUris: [], skillUris: [], requiredExperienceCodes: [], positionScheduleCodes: [], sectorCodes: [],
    educationAndQualificationLevelCodes: [], positionOfferingCodes: offres, locationCodes: codesEures(code), euresFlagCodes: [], otherBenefitsCodes: [],
    requiredLanguages: [], minNumberPost: null, sessionId: 'recherche-stage-' + Date.now(),
  };
  let dernier = '';
  for (let essai = 0; essai < 4; essai++) {
    const r = await fetch('https://europa.eu/eures/api/jv-searchengine/public/jv-search/search', { method: 'POST', headers: enTete, body: JSON.stringify(corps) });
    if (r.ok) return r.json();
    dernier = `EURES ${r.status} : ${(await r.text()).slice(0, 200)}`;
    // « RESOURCE_UNAVAILABLE » (400), 429 et 5xx sont passagers : on patiente puis on réessaie
    if (r.status < 500 && r.status !== 429 && !/RESOURCE_UNAVAILABLE/.test(dernier)) break;
    await sleep(8000 * (essai + 1));
  }
  throw new Error(dernier || 'EURES ne répond pas');
}

const etat = {};
const gardees = new Map(); // id -> { brut, type }
const limite = Date.now() - joursMax * 864e5;
const dansDomaine = (x) => !motsCles.length || motsCles.some((m) => { const mots = motsSignificatifs(m); return mots.length && (contientMots(x.title, mots) || contientMots(`${x.title} ${x.description || ''}`.slice(0, 3000), mots)); });

const ratees = [];
async function essayer(libelle, f) {
  try { return await f(); } catch (e) { ratees.push(`${libelle} : ${e.message}`); console.log(`Recherche ratée (${libelle}) : ${e.message}`); await sleep(5000); return null; }
}
const paysEnPanne = new Set();
async function eures() {
  for (const p of pays) {
    let nStages = 0, nEte = 0, echecs = 0, essais = 0;
    // 1. Stages (positionOfferingCode = internship)
    for (let page = 1; page <= pagesStages; page++) {
      essais++;
      const j = await essayer(`${p.nom} stages p${page}`, () => chercher({ pays: p.code, offres: ['internship'], page }));
      if (!j) { echecs++; break; }
      const lot = j.jvs || [];
      for (const x of lot) {
        if ((x.creationDate || 0) < limite) continue;
        if (!dansDomaine(x)) continue;
        if (!gardees.has(x.id)) { gardees.set(x.id, { brut: x, type: 'stage' }); nStages++; }
      }
      if (lot.length < 50) break;
      await sleep(800);
    }
    // 2. Jobs d'été et contrats courts dans les domaines choisis (à proposer en stage)
    for (const m of motsCles) {
      if (echecs >= 3) break; // pays indisponible aujourd'hui : inutile d'insister
      const mots = motsSignificatifs(m);
      if (!mots.length) continue;
      for (let page = 1; page <= pagesEte; page++) {
        essais++;
        const j = await essayer(`${p.nom} « ${m} » p${page}`, () => chercher({ pays: p.code, motCle: m, offres: [], page }));
        if (!j) { echecs++; break; }
        const lot = j.jvs || [];
        let recentes = 0;
        for (const x of lot) {
          if ((x.creationDate || 0) < limite) continue;
          recentes++;
          if (!contientMots(x.title, mots)) continue; // le domaine doit être dans l'intitulé
          if (!gardees.has(x.id)) { gardees.set(x.id, { brut: x, type: x.positionOfferingCode === 'internship' ? 'stage' : 'ete' }); nEte++; }
        }
        if (lot.length < 50 || !recentes) break;
        await sleep(1200);
      }
      await sleep(1000);
    }
    if (echecs && echecs >= essais / 2) paysEnPanne.add(p.code);
    etat[`EURES ${p.nom || p.code}`] = { offres: nStages + nEte, detail: [`${nStages} stages`, `${nEte} jobs d'été ou contrats courts`, ...(echecs ? [`${echecs} recherche${echecs > 1 ? 's' : ''} ratée${echecs > 1 ? 's' : ''} sur ${essais}`] : [])] };
    console.log(`EURES ${p.nom || p.code} : ${nStages} stages, ${nEte} jobs d'été`);
  }
  // Détail de chaque annonce (texte complet, lien de candidature, ville)
  const out = [];
  let n = 0;
  for (const { brut, type } of gardees.values()) {
    let detail = null;
    if (n++ < maxDetails) {
      try {
        const r = await fetch(`https://europa.eu/eures/api/jv-searchengine/public/jv/id/${encodeURIComponent(brut.id)}?lang=fr`, { headers: enTete });
        if (r.ok) detail = await r.json();
      } catch { /* détail facultatif */ }
      await sleep(350);
    }
    out.push(depuisEures(brut, detail, type));
  }
  return out;
}

function depuisEures(x, d, type) {
  const p = d ? (d.jvProfiles?.[d.preferredLanguage] || Object.values(d.jvProfiles || {})[0]) : null;
  const titre = sansHtml(p?.title || x.title);
  const description = htmlVersTexte(p?.description || x.description);
  const lieu = lieuDe(x, p?.locations?.[0]);
  const instructions = JSON.stringify(p?.applicationInstructions || '');
  const lienCandidature = (instructions.match(/https?:\/\/[^"\\\s<]+/) || [''])[0];
  const courriel = (instructions.match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [''])[0];
  const t = norm(`${titre} ${description}`);
  const code = p?.positionOfferingCode || x.positionOfferingCode;
  const contrat = type === 'stage' || code === 'internship' ? 'STAGE' : { seasonal: 'SAI', temporary: 'CDD', contract: 'CDD', contracttohire: 'CDD', directhire: 'CDI' }[code] || '';
  const horaires = [...(p?.positionScheduleCodes || x.positionScheduleCodes || [])];
  const temps = horaires.includes('fulltime') ? 'Temps plein' : horaires.includes('parttime') ? 'Temps partiel' : '';
  const salaire = (description.match(/(salary[^.\n]{0,25}|salaire[^.\n]{0,25})?[0-9][0-9\s .,]*\s?(k€|€|eur)[^.\n]{0,40}(gross|net|month|monthly|year|brut|mois|an\b)/i) || [''])[0].trim();
  let entreprise = sansHtml(p?.employer?.name || x.employer?.name || '');
  if (/non renseign|not specified/i.test(entreprise)) entreprise = '';
  const langue = (d?.preferredLanguage || '').toLowerCase();
  return {
    id: 'EU' + x.id,
    source: 'EURES',
    intitule: titre,
    description,
    entreprise,
    entrepriseDescription: sansHtml(p?.employer?.description || ''),
    entrepriseUrl: p?.employer?.website || '',
    ...lieu,
    typeContrat: contrat,
    typeContratLibelle: contrat === 'STAGE' ? 'Stage' : contrat === 'SAI' ? 'Saisonnier' : contrat,
    dureeTravail: temps,
    salaire: salaire.length < 90 ? salaire : '',
    experience: p?.requiredYearsOfExperience ? `${p.requiredYearsOfExperience} an(s) d'expérience` : '',
    metier: '',
    langue,
    ete: ETE.test(t),
    loge: LOGE.test(t),
    remunere: !!salaire || REMUNERE.test(t),
    anglais: langue === 'en' || ANGLAIS.test(t),
    courriel,
    dateCreation: new Date(x.creationDate).toISOString(),
    dateActualisation: new Date(x.lastModificationDate || x.creationDate).toISOString(),
    url: lienCandidature || `https://europa.eu/eures/portal/jv-se/jv-details/${encodeURIComponent(x.id)}?lang=fr`,
  };
}

/* ---------- WORKABLE (recherche publique de jobs.workable.com, sans clé) ----------
   Beaucoup d'hôtels grecs, chypriotes et maltais y publient leurs postes de stagiaire (« Trainee ») pour la saison. */
const NOMS_ANGLAIS = { mt: 'Malta', gr: 'Greece', es: 'Spain', cy: 'Cyprus', ie: 'Ireland', pt: 'Portugal', hr: 'Croatia', it: 'Italy', nl: 'Netherlands', de: 'Germany', at: 'Austria', be: 'Belgium' };
// Mots d'un intitulé de stage, en évitant « internal », « international »…
const MOT_STAGE = /\b(intern|interns|internship|internships|trainee|trainees|traineeship|stagiaire|stage|praktikant|praktikum|practicas|prácticas|becario|becaria|tirocinio|tirocinante|stagista|estagio|estágio|estagiario|estagiário)\b/i;
const HOTELLERIE = /\b(hotel|hotels|resort|resorts|hospitality|tourism|travel|guest|front office|reception)\b/i;
async function workable() {
  const out = new Map();
  const requetes = ['intern', 'internship', 'trainee', ...motsCles];
  for (const p of pays) {
    const nomPays = NOMS_ANGLAIS[p.code] || p.nomAnglais;
    if (!nomPays) continue;
    let n = 0, echecs = 0;
    for (const q of requetes) {
      if (echecs >= 3) break;
      const stage = ['intern', 'internship', 'trainee'].includes(q);
      const mots = motsSignificatifs(q);
      let jeton = '';
      for (let page = 1; page <= (stage ? 4 : 2); page++) {
        const qs = new URLSearchParams({ query: q, location: nomPays });
        if (jeton) qs.set('pageToken', jeton);
        let j = null;
        try {
          const r = await fetch(`https://jobs.workable.com/api/v1/jobs?${qs}`, { headers: { Accept: 'application/json', 'User-Agent': enTete['User-Agent'] } });
          if (!r.ok) throw new Error(`Workable ${r.status}`);
          j = await r.json();
        } catch (e) { echecs++; ratees.push(`Workable ${p.nom} « ${q} » : ${e.message}`); await sleep(3000); break; }
        for (const x of j.jobs || []) {
          if (out.has(x.id)) continue;
          if (new Date(x.created || 0).getTime() < limite - 120 * 864e5) continue; // les hôtels publient tôt la saison suivante
          const lieuOk = x.location?.countryName === nomPays || (x.locations || []).some((l) => l.endsWith(nomPays));
          if (!lieuOk) continue;
          const titre = x.title || '';
          const texte = `${titre} ${sansHtml(x.description || '').slice(0, 3000)}`;
          if (stage) {
            if (!MOT_STAGE.test(titre)) continue;
            // un stage doit toucher un domaine recherché, ou l'hôtellerie
            if (!(motsCles.some((m) => contientMots(texte, motsSignificatifs(m))) || HOTELLERIE.test(texte) || HOTELLERIE.test(x.company?.title || ''))) continue;
          } else if (!mots.length || !contientMots(titre, mots)) continue;
          out.set(x.id, depuisWorkable(x, p));
          n++;
        }
        jeton = j.nextPageToken;
        if (!jeton || !(j.jobs || []).length) break;
        await sleep(700);
      }
      await sleep(500);
    }
    etat[`Workable ${p.nom || p.code}`] = { offres: n, detail: [`${[...out.values()].filter((o) => o.pays === p.code && o.typeContrat === 'STAGE').length} stages`] };
    console.log(`Workable ${p.nom} : ${n} annonces`);
  }
  return [...out.values()];
}
function depuisWorkable(x, p) {
  const titre = sansHtml(x.title);
  const description = htmlVersTexte([x.description, x.requirementsSection ? '<h3>Profil recherché</h3>' + x.requirementsSection : '', x.benefitsSection ? '<h3>Avantages</h3>' + x.benefitsSection : ''].join(''));
  const t = norm(`${titre} ${description}`);
  const et = String(x.employmentType || '').toLowerCase();
  const contrat = MOT_STAGE.test(titre) || et.includes('intern') ? 'STAGE' : /temporary|contract|seasonal/.test(et) ? 'CDD' : /full/.test(et) && !ETE.test(t) ? '' : ETE.test(t) ? 'SAI' : '';
  const c = PAYS[p.code.toUpperCase()] || [p.nom, null, null];
  const [dLat, dLng] = decalage(x.id);
  const ville = x.location?.city || '';
  const salaire = (description.match(/[0-9][0-9\s .,]*\s?(€|eur)[^.\n]{0,40}(gross|net|month|monthly|brut|mois)/i) || [''])[0].trim();
  return {
    id: 'WK' + x.id,
    source: 'Workable',
    intitule: titre,
    description,
    entreprise: sansHtml(x.company?.title || ''),
    entrepriseDescription: sansHtml(x.company?.description || '').slice(0, 800),
    entrepriseUrl: x.company?.website || '',
    pays: p.code, paysNom: c[0], region: x.location?.subregion || '',
    lieu: [ville, c[0]].filter(Boolean).join(', '),
    lat: c[1] != null ? c[1] + dLat : null, lng: c[2] != null ? c[2] + dLng : null,
    zoneLarge: !ville,
    typeContrat: contrat,
    typeContratLibelle: contrat === 'STAGE' ? 'Stage' : contrat === 'SAI' ? 'Saisonnier' : contrat,
    dureeTravail: /part/.test(et) ? 'Temps partiel' : /full/.test(et) ? 'Temps plein' : '',
    salaire: salaire.length < 90 ? salaire : '',
    experience: '', metier: '',
    langue: (x.language || '').toLowerCase(),
    ete: ETE.test(t), loge: LOGE.test(t), remunere: !!salaire || REMUNERE.test(t), anglais: (x.language || '') === 'en' || ANGLAIS.test(t),
    courriel: '',
    dateCreation: new Date(x.created).toISOString(),
    dateActualisation: new Date(x.updated || x.created).toISOString(),
    url: x.url,
  };
}

/* ---------- TRADUCTION EN FRANÇAIS (GitHub Models, gratuit avec le jeton du robot) ----------
   Les traductions déjà faites sont reprises du fichier de la veille : seules les nouvelles annonces sont traduites. */
const MODELES = ['openai/gpt-4.1-mini', 'openai/gpt-4o-mini'];
const LOT = 5, LONGUEUR = 1500;
async function traduire(offres, ancien) {
  const jeton = process.env.GITHUB_TOKEN;
  const deja = new Map((ancien?.offres || []).filter((o) => o.intituleFr).map((o) => [o.id, o]));
  let reprises = 0;
  for (const o of offres) {
    const a = deja.get(o.id);
    if (a && a.intitule === o.intitule) { o.intituleFr = a.intituleFr; o.descriptionFr = a.descriptionFr; reprises++; }
  }
  const aFaire = offres.filter((o) => !o.intituleFr && o.langue !== 'fr')
    .sort((a, b) => (b.typeContrat === 'STAGE') - (a.typeContrat === 'STAGE') || (b.dateCreation || '').localeCompare(a.dateCreation || ''));
  const maxRequetes = Number(config.traductionsParJour || 110);
  const rapport = { offres: 0, detail: [`${reprises} traductions reprises de la veille`] };
  etat.Traduction = rapport;
  if (!jeton) { rapport.detail.push('pas de jeton : traduction ignorée'); return; }
  let modele = 0, requetes = 0, faites = 0;
  for (let i = 0; i < aFaire.length && requetes < maxRequetes; i += LOT) {
    const lot = aFaire.slice(i, i + LOT);
    const entree = lot.map((o) => {
      const d = String(o.description || '');
      return { id: o.id, titre: o.intitule, texte: d.length > LONGUEUR ? d.slice(0, LONGUEUR).replace(/\s\S*$/, '') + ' […]' : d };
    });
    const corps = {
      model: MODELES[modele], temperature: 0.2, response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Tu traduis des annonces de stage et d’emploi en français naturel et clair, pour une étudiante française. Garde les noms propres (entreprises, hôtels, lieux, logiciels), les montants et les dates. Conserve les retours à la ligne et les listes (« - »). Ne résume pas, n’ajoute rien. Si un texte se termine par « […] », garde « […] » à la fin. Réponds uniquement en JSON : {"annonces":[{"id":"…","titre":"…","texte":"…"}]}, dans le même ordre.' },
        { role: 'user', content: JSON.stringify({ annonces: entree }) },
      ],
    };
    let r;
    try {
      requetes++;
      r = await fetch('https://models.github.ai/inference/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(corps) });
    } catch (e) { rapport.detail.push('réseau : ' + e.message); break; }
    if (r.status === 429) { rapport.detail.push('limite gratuite du jour atteinte : la suite sera traduite demain'); break; }
    if (!r.ok) {
      const msg = (await r.text()).slice(0, 200);
      if ((r.status === 400 || r.status === 404) && modele < MODELES.length - 1) { modele++; i -= LOT; continue; }
      rapport.detail.push(`erreur ${r.status} : ${msg}`); break;
    }
    try {
      const j = await r.json();
      const rep = JSON.parse(j.choices?.[0]?.message?.content || '{}').annonces || [];
      for (const t of rep) {
        const o = lot.find((x) => x.id === t.id);
        if (o && t.titre) { o.intituleFr = String(t.titre).trim(); o.descriptionFr = String(t.texte || '').trim(); faites++; }
      }
    } catch (e) { rapport.detail.push('réponse illisible : ' + e.message); }
    await sleep(4500); // la limite gratuite est d'environ 15 requêtes par minute
  }
  rapport.offres = faites;
  rapport.detail.unshift(`${faites} annonces traduites aujourd'hui (${MODELES[modele]})`);
  const restantes = offres.filter((o) => !o.intituleFr && o.langue !== 'fr').length;
  if (restantes) rapport.detail.push(`${restantes} encore à traduire (prochains passages)`);
  console.log(rapport.detail.join(' · '));
}

/* ---------- Passage du jour ---------- */
const fichier = new URL('../data/offres.json', import.meta.url);
let ancien = null;
try { ancien = JSON.parse(await readFile(fichier, 'utf8')); } catch { /* premier passage */ }

let offres = [];
const sources = [];
try {
  if (!pays.length) throw new Error('aucun pays dans config.json');
  offres = await eures();
  if (!offres.length && ratees.length) throw new Error(ratees[0]);
  // Pays en panne aujourd'hui : on garde leurs annonces de la veille
  if (paysEnPanne.size && ancien?.offres?.length && !ancien.exemple) {
    const ids = new Set(offres.map((o) => o.id));
    const reprises = ancien.offres.filter((o) => paysEnPanne.has(o.pays) && !ids.has(o.id));
    offres.push(...reprises);
    for (const c of paysEnPanne) { const p = pays.find((x) => x.code === c); const e = etat[`EURES ${p?.nom || c}`]; if (e) e.repris = reprises.filter((o) => o.pays === c).length; }
  }
  if (ratees.length) etat['Recherches ratées'] = { detail: ratees.slice(0, 20) };
  sources.push('EURES');
} catch (e) {
  console.error('EURES :', e.message);
  etat.EURES = { erreur: e.message };
  if (ancien?.offres?.length && !ancien.exemple) {
    offres = ancien.offres;
    etat.EURES.repris = offres.length;
    sources.push('EURES (annonces de la veille)');
  } else {
    offres = [];
  }
}

// Workable, en plus d'EURES (en cas de panne, ses annonces de la veille sont gardées)
try {
  const wk = await workable();
  const cle = (o) => `${norm(o.intitule)}|${norm(o.entreprise)}`;
  const vus = new Set(offres.map(cle));
  const nouvelles = wk.filter((o) => !vus.has(cle(o)));
  if (!wk.length && ancien?.offres?.length) {
    const hier = ancien.offres.filter((o) => o.source === 'Workable');
    offres.push(...hier);
    if (hier.length) etat.Workable = { detail: [`aucune réponse aujourd'hui : ${hier.length} annonces de la veille gardées`] };
  } else offres.push(...nouvelles);
  sources.push('Workable');
} catch (e) {
  console.error('Workable :', e.message);
  etat.Workable = { erreur: e.message };
  offres.push(...(ancien?.offres || []).filter((o) => o.source === 'Workable'));
}
if (ratees.length) etat['Recherches ratées'] = { detail: ratees.slice(0, 20) };
if (!offres.length) { console.log('Aucune annonce : fichier existant conservé.'); process.exit(0); }

offres = [...new Map(offres.map((o) => [o.id, o])).values()]; // une seule fois chaque annonce

// Règles posées dans l'appli (« Ce que je ne veux plus voir »)
const ex = config.exclusions || {};
const avant = offres.length;
offres = offres.filter((o) => {
  const titre = ' ' + norm(o.intitule) + ' ', emp = norm(o.entreprise);
  if ((ex.mots || []).some((m) => m && titre.includes(' ' + norm(m)))) return false;
  if (emp && (ex.employeurs || []).some((m) => m && emp.includes(norm(m)))) return false;
  if ((ex.contrats || []).includes(o.typeContrat)) return false;
  if (ex.tempsPartiel && /partiel/i.test(o.dureeTravail || '')) return false;
  return true;
});
etat.Exclusions = { detail: [`${avant - offres.length} annonces non récupérées (règles posées dans l'appli)`] };

offres.sort((a, b) => (b.dateCreation || '').localeCompare(a.dateCreation || ''));
await traduire(offres, ancien);
await mkdir(new URL('../data/', import.meta.url), { recursive: true });
await writeFile(fichier, JSON.stringify({ genere: new Date().toISOString(), sources, etat, motsCles, pays, nombre: offres.length, offres }, null, 1));
console.log(`${offres.length} offres écrites (${sources.join(' + ')})`);
