// Portfolio checks. Run with Node 22+ from the repository root. No dependencies.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const staged = process.argv.includes('--staged');
const git = (...args) => execFileSync('git', args, { maxBuffer: 12 * 1024 * 1024 });
const pages = ['index.html', 'research/index.html', 'background/index.html', 'publications/index.html'];
const policy = "default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; connect-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; worker-src 'none'";
const allowedHosts = new Set([
  'orcid.org', 'www.linkedin.com', 'iitr.ac.in', 'sites.google.com', 'www.dica.polimi.it',
  'www.ct.ntust.edu.tw', 'doi.org', 'hdl.handle.net', 'link.springer.com'
]);
const external = new Set();
const files = new Map();
const problems = [];
function check(ok, file, reason) {
  if (!ok) problems.push(file + ' — ' + reason);
}
const hash = (data, fmt = 'hex') => createHash('sha256').update(data).digest(fmt);
const content = path => files.get(path)?.toString('utf8') ?? '';

function readIndex() {
  for (const entry of git('ls-files', '--stage', '-z').toString().split('\0').filter(Boolean)) {
    const [meta, file] = entry.split('\t');
    const [mode, sha, stage] = meta.split(' ');
    if (!/^100(644|755)$/.test(mode) || stage !== '0' || !/^[\w./-]+$/.test(file) || entry.split('\t').length !== 2) {
      throw new Error('Unsupported file, link, submodule or unresolved merge in the index');
    }
    // Inspect the indexed object before commit, including partially staged files.
    const bytes = staged ? git('cat-file', 'blob', sha) : readFileSync(file);
    files.set(file, bytes);
  }
}

// Read EXIF directory tags without logging values or locations.
function checkPhoto(name, bytes) {
  const bad = () => { throw new Error('Unexpected JPEG metadata'); };
  if (bytes.readUInt16BE(0) !== 0xffd8) bad();
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset++] !== 255) bad();
    while (bytes[offset] === 255) offset++;
    const marker = bytes[offset++];
    if (marker === 0xda) return;
    const size = bytes.readUInt16BE(offset);
    if (size < 2 || offset + size > bytes.length) bad();
    const data = bytes.subarray(offset + 2, offset + size);
    if (marker === 0xe1) {
      if (data.toString('latin1', 0, 6) !== 'Exif\0\0') bad();
      const tiff = data.subarray(6);
      const order = tiff.toString('ascii', 0, 2);
      if (!['II', 'MM'].includes(order)) bad();
      const short = i => order === 'II' ? tiff.readUInt16LE(i) : tiff.readUInt16BE(i);
      const long = i => order === 'II' ? tiff.readUInt32LE(i) : tiff.readUInt32BE(i);
      if (short(2) !== 42) bad();
      const start = long(4), count = short(start);
      for (let n = 0; n < count; n++) {
        const tag = short(start + 2 + n * 12);
        // Description, orientation, artist and copyright only. No GPS, device or nested EXIF.
        check([0x010e, 0x0112, 0x013b, 0x8298].includes(tag), name,
              tag === 0x8825 ? 'Remove GPS metadata' : 'Review and strip unnecessary EXIF');
      }
      check(long(start + 2 + count * 12) === 0, name, 'Remove embedded thumbnails');
    }
    check(![0xed, 0xfe].includes(marker), name, 'Review IPTC metadata or embedded comments');
    offset += size;
  }
  bad();
}

function checkFiles() {
  const fixed = new Set([...pages, '.nojekyll', '.gitignore', '.gitattributes', 'README.md',
    '.githooks/pre-commit', '.github/check-site.mjs', '.github/approved-assets.json',
    'robots.txt', 'sitemap.xml', 'site.js', 'style.css', 'assets/ridges.svg',
    'assets/bilal-kumar-2025.bib', 'assets/DM-Sans-LICENSE.txt', 'assets/Lora-LICENSE.txt']);
  for (const name of fixed) check(files.has(name), name, 'Missing expected file');
  const approved = JSON.parse(content('.github/approved-assets.json'));
  for (const name of Object.keys(approved)) check(files.has(name), name, 'Approved asset missing');
  for (const [name, bytes] of files) {
    if (/^assets\/(?:[\w-]+\.(?:jpg|woff)|cv\.pdf)$/.test(name)) {
      check(approved[name] === hash(bytes), name, 'Review this new or changed asset before updating its fingerprint');
      if (name.endsWith('.jpg')) {
        try { checkPhoto(name, bytes); }
        catch { check(false, name, 'Unreadable JPEG or nonstandard metadata. Export a clean copy'); }
      }
      if (name.endsWith('.pdf')) {
        const raw = bytes.toString('latin1');
        check(raw.startsWith('%PDF-') && !/\/(?:JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|Encrypt|SubmitForm|AcroForm)\b/.test(raw),
              name, 'Unexpected PDF format, attachments, forms or active content');
      }
      continue;
    }
    if (!fixed.has(name) && name !== '.github/workflows/portfolio.yml') {
      check(false, name, 'Unexpected file. Keep private documents and raw data outside this repository');
      continue;
    }
    const data = content(name);
    // Heuristics only. Never echo suspect values into public logs.
    check(!/-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk-(?:proj-)?|xox[baprs]-)[A-Za-z0-9_-]{20,}|(?:AKIA|ASIA)[A-Z0-9]{16}/.test(data),
          name, 'Possible credential or private key');
    check(!/(?:password|client_secret|api[_-]?key|access[_-]?token)\s*["']?\s*[:=]\s*["']?[A-Za-z0-9_.+/-]{10,}/i.test(data),
          name, 'Possible hard-coded secret');
    if (name.endsWith('.html') || name.endsWith('.md')) {
      check(!/\+91(?:[-\s]*\d){10}\b|(?:passport|date of birth|aadhaar|home address)\s*[:=]|(?:do not distribute|strictly confidential)/i.test(data),
            name, 'Review possible personal or confidential information');
    }
  }
}

function link(page, address, resource = false) {
  const raw = address.replaceAll('&amp;', '&');
  const site = 'https://bilalgeotech.github.io';
  if (raw === 'mailto:mohammad_b@eq.iitr.ac.in' && !resource) return;
  if (raw.startsWith('https://') && !raw.startsWith(site + '/')) {
    const host = raw.split('/')[2];
    const ok = !resource && allowedHosts.has(host) && !/[\\\s]/.test(raw);
    check(ok, page, 'Review external destination or remote resource');
    if (ok) external.add(raw);
    return;
  }
  const local = raw.startsWith(site + '/') ? raw.slice(site.length) : raw;
  if (!/^(?:\/(?!\/)|#)/.test(local) || /\\|\.\./.test(local)) {
    check(false, page, 'Use a local absolute path or an approved HTTPS link');
    return;
  }
  const [base, id] = local.split('#');
  let path = base ? base.slice(1).split('?')[0] : page;
  if (!path || path.endsWith('/')) path += 'index.html';
  check(files.has(path), page, 'Missing link target ' + path);
  if (id) check(content(path).includes('id="' + id + '"'), page, 'Missing section in ' + path);
}

function checkPages() {
  const sri = name => 'sha256-' + hash(files.get(name), 'base64');
  for (const path of pages) {
    const page = content(path);
    const tag = '<meta http-equiv="Content-Security-Policy" content="' + policy + '">';
    check(page.includes('<meta charset="utf-8">\n  ' + tag) && page.indexOf(tag) < page.indexOf('<script'),
          path, 'Missing or changed content security policy');
    check(page.includes('<meta name="referrer" content="no-referrer">'), path, 'Missing referrer policy');
    const scripts = page.match(/<script\b[^>]*>/gi) ?? [];
    const code = scripts.filter(t => t !== '<script type="application/ld+json">');
    check(code.length === 1 && /^<script defer src="\/site\.js\?v=\d+" integrity="[^"]+">$/.test(code[0])
          && code[0].includes('integrity="' + sri('site.js') + '"'), path, 'Unexpected script or stale integrity hash');
    const styles = (page.match(/<link\b[^>]*>/gi) ?? []).filter(t => /stylesheet/i.test(t));
    check(styles.length === 1 && /^<link rel="stylesheet" href="\/style\.css\?v=\d+" integrity="[^"]+">$/.test(styles[0])
          && styles[0].includes('integrity="' + sri('style.css') + '"'), path, 'Unexpected stylesheet or stale integrity hash');
    check(!/<(?:iframe|frame|object|embed|base|style|input|textarea)\b|\s(?:on\w+|style|formaction|ping)\s*=|javascript\s*:|http-equiv\s*=\s*["']?refresh/i.test(page),
          path, 'Review active content or inline code');
    const forms = page.match(/<form\b[^>]*>/gi) ?? [];
    check(forms.every(t => t === '<form method="dialog">'), path, 'Unexpected form');
    const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    check(new Set(ids).size === ids.length, path, 'Duplicate id');
    for (const [element] of page.matchAll(/<[a-zA-Z][^>]*>/g)) {
      for (const [,attr,addr] of element.matchAll(/\s(href|src|poster|action|srcset)\s*=\s*["']([^"']+)["']/gi)) {
        if (attr.toLowerCase() === 'srcset') {
          for (const part of addr.split(',')) link(path, part.trim().split(/\s+/)[0], true);
        } else link(path, addr, !(element.startsWith('<a ') && attr === 'href'));
      }
      if (/^<meta property="og:(image|url)"/.test(element)) link(path, element.match(/content="([^"]+)"/)[1], true);
    }
  }
  for (const [,addr] of content('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)) link('sitemap.xml', addr, true);
  const css = content('style.css');
  check(!/@import/i.test(css), 'style.css', 'Unexpected CSS import');
  for (const [,addr] of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) link('style.css', addr, true);
  check(!/https?:|\/\/[^ \n]*\.|innerHTML|outerHTML|document\.write|\b(?:fetch|eval|WebSocket|XMLHttpRequest|sendBeacon|import)\s*\(/.test(content('site.js')),
        'site.js', 'Review script sources, network requests or HTML injection');
  check(!/<(?:script|foreignObject)|\bon\w+\s*=|href\s*=/i.test(content('assets/ridges.svg')), 'assets/ridges.svg', 'Unexpected active SVG content');
  const bots = content('robots.txt').split(/\r?\n\r?\n/);
  for (const bot of ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'CCBot']) {
    check(bots.some(b => b.includes('User-agent: ' + bot + '\n') && b.endsWith('Disallow: /')), 'robots.txt', 'Check ' + bot);
  }
  check(bots.some(b => b.includes('User-agent: *\nAllow: /')), 'robots.txt', 'Search indexing changed');
}

// Only scheduled/manual checks contact the public destinations listed on the site.
// Do not send credentials or follow redirects to arbitrary hosts.
async function checkExternal() {
  for (const address of external) {
    const host = address.split('/')[2];
    try {
      const response = await fetch(address, { redirect: 'manual', signal: AbortSignal.timeout(9000) });
      await response.body?.cancel();
      if ([404, 410].includes(response.status)) check(false, host, 'Destination returned ' + response.status);
      else if (!response.ok && !(response.status >= 300 && response.status < 400))
        console.warn('Review ' + host + ' manually. HTTP ' + response.status);
    } catch {
      console.warn('Could not verify ' + host + ' from this network');
    }
  }
}

readIndex();
checkFiles();
checkPages();
if (process.argv.includes('--links') && !problems.length) await checkExternal();
if (problems.length) {
  for (const message of new Set(problems)) console.error(message);
  process.exitCode = 1;
} else {
  console.log('Portfolio checks passed for %d files, %d pages and %d distinct external destinations.',
              files.size, pages.length, external.size);
}
