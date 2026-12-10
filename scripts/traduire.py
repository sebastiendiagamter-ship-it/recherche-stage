"""Traduit en français les annonces de data/offres.json (champs intituleFr et descriptionFr).

Lancé par le robot du matin, après la collecte. Utilise Argos Translate : un traducteur libre
qui tourne sur la machine de GitHub, sans compte ni clé ni limite. Les modèles de langue
(anglais, espagnol, italien, grec, portugais) sont téléchargés une fois puis gardés en cache.
Les traductions déjà faites sont reprises par le robot : seules les nouvelles annonces passent ici.
Le temps est limité (config.json : traductionMinutes) ; ce qui reste est traduit le lendemain.

Usage : python3 scripts/traduire.py [--essai N]  (--essai : N annonces seulement, sans écrire)
"""
import json, os, re, sys, time
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
FICHIER = RACINE / 'data' / 'offres.json'
config = json.loads((RACINE / 'config.json').read_text(encoding='utf-8'))
MINUTES = float(config.get('traductionMinutes', 25))
LONGUEUR = int(config.get('traductionLongueur', 2500))
VERSION = 3  # à augmenter quand le traducteur change : les annonces déjà traduites seront refaites
# Langues d'origine prises en charge (pivot par l'anglais) ; un modèle absent de l'index Argos est simplement ignoré
LANGUES = ['en', 'es', 'it', 'el', 'pt', 'de', 'nl', 'pl', 'sv', 'da', 'fi', 'cs', 'sk', 'hu', 'ro', 'bg', 'et', 'lv', 'lt', 'sl', 'hr', 'nb']

essai = int(sys.argv[sys.argv.index('--essai') + 1]) if '--essai' in sys.argv else 0
debut = time.time()

import argostranslate.package as paquets
import argostranslate.translate as trad

def installer():
    voulus = {('en', 'fr')} | {(l, 'en') for l in LANGUES if l != 'en'}
    deja = {(p.from_code, p.to_code) for p in paquets.get_installed_packages()}
    manquants = voulus - deja
    if not manquants:
        return
    paquets.update_package_index()
    for p in paquets.get_available_packages():
        if (p.from_code, p.to_code) in manquants:
            print(f'Téléchargement du modèle {p.from_code} → {p.to_code}…', flush=True)
            paquets.install_from_path(p.download())

def langue_de(o):
    """Langue détectée sur le texte lui-même (la langue déclarée par les sites est parfois fausse)."""
    texte = f"{o.get('intitule', '')}. {str(o.get('description', ''))[:800]}"
    try:
        from langdetect import detect, DetectorFactory
        DetectorFactory.seed = 0
        l = detect(texte)[:2]
        l = {'no': 'nb'}.get(l, l)
    except Exception:
        l = (o.get('langue') or 'en').lower()[:2]
    return l if l in LANGUES or l == 'fr' else 'en'

GENRE = re.compile(r'\s*\((?:[mwfdhx]\s*/\s*){2,3}[mwfdhx]?\*?\)|\s*\b[mwfd]/[mwfd]/[mwfdx]\b', re.I)

# Mots de stage que le traducteur comprend mal dans les titres : remplacés avant traduction
GLOSSAIRE = [
    (r'pr[aá]cticas remuneradas', 'paid internship'), (r'\ben pr[aá]cticas\b', 'intern'), (r'\bpr[aá]cticas\b', 'internship'),
    (r'meewerkstage', 'internship'), (r'\bstagiair(e)?\b', 'intern'), (r'praktikant(in)?', 'intern'), (r'praktikum', 'internship'),
    (r'werkstudent(in)?', 'student assistant'), (r'πρακτική άσκηση', 'internship'), (r'\btirocinio\b', 'internship'), (r'\bstagista\b', 'intern'),
    (r'est[aá]gio', 'internship'),
]

def titre_propre(t):
    t = GENRE.sub('', t or '').strip()
    for motif, remplacement in GLOSSAIRE:
        t = re.sub(motif, remplacement, t, flags=re.I)
    lettres = [c for c in t if c.isalpha()]
    if lettres and sum(c.isupper() for c in lettres) / len(lettres) > 0.8:
        t = t.lower()  # « PERIODISTAS » est mal compris en majuscules
    return t

def couper(texte):
    if len(texte) <= LONGUEUR:
        return texte, False
    t = texte[:LONGUEUR]
    i = t.rfind('\n')
    return (t[:i] if i > LONGUEUR * 0.6 else re.sub(r'\s\S*$', '', t)), True

def traduire_texte(texte, src):
    """Ligne par ligne, pour garder les paragraphes et les listes (« - »)."""
    sortie = []
    for ligne in texte.split('\n'):
        s = ligne.strip()
        if not s or not re.search(r'[A-Za-zÀ-ÿΑ-Ωα-ω]', s):
            sortie.append(ligne)
            continue
        puce = re.match(r'^([-•*]\s+)', s)
        corps = s[puce.end():] if puce else s
        sortie.append(('- ' if puce else '') + propre(trad.translate(corps, src, 'fr')))
    return '\n'.join(sortie)

def propre(t):
    """Petites retouches typographiques (« l ' enquête » -> « l'enquête »)."""
    t = re.sub(r"\b([lLdDjJnNsScCmMtT]|qu|Qu|jusqu|lorsqu|puisqu) ?['’] ", r"\1'", t)
    t = re.sub(r'\bInternation\b', 'Stage', t)
    return re.sub(r"\s+([,.])", r"\1", t).strip()

def main():
    j = json.loads(FICHIER.read_text(encoding='utf-8'))
    offres = j.get('offres', [])
    etat = j.setdefault('etat', {})
    rapport = etat.setdefault('Traduction', {'offres': 0, 'detail': []})
    # À traduire : les annonces sans traduction, et celles traduites depuis une langue mal identifiée
    for o in offres:
        if o.get('intituleFr') and o.get('version') != VERSION:
            o.pop('intituleFr', None); o.pop('descriptionFr', None)  # traducteur amélioré depuis : on refait
    a_faire = [o for o in offres if not o.get('intituleFr') and (o.get('langue') or '')[:2] != 'fr' and not o.get('exemple')]
    a_faire.sort(key=lambda o: (o.get('typeContrat') != 'STAGE', ''.join(chr(255 - ord(c)) for c in (o.get('dateCreation') or ''))))
    if essai:  # échantillon varié : 2 annonces par langue
        par_langue = {}
        for o in a_faire:
            par_langue.setdefault(langue_de(o), []).append(o)
        a_faire = [o for l in par_langue.values() for o in l[:2]][:essai]
    if not a_faire:
        print('Rien à traduire.')
        return
    installer()
    print(f'Modèles prêts en {time.time() - debut:.0f} s. {len(a_faire)} annonces à traduire.', flush=True)
    faites, francaises, erreurs = 0, 0, 0
    for o in a_faire:
        if time.time() - debut > MINUTES * 60:
            break
        src = langue_de(o)
        if src == 'fr':
            o['langue'] = 'fr'
            francaises += 1
            continue
        try:
            tf = propre(trad.translate(titre_propre(o.get('intitule', '')), src, 'fr'))
            o['intituleFr'] = tf[:1].upper() + tf[1:]
            o['langueTrad'] = src
            o['version'] = VERSION
            desc, coupee = couper(str(o.get('description') or ''))
            fr = traduire_texte(desc, src)
            if coupee:
                fr += "\n\n[…] (Traduction du début de l'annonce : le texte complet est dans la version d'origine.)"
            o['descriptionFr'] = fr
            faites += 1
            if essai:
                print(f"\n--- {o.get('intitule')} ({src}) ---\n→ {o['intituleFr']}\n{fr[:700]}", flush=True)
        except Exception as e:
            erreurs += 1
            print(f"Erreur sur {o.get('id')} : {e}", flush=True)
    duree = time.time() - debut
    reste = sum(1 for o in offres if not o.get('intituleFr') and (o.get('langue') or '')[:2] != 'fr')
    print(f'{faites} annonces traduites en {duree / 60:.1f} min ({faites / max(1, duree) * 60:.0f} par minute), {reste} restantes.', flush=True)
    if essai:
        return
    detail = [d for d in rapport.get('detail', []) if 'reprises' in d]
    detail.insert(0, f"{faites} annonces traduites aujourd'hui (Argos Translate, en {duree / 60:.0f} min)")
    if francaises:
        detail.append(f'{francaises} annonces déjà en français')
    if erreurs:
        detail.append(f'{erreurs} erreurs')
    if reste:
        detail.append(f'{reste} encore à traduire (prochains passages)')
    rapport['offres'] = faites
    rapport['detail'] = detail
    FICHIER.write_text(json.dumps(j, ensure_ascii=False, indent=1), encoding='utf-8')

if __name__ == '__main__':
    main()
