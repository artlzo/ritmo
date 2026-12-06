// Shared by run.cjs (visual check) and smoke.cjs (smoke check).
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');

const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
};

// Freeze anything that moves, so the same app gives the same pixels.
const STILL = `*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}
  .tip,#tipBox{display:none!important}`;

// A tiny web server (the app needs http://, not file://).
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.mp3': 'audio/mpeg' };
function serve(dir) {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(dir, p);
      if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    }).listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${srv.address().port}/`, srv }));
  });
}

// Where the Tone.js CDN is blocked (some sandboxes), set TONE_JS to a local copy of Tone.js 15.3.5.
async function prepare(ctx) {
  if (process.env.TONE_JS) await ctx.route(/cdnjs\.cloudflare\.com\/.*Tone/, r => r.fulfill({ path: process.env.TONE_JS, contentType: 'text/javascript' }));
}

module.exports = { SIZES, STILL, serve, prepare };
