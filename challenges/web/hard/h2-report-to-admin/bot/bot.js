'use strict';
/*
 * Обращеніе moderator bot — H2 "Report to Admin".
 *
 * A tiny HTTP service the app calls on "Пожаловаться". It opens the reported ticket in a real
 * headless Chromium carrying the moderator session cookie, waits a few seconds (so any injected
 * script runs as the moderator), and closes. It only ever visits the app's own /ticket/ pages —
 * never an attacker-chosen URL — so it is not itself an SSRF primitive. It holds no flag.
 */
const http = require('http');
const dns = require('dns').promises;
const puppeteer = require('puppeteer-core');
const fs = require('fs').promises;

const PORT = process.env.PORT || 3000;
const BOT_SECRET = process.env.BOT_SECRET || 'dev-bot-secret';
const APP_ORIGIN = process.env.APP_ORIGIN || 'http://app:8080';
const CHROME = process.env.CHROME_PATH || '/usr/bin/chromium';
const DWELL_MS = Number(process.env.DWELL_MS || 4000);

// Navigate by IP, not hostname: modern Chromium auto-upgrades http:// navigations to a bare
// hostname to https:// (ERR_SSL_PROTOCOL_ERROR against this plain-HTTP app), but leaves raw-IP
// http:// navigations alone. The URL is still validated against APP_ORIGIN before this.
async function toIpUrl(url) {
  const u = new URL(url);
  const { address } = await dns.lookup(u.hostname, { family: 4 });
  u.hostname = address;
  return u.toString();
}

// `sid` is the moderator session, supplied by the app per request (never stored here).
async function visit(url, sid) {
  const navUrl = await toIpUrl(url);
  const profile = await fs.mkdtemp('/tmp/h2-chrome-');
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: [
      '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
      '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      // Chromium threads count toward the platform's 128-task cgroup limit.
      '--renderer-process-limit=1', '--num-raster-threads=1',
      '--disable-software-rasterizer', '--disable-extensions',
      `--user-data-dir=${profile}`,
    ],
  });
  try {
    // Each visit has its own browser and profile. Reuse its blank tab.
    const [blank] = await browser.pages();
    const page = blank ?? await browser.newPage();
    if (sid) {
      await browser.setCookie({ name: 'sid', value: sid, domain: new URL(navUrl).hostname, httpOnly: true, sameSite: 'Lax' });
    }
    const response = await page.goto(navUrl, { waitUntil: 'domcontentloaded', timeout: 8000 });
    if (!response || !response.ok()) throw new Error('Ticket page unavailable');
    await new Promise((r) => setTimeout(r, DWELL_MS));  // let injected script fetch + exfil
  } finally {
    await browser.close().catch(() => {});
    await fs.rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end('ok');
  }
  if (req.method !== 'POST' || req.url !== '/visit') {
    res.writeHead(404);
    return res.end();
  }
  if (req.headers['x-bot-secret'] !== BOT_SECRET) {
    res.writeHead(403);
    return res.end('forbidden');
  }
  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 4096) req.destroy(); });
  req.on('end', async () => {
    let url, sid;
    try { const j = JSON.parse(body); url = j.url; sid = j.sid; } catch (_) { /* bad json */ }
    if (typeof url !== 'string' || !url.startsWith(APP_ORIGIN + '/ticket/')) {
      res.writeHead(400, { 'content-type': 'text/plain' });
      return res.end('bad url');
    }
    try {
      await visit(url, typeof sid === 'string' ? sid : null);
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('visited');
    } catch (e) {
      console.error('visit failed:', e && e.message);
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end('error');
    }
  });
});

server.listen(PORT, () => console.log(`admin-bot listening on ${PORT}`));
