// Test ponctuel de l'appel à GitHub Models (diagnostic de la traduction)
const jeton = process.env.GITHUB_TOKEN;
const essais = [
  { nom: 'gpt-4.1-mini + json', url: 'https://models.github.ai/inference/chat/completions', corps: { model: 'openai/gpt-4.1-mini', response_format: { type: 'json_object' } } },
  { nom: 'gpt-4o-mini simple', url: 'https://models.github.ai/inference/chat/completions', corps: { model: 'openai/gpt-4o-mini' } },
  { nom: 'gpt-4o-mini + en-tête api', url: 'https://models.github.ai/inference/chat/completions', corps: { model: 'openai/gpt-4o-mini' }, entetes: { 'X-GitHub-Api-Version': '2022-11-28', Accept: 'application/vnd.github+json' } },
];
for (const e of essais) {
  const r = await fetch(e.url, { method: 'POST', headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json', ...(e.entetes || { Accept: 'application/json' }) }, body: JSON.stringify({ ...e.corps, messages: [{ role: 'user', content: 'Traduis en français et réponds en JSON {"t":"..."} : "Guest Relations Trainee"' }] }) });
  const t = await r.text();
  console.log(`=== ${e.nom} : ${r.status} ${r.headers.get('content-type')} (${t.length} car.)`);
  console.log(t.slice(0, 400));
}
