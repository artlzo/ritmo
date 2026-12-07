// Smoke check: walks through the two-minute routine on desktop and phone, the way you would,
// takes a screenshot after each step and stops on any error. It can't listen: sound is yours.
//
//   node .github/visual/smoke.cjs        → smoke-report/ (one PNG per step) + a pass/fail list
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { SIZES, STILL, serve, prepare } = require('./lib.cjs');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.resolve(process.env.SMOKE_OUT || path.join(ROOT, 'smoke-report'));
const wait = ms => new Promise(r => setTimeout(r, ms));

// Each step: what you'd do, then what should be true afterwards.
const STEPS = [
  ['Open the app', async p => {}, p => p.evaluate(() => !!document.querySelector('#notArea svg'))],
  ['Play the groove', async p => { await p.click('#playBtn'); await wait(1500); },
    p => p.evaluate(() => Tone.getTransport().state === 'started')],
  ['Change the tempo while it plays', async p => { await p.click('#bpmUp'); await p.click('#bpmUp'); await wait(500); },
    p => p.evaluate(() => S.bpm === 82 && Tone.getTransport().state === 'started')],
  ['Turn the metronome on', async (p, size) => {
      if (size === 'phone') { await p.click('#pbMoreBtn'); await p.click('.pb-row:has-text("Metronome")'); }
      else await p.click('button[aria-label="Metronome"]');
      await p.locator('#pop-met .tog').first().click(); await wait(800);
    }, p => p.evaluate(() => S.met !== 'off')],
  ['Turn the loop off', async (p, size) => {
      await p.keyboard.press('Escape'); await p.mouse.click(5, 300);
      if (size === 'phone') { await p.click('#pbMoreBtn'); await p.click('.pb-row:has-text("Playback")'); }
      else await p.click('.ly-play-car');
      await p.locator('#playback .tog').filter({ has: p.locator('#loopTog') }).click(); await wait(300);
    }, p => p.evaluate(() => PR.loop === false)],
  ['Stop', async p => { await p.keyboard.press('Escape'); await p.mouse.click(5, 300); await p.click('#playBtn'); await wait(300); },
    p => p.evaluate(() => Tone.getTransport().state !== 'started')],
  ['Switch to Sheet view', async (p, size) => {
      if (size === 'phone') { await p.click('#pbMoreBtn'); await p.click('.pb-row:has-text("Sheet view")'); await p.mouse.click(5, 300); }
      else await p.click('.ly-view .seg-b[data-v="sheet"]');
      await wait(300);
    }, p => p.evaluate(() => LY.view === 'sheet' && !!document.querySelector('#notArea svg'))],
  ['Switch to dark', async (p, size) => {
      if (size === 'phone') await p.click('.ly-side-open');
      await p.click('#settingsBtn'); await p.locator('.ly-settings button:visible', { hasText: 'Dark' }).first().click(); await wait(200);
    }, p => p.evaluate(() => document.documentElement.dataset.theme === 'dark')],
  ['Back to light, close settings', async p => {
      await p.locator('.ly-settings button:visible', { hasText: 'Light' }).first().click(); await p.locator('.ly-settings button:visible', { hasText: 'Done' }).first().click(); await wait(200);
    }, p => p.evaluate(() => document.documentElement.dataset.theme !== 'dark')],
  ['Copy image', async (p, size) => {
      if (size === 'phone') { await p.keyboard.press('Escape'); await p.click('#pbMoreBtn'); await p.click('.pb-row:has-text("Copy image")'); }
      else await p.click('#copyPngBtn');
      await wait(1500);
    }, p => p.evaluate(async () => { const it = await navigator.clipboard.read(); return it.some(i => i.types.includes('image/png')); })],
  ['Print preview', async p => { await p.emulateMedia({ media: 'print' }); await wait(300); },
    p => p.evaluate(() => { const s = document.querySelector('#notArea svg'); return !!s && s.getBoundingClientRect().height > 0; })],
];

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const { url, srv } = await serve(ROOT);
  let failed = 0; const lines = [];
  for (const [size, opts] of Object.entries(SIZES)) {
    const ctx = await browser.newContext({ ...opts, deviceScaleFactor: 1, colorScheme: 'light' });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url.replace(/\/$/, '') });
    await prepare(ctx);
    await ctx.addInitScript(() => { if (location.protocol === 'http:' && !sessionStorage.seeded) { localStorage.clear(); localStorage.setItem('ritmo.onboarded', '1'); localStorage.setItem('ritmo.theme', 'light'); sessionStorage.seeded = 1; } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.addStyleTag({ content: STILL });
    for (let i = 0; i < STEPS.length; i++) {
      const [name, act, check] = STEPS[i];
      let ok = false, why = '';
      try { await act(page, size); ok = await check(page); if (!ok) why = 'did not do what it should'; }
      catch (e) { why = e.message.split('\n')[0]; }
      if (errors.length) { ok = false; why = 'error in the app: ' + errors.splice(0).join(' | '); }
      await page.screenshot({ path: path.join(OUT, `${size}-${String(i + 1).padStart(2, '0')}-${name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}.png`) });
      lines.push(`${ok ? '✓' : '✗'} ${size} · ${name}${ok ? '' : ` — ${why}`}`);
      if (!ok) failed++;
    }
    await ctx.close();
  }
  srv.close(); await browser.close();
  const md = (failed ? `### Smoke check: ${failed} step${failed > 1 ? 's' : ''} failed\n\n` : `### Smoke check passed\n\n`) +
    lines.map(l => `- ${l}`).join('\n') + '\n\nSound isn\'t checked here: listen on headphones and a phone speaker.\n';
  fs.writeFileSync(path.join(OUT, 'summary.md'), md);
  console.log(lines.join('\n'));
  console.log(failed ? `\n${failed} step(s) failed. Screenshots: ${OUT}` : `\nAll steps passed. Screenshots: ${OUT}`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
