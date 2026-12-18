// Met à jour la section Projets de index.html et les captures d'écran.
// Mode d'emploi : automation/README.md
import { readFile, writeFile, access } from 'node:fs/promises';

const OWNER = 'mohamed-sagbohan';
const SELF = 'portfolio';
const TOPIC = 'portfolio';
const START = '<!-- PROJETS:DEBUT (généré par automation/sync.mjs, ne pas modifier à la main) -->';
const END = '<!-- PROJETS:FIN -->';
const SIZE = { width: 1200, height: 840 };
const MIN_CHANGE = 0.03; // part de l'image qui doit changer pour remplacer une capture

const root = new URL('../', import.meta.url);
const token = process.env.PORTFOLIO_TOKEN || process.env.GITHUB_TOKEN;

const warn = (msg) => console.log(process.env.GITHUB_ACTIONS ? `::warning::${msg}` : `! ${msg}`);

// ---------- GitHub ----------

// Renvoie null si la ressource est absente ou privée ; toute autre erreur arrête
// la mise à jour pour ne jamais publier une page incomplète.
async function github(path, raw = false) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      'User-Agent': 'portfolio-sync',
      Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub ${res.status} sur ${path}`);
  return res.json();
}

const repoFile = async (repo, file) => {
  try {
    return await github(`/repos/${OWNER}/${repo}/contents/${file}`, true);
  } catch (e) {
    if (!(e instanceof SyntaxError)) throw e;
    warn(`${repo}/${file} n'est pas un JSON valide, fichier ignoré`);
    return null;
  }
};

async function taggedRepos() {
  // Le jeton facultatif ajoute les dépôts privés à la liste publique.
  const paths = [`/users/${OWNER}/repos?`];
  if (process.env.PORTFOLIO_TOKEN) paths.push('/user/repos?affiliation=owner&');
  const repos = new Map();
  for (const path of paths) {
    for (let page = 1; ; page++) {
      const batch = await github(`${path}per_page=100&sort=created&page=${page}`);
      for (const r of batch) repos.set(r.name, r);
      if (batch.length < 100) break;
    }
  }
  return [...repos.values()].filter((r) => r.name !== SELF && r.topics?.includes(TOPIC));
}

const KNOWN = {
  next: 'Next.js', react: 'React', vue: 'Vue', '@angular/core': 'Angular', typescript: 'TypeScript',
  'laravel/framework': 'Laravel', express: 'Express', tailwindcss: 'Tailwind CSS',
  '@supabase/supabase-js': 'Supabase', three: 'Three.js', gsap: 'GSAP', vite: 'Vite',
};

async function detectStack(repo) {
  const [pkg, composer, languages] = await Promise.all([
    repoFile(repo, 'package.json'),
    repoFile(repo, 'composer.json'),
    github(`/repos/${OWNER}/${repo}/languages`),
  ]);
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies, ...composer?.require };
  const found = Object.keys(KNOWN).filter((d) => d in deps).map((d) => KNOWN[d]);
  return (found.length ? found : Object.keys(languages ?? {})).slice(0, 4);
}

// Priorité : portfolio.json du dépôt, puis projects.json, puis la fiche GitHub.
async function resolve(entry) {
  if (!entry.repo) return entry;
  const meta = await github(`/repos/${OWNER}/${entry.repo}`);
  const own = meta ? await repoFile(entry.repo, 'portfolio.json') : null;
  const p = { ...entry, ...own, repo: entry.repo };
  p.title ??= entry.repo.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
  p.description ??= meta?.description;
  p.url ??= meta?.homepage || undefined;
  p.stack ??= meta ? await detectStack(entry.repo) : [];
  p.code = meta && !meta.private ? meta.html_url : undefined;
  if (p.url && !/^https?:\/\//.test(p.url)) {
    warn(`${p.title} : adresse du site ignorée (${p.url})`);
    p.url = undefined;
  }
  return p;
}

// ---------- Captures ----------

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const imagePath = (p) => new URL(`projects/${p.image}`, root);
const exists = (url) => access(url).then(() => true, () => false);

// Compare deux images dans le navigateur : part de pixels nettement différents,
// et variété de la nouvelle capture (0 = écran uni, donc page vide).
function compareInPage([before, after]) {
  const load = async (b64) => {
    const img = new Image();
    img.src = `data:image/jpeg;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 300; c.height = 210;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, 300, 210);
    return ctx.getImageData(0, 0, 300, 210).data;
  };
  return (async () => {
    const b = await load(after);
    const a = before && await load(before);
    let changed = 0, varied = 0;
    for (let i = 0; i < b.length; i += 4) {
      const far = (x, j) => Math.abs(x[j] - b[i]) + Math.abs(x[j + 1] - b[i + 1]) + Math.abs(x[j + 2] - b[i + 2]) > 60;
      if (a && far(a, i)) changed++;
      if (far(b, 0)) varied++;
    }
    const total = b.length / 4;
    return { changed: a ? changed / total : 1, varied: varied / total };
  })();
}

async function capture(projects) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const tool = await browser.newPage();
    for (const p of projects) {
      const context = await browser.newContext({
        viewport: SIZE, locale: 'fr-FR', timezoneId: 'Africa/Porto-Novo', reducedMotion: 'reduce', colorScheme: 'dark',
      });
      try {
        const page = await context.newPage();
        const res = await page.goto(p.url, { waitUntil: 'load', timeout: 45_000 });
        if (!res?.ok()) throw new Error(`réponse ${res?.status()}`);
        await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
        // Referme un éventuel bandeau cookies avant la photo.
        await page.getByRole('button', { name: /^(tout refuser|refuser|reject all)$/i }).first()
          .click({ timeout: 2000 }).catch(() => {});
        await page.waitForTimeout(3000);
        const shot = await page.screenshot({ type: 'jpeg', quality: 82 });
        const old = await exists(imagePath(p)) ? (await readFile(imagePath(p))).toString('base64') : null;
        const { changed, varied } = await tool.evaluate(compareInPage, [old, shot.toString('base64')]);
        if (varied < 0.01) throw new Error('page vide');
        if (changed >= MIN_CHANGE) await writeFile(imagePath(p), shot);
        console.log(`${p.title} : ${(changed * 100).toFixed(1)} % de différence${changed >= MIN_CHANGE ? ', capture remplacée' : ''}`);
      } catch (e) {
        warn(`${p.title} : capture conservée telle quelle (${e.message.split('\n')[0]})`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}

// ---------- HTML ----------

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const link = (cls, href, label, arrow) =>
  `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noreferrer noopener">${label} <span aria-hidden="true">${arrow}</span></a>`;

function card(p, feature = false) {
  const cover = p.cover ?? [p.title];
  const visual = p.hasImage
    ? `<img class="shotimg" src="projects/${esc(p.image)}" alt="${esc(p.alt ?? `Page d'accueil de ${p.title}`)}" width="${SIZE.width}" height="${SIZE.height}"${feature ? '' : ' loading="lazy"'} decoding="async">`
    : `<div class="cover"><b>${cover.map(esc).join('<br>')}</b>${p.coverNote ? `<small>${esc(p.coverNote)}</small>` : ''}</div>`;
  const type = esc(p.type ?? 'Projet web');
  const tag = p.study ? `<span class="ptag wip">Projet d'étude</span>`
    : p.url ? `<span class="ptag"><span class="live">En production</span> · ${type}</span>`
    : `<span class="ptag">Projet GitHub · ${type}</span>`;
  const links = [
    p.url && link('plink', p.url, 'Voir le site', '→'),
    p.code && link('plink alt', p.code, feature || !p.url ? 'Code source' : 'Code', '↗'),
    p.repo && !p.code && '<span class="pnote">Dépôt privé</span>',
    p.note && !p.url && `<span class="pnote">${esc(p.note)}</span>`,
  ].filter(Boolean);
  return [
    `<article class="proj ${feature ? 'feature ' : ''}reveal">`,
    `  <div class="shot">${visual}</div>`,
    '  <div class="body">',
    `    ${tag}`,
    `    <h3>${esc(p.title)}</h3>`,
    `    <p>${esc(p.description)}</p>`,
    ...(p.stack?.length ? [`    <ul class="stack">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`] : []),
    '    <div class="plinks">',
    ...links.map((l) => `      ${l}`),
    '    </div>',
    '  </div>',
    '</article>',
  ];
}

// Rangées de 3, complétées par des rangées de 2 pour éviter une carte isolée.
function rows(n) {
  const out = [];
  while (n > 0) {
    const size = n === 3 || n >= 5 ? 3 : Math.min(n, 2);
    out.push(size);
    n -= size;
  }
  return out;
}

function render([first, ...rest]) {
  const lines = [...card(first, true), ''];
  for (const size of rows(rest.length)) {
    lines.push(`<div class="projects ${size === 3 ? 'trio' : 'duo'}">`);
    rest.splice(0, size).forEach((p, i) => {
      if (i) lines.push('');
      lines.push(...card(p).map((l) => `  ${l}`));
    });
    lines.push('</div>', '');
  }
  lines.pop();
  return lines.map((l) => (l ? `        ${l}` : '')).join('\n');
}

// ---------- Programme ----------

const catalog = JSON.parse(await readFile(new URL('projects/projects.json', root), 'utf8'));
const listed = new Set(catalog.map((p) => p.repo?.toLowerCase()));
const found = (await taggedRepos()).filter((r) => !listed.has(r.name.toLowerCase()));
if (found.length) console.log(`Nouveaux projets : ${found.map((r) => r.name).join(', ')}`);

const projects = [];
for (const entry of [...catalog, ...found.map((r) => ({ repo: r.name }))]) {
  const p = await resolve(entry);
  if (!p.description) {
    warn(`${p.title} : pas de description sur GitHub, projet non affiché`);
    continue;
  }
  // Le nom de fichier ne doit jamais sortir du dossier projects/.
  if (!/^[\w-]+\.jpg$/.test(p.image ?? '')) p.image = `${slug(p.repo ?? p.title)}.jpg`;
  projects.push(p);
}

if (!process.argv.includes('--no-shots')) await capture(projects.filter((p) => p.url));
for (const p of projects) p.hasImage = await exists(imagePath(p));

const indexPath = new URL('index.html', root);
const html = await readFile(indexPath, 'utf8');
const eol = html.includes('\r\n') ? '\r\n' : '\n';
const from = html.indexOf(START);
const to = html.indexOf(END);
if (from < 0 || to < from) throw new Error('Repères PROJETS introuvables dans index.html');
const next = `${html.slice(0, from + START.length)}\n${render(projects)}\n        `.replace(/\r?\n/g, eol) + html.slice(to);
if (next !== html) await writeFile(indexPath, next);
console.log(next === html ? 'Page déjà à jour.' : 'index.html mis à jour.');
