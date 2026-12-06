// Visual check: screenshots of Ritmo on this branch and on main, side by side,
// with every changed pixel marked in pink. Nothing to install but Playwright.
//
//   node .github/visual/run.cjs                 compare this folder to origin/main
//   node .github/visual/run.cjs --base <dir>    compare to another copy of the app
//   node .github/visual/run.cjs --only          just take this branch's screenshots
//
// Output: visual-report/index.html (open it in a browser) + the PNGs.
// GitHub runs the same script on every pull request (.github/workflows/checks.yml).
'use strict';
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { chromium } = require('playwright');
const { SIZES, STILL, serve, prepare } = require('./lib.cjs');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.resolve(process.env.VISUAL_OUT || path.join(ROOT, 'visual-report'));
const argv = process.argv.slice(2);
const ONLY = argv.includes('--only');
let BASE = argv.includes('--base') ? path.resolve(argv[argv.indexOf('--base') + 1]) : null;

// ── What gets photographed ────────────────────────────────────────────────
// Each scene × light/dark × desktop/phone (sizes in lib.cjs). Add a scene here when a new screen matters.
const THEMES = ['light', 'dark'];
const SCENES = [
  { id: 'groove', name: 'Groove (start screen)' },
  { id: 'sheet', name: 'Sheet view', store: { 'ritmo.view': 'sheet' } },
  { id: 'metronome', name: 'Metronome popover', desktop: 'button[aria-label="Metronome"]', phone: ['#pbMoreBtn', '.pb-row:has-text("Metronome")'] },
  { id: 'menu', name: 'Share menu (desktop), ⋯ menu (phone)', desktop: '#exportBtn', phone: '#pbMoreBtn' },
  { id: 'settings', name: 'Settings', desktop: '#settingsBtn', phone: ['.ly-side-open', '#settingsBtn'] },
];

async function clickAll(page, sel) {
  for (const s of [].concat(sel || [])) {
    const el = page.locator(s).filter({ visible: true }).first();
    try { await el.click({ timeout: 4000 }); await page.waitForTimeout(150); }
    catch (e) { console.warn(`  (couldn't click ${s}: ${e.message.split('\n')[0]})`); }
  }
}

async function shoot(browser, url, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const shots = [];
  for (const [size, opts] of Object.entries(SIZES)) for (const theme of THEMES) for (const sc of SCENES) {
    const ctx = await browser.newContext({ ...opts, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: 'reduce' });
    const store = { 'ritmo.onboarded': '1', 'ritmo.theme': theme, ...(sc.store || {}) };
    await ctx.addInitScript(s => { if (location.protocol === 'http:') for (const k in s) localStorage.setItem(k, s[k]); }, store);
    await prepare(ctx);
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.addStyleTag({ content: STILL });
    await page.waitForSelector('#notArea svg', { timeout: 15000 }).catch(() => {});
    await clickAll(page, sc[size]);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(300);
    const file = `${sc.id}-${size}-${theme}.png`;
    await page.screenshot({ path: path.join(dir, file) });
    shots.push({ file, scene: sc.name, size, theme });
    await ctx.close();
  }
  return shots;
}

// Compare two PNGs inside the browser (canvas), so no image library is needed.
async function compare(page, a, b) {
  return page.evaluate(async ([a, b]) => {
    const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const [A, B] = await Promise.all([load(a), load(b)]);
    const w = Math.max(A.width, B.width), h = Math.max(A.height, B.height);
    const px = img => { const c = new OffscreenCanvas(w, h), x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, w, h).data; };
    const pa = px(A), pb = px(B), out = new OffscreenCanvas(w, h), ox = out.getContext('2d'), od = ox.createImageData(w, h);
    let n = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < pa.length; i += 4) {
      const d = Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]);
      if (d > 24) { const p = i / 4, x = p % w, y = (p - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); n++; od.data[i] = 255; od.data[i + 1] = 0; od.data[i + 2] = 140; od.data[i + 3] = 255; }
      else { const g = (pb[i] + pb[i + 1] + pb[i + 2]) / 3; od.data[i] = od.data[i + 1] = od.data[i + 2] = 255 - (255 - g) * 0.25; od.data[i + 3] = 255; }
    }
    ox.putImageData(od, 0, 0);
    // a pink box around everything that changed, so a 1px nudge is easy to find
    if (n) { ox.strokeStyle = '#ff008c'; ox.lineWidth = 3; ox.strokeRect(x0 - 12, y0 - 12, x1 - x0 + 24, y1 - y0 + 24); }
    const blob = await out.convertToBlob({ type: 'image/png' });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return { changed: n, pct: n / (w * h) * 100, diff: btoa(s) };
  }, [a, b]);
}

const dataUrl = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  let tmpBase = null;
  if (!ONLY && !BASE) {
    tmpBase = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ritmo-main-'));
    execSync(`git -C "${ROOT}" fetch -q origin main && git -C "${ROOT}" archive origin/main | tar -x -C "${tmpBase}"`);
    BASE = tmpBase;
  }
  const browser = await chromium.launch();
  const head = await serve(ROOT);
  const shots = await shoot(browser, head.url, path.join(OUT, 'branch'));
  head.srv.close();
  if (ONLY) { await browser.close(); return console.log(`${shots.length} screenshots in ${path.join(OUT, 'branch')}`); }

  const base = await serve(BASE);
  await shoot(browser, base.url, path.join(OUT, 'main'));
  base.srv.close();

  const page = await browser.newPage();
  fs.mkdirSync(path.join(OUT, 'diff'), { recursive: true });
  const rows = [];
  for (const s of shots) {
    const a = path.join(OUT, 'main', s.file), b = path.join(OUT, 'branch', s.file);
    const r = await compare(page, dataUrl(a), dataUrl(b));
    fs.writeFileSync(path.join(OUT, 'diff', s.file), Buffer.from(r.diff, 'base64'));
    rows.push({ ...s, changed: r.changed, pct: r.pct });
  }
  await browser.close();
  if (tmpBase) fs.rmSync(tmpBase, { recursive: true, force: true });

  const changed = rows.filter(r => r.changed > 0);
  fs.writeFileSync(path.join(OUT, 'index.html'), report(rows, changed));
  fs.writeFileSync(path.join(OUT, 'summary.md'), summary(rows, changed));
  fs.writeFileSync(path.join(OUT, 'changed.txt'), String(changed.length));
  console.log(changed.length ? `${changed.length} of ${rows.length} screens look different from main:` : `All ${rows.length} screens look the same as main.`);
  changed.forEach(r => console.log(`  ${r.scene} · ${r.size} · ${r.theme} (${r.pct.toFixed(2)}% of pixels)`));
  console.log(`Report: ${path.join(OUT, 'index.html')}`);
})().catch(e => { console.error(e); process.exit(1); });

function summary(rows, changed) {
  let s = changed.length ? `### ${changed.length} of ${rows.length} screens look different from main\n\nDownload **visual-report** below and open \`index.html\` to see main, this branch and the changes side by side.\n\n| Screen | Size | Theme | Pixels changed |\n|---|---|---|---|\n`
    : `### All ${rows.length} screens look the same as main\n`;
  changed.forEach(r => { s += `| ${r.scene} | ${r.size} | ${r.theme} | ${r.pct.toFixed(2)}% |\n`; });
  return s;
}

function report(rows, changed) {
  const card = r => `<section class="${r.changed ? 'chg' : 'same'}"><h2>${r.scene} <span>${r.size} · ${r.theme}</span>
    <em>${r.changed ? r.pct.toFixed(2) + '% of pixels changed' : 'No change'}</em></h2>
    <div class="row ${r.size}"><figure><a href="main/${r.file}" target="_blank"><img src="main/${r.file}"></a><figcaption>Main</figcaption></figure>
    <figure><a href="branch/${r.file}" target="_blank"><img src="branch/${r.file}"></a><figcaption>This branch</figcaption></figure>
    <figure><a href="diff/${r.file}" target="_blank"><img src="diff/${r.file}"></a><figcaption>What changed (pink)</figcaption></figure></div></section>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Ritmo visual check</title><style>
  body{font:14px/1.5 -apple-system,system-ui,sans-serif;margin:0;padding:32px;background:#f4f4f5;color:#18181b}
  h1{font-size:20px;margin:0 0 4px}p{margin:0 0 24px;color:#52525b}
  label{display:inline-flex;gap:6px;align-items:center;margin-bottom:24px;cursor:pointer}
  section{background:#fff;border-radius:8px;padding:16px;margin-bottom:24px;box-shadow:0 1px 2px #0001}
  h2{font-size:14px;margin:0 0 12px;display:flex;gap:8px;align-items:baseline}h2 span{color:#71717a;font-weight:400}
  h2 em{margin-left:auto;font-style:normal;font-weight:500;color:#71717a}.chg h2 em{color:#db2777}
  .row{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.row.phone{grid-template-columns:repeat(3,minmax(0,300px))}
  figure{margin:0}img{width:100%;border:1px solid #e4e4e7;border-radius:4px;display:block}
  figcaption{font-size:12px;color:#71717a;margin-top:4px}body.hide .same{display:none}
  </style></head><body class="hide"><h1>Ritmo visual check</h1>
  <p>${changed.length ? `${changed.length} of ${rows.length} screens look different from main.` : `All ${rows.length} screens look the same as main.`}</p>
  <p>Click any picture to see it full size.</p>
  <label><input type="checkbox" onchange="document.body.classList.toggle('hide',!this.checked)"> Show unchanged screens too</label>
  ${[...changed, ...rows.filter(r => !r.changed)].map(card).join('\n')}</body></html>`;
}
