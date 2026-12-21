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
  // 297 mm = 1123 px à 96 ppp.
  const height = await page.evaluate(() => Math.max(
    document.documentElement.scrollHeight,
    ...['aside', 'main'].map((s) => document.querySelector(s).scrollHeight)));
  if (height > 1123) {
    console.error(`! Le contenu dépasse une page (${height} px pour 1123) : raccourcir le texte. PDF non généré.`);
    process.exitCode = 1;
    await browser.close();
    return;
  }

  const out = path.join(__dirname, '../cv-mohamed-sagbohan.pdf');
  await page.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
  await browser.close();
  console.log(`PDF généré : ${out}`);
})();
