// Renders public/favicon.svg to the PNG icons the manifest needs (uses the preinstalled Chromium).
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
// Playwright is not a project dependency: use a local install or the global one.
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
const { chromium } = pw;
import { readFileSync, mkdirSync } from 'node:fs';
const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
async function render(file, size, html) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${html}</body></html>`);
  await page.screenshot({ path: new URL(`../public/icons/${file}`, import.meta.url).pathname, omitBackground: true });
}
const img = (s) => svg.replace('<svg ', `<svg width="${s}" height="${s}" `);
await render('icon-192.png', 192, img(192));
await render('icon-512.png', 512, img(512));
// Maskable: full-bleed background, logo inside the 80% safe zone.
await render('maskable-512.png', 512, `<div style="width:512px;height:512px;background:#1a3d20;display:grid;place-items:center">${img(400).replace('rx="112"', 'rx="0"')}</div>`);
// Monochrome badge for the Android status bar.
await render('badge-96.png', 96, `<div style="filter:brightness(0) invert(1)">${img(96).replace('<rect width="512" height="512" rx="112" fill="#1a3d20"/>', '')}</div>`);
await browser.close();
console.log('icons written');
