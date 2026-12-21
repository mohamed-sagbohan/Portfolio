// Génère cv-mohamed-sagbohan.pdf (racine du dépôt) à partir de cv/cv.html.
// Utilise le Playwright du dossier automation :
//   cd automation && npm ci && npx playwright install chromium   (une seule fois)
//   node cv/render.cjs                                           (depuis la racine du dépôt)
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require(path.join(__dirname, '../automation/node_modules/playwright'));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(__dirname, 'cv.html')).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);

  // Le CV doit tenir sur une page : on signale tout débordement des colonnes.
  const over = await page.evaluate(() =>
    ['aside', 'main'].filter((s) => { const e = document.querySelector(s); return e.scrollHeight > e.clientHeight; }));
  if (over.length) console.warn(`! Le contenu déborde de la page (${over.join(', ')}) : raccourcir le texte.`);

  const out = path.join(__dirname, '../cv-mohamed-sagbohan.pdf');
  await page.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
  await browser.close();
  console.log(`PDF généré : ${out}`);
})();
