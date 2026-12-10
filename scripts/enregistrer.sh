#!/usr/bin/env bash
# Enregistre data/ sur GitHub (appelé après la collecte, puis après la traduction).
# Les nouveaux fichiers sont recopiés sur la dernière version du dépôt : aucun conflit possible.
set -e
message="$1"
git config user.name "offres-bot"
git config user.email "offres-bot@users.noreply.github.com"
rm -rf /tmp/data-nouveau && cp -r data /tmp/data-nouveau
for essai in 1 2 3; do
  git fetch -q origin main
  git reset -q --hard origin/main
  cp -r /tmp/data-nouveau/. data/
  git add data/
  if git diff --cached --quiet; then echo "Rien de nouveau."; exit 0; fi
  git commit -q -m "$message"
  if git push -q origin HEAD:main; then exit 0; fi
  echo "Envoi refusé (essai $essai), nouvel essai…"; sleep 10
done
exit 1
