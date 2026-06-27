import { mkdir, writeFile, readFile } from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

const origin = 'https://idamajlund.dk';
const outDir = path.resolve('site');
const seenPages = new Set();
const seenAssets = new Map();
const pageQueue = [new URL('/', origin)];

function noHash(u){ const x=new URL(u.href); x.hash=''; return x; }
function isSameHost(u){ return u.hostname === 'idamajlund.dk' || u.hostname === 'www.idamajlund.dk'; }
function safeExternalPath(u){
  const ext = path.extname(u.pathname) || guessExt(u) || '.bin';
  const base = path.basename(u.pathname) || 'index'+ext;
  const dir = path.dirname(u.pathname).replace(/^\/+/, '');
  const q = u.search ? '-' + crypto.createHash('sha1').update(u.search).digest('hex').slice(0,8) : '';
  return path.join('assets_external', u.hostname, dir, base.replace(ext,'') + q + ext);
}
function localPathFor(u, type='asset'){
  if (!isSameHost(u)) return safeExternalPath(u);
  let p = decodeURIComponent(u.pathname);
  if (p.endsWith('/')) return path.join(p.slice(1), 'index.html') || 'index.html';
  let ext = path.extname(p);
  if (!ext && type==='page') return path.join(p.slice(1), 'index.html');
  let local = p.replace(/^\/+/, '');
  // Preserve distinct image renditions that differ only by query string.
  if (type !== 'page' && u.search && !/^\?cdv=/.test(u.search)) {
    const hash = crypto.createHash('sha1').update(u.search).digest('hex').slice(0,8);
    local = local.replace(new RegExp(`${ext.replace('.', '\\.')}$`), `-${hash}${ext}`);
  }
  return local;
}
function guessExt(u){
  const s = u.pathname.toLowerCase();
  if (s.includes('css2') || s.includes('css')) return '.css';
  if (s.includes('script')) return '.js';
  return '';
}
function rel(fromFile, toFile){
  let r = path.relative(path.dirname(fromFile), toFile).replaceAll(path.sep,'/');
  if (!r.startsWith('.')) r = './' + r;
  return r;
}
function absolutize(ref, base){
  if (!ref) return null;
  ref = ref.trim();
  if (ref.startsWith('data:') || ref.startsWith('mailto:') || ref.startsWith('tel:') || ref.startsWith('#')) return null;
  // Ignore ordinary text captured from meta content attributes.
  if (!/^(https?:)?\/\//i.test(ref) && !ref.startsWith('/')) return null;
  try { return noHash(new URL(ref.replace(/&amp;/g,'&'), base)); } catch { return null; }
}
function collectRefs(html, base){
  html = html.replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  const refs=[];
  const re = /(?:src|href|data-dark-logo|content)\s*=\s*["']([^"']+)["']/gi;
  for (const m of html.matchAll(re)) refs.push(m[1]);
  const styleUrl = /url\((['"]?)([^)'" ]+)\1\)/gi;
  for (const m of html.matchAll(styleUrl)) refs.push(m[2]);
  const srcset = /srcset\s*=\s*["']([^"']+)["']/gi;
  for (const m of html.matchAll(srcset)) for (const part of m[1].split(/,\s+(?=(?:https?:)?\/\/|\/)/)) refs.push(part.trim().split(/\s+/)[0]);
  return refs.map(r=>absolutize(r, base)).filter(Boolean);
}
function rewriteRefs(text, base, currentLocal){
  text = text.replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  const replaceOne = (raw, attr='') => {
    const u = absolutize(raw, base);
    if (!u) return raw;
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return raw;
    const externalAssetHost = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|stackpath\.bootstrapcdn\.com|plausible\.umakers\.dk)$/.test(u.hostname);
    if (attr.toLowerCase() === 'href' && !isSameHost(u) && !externalAssetHost && !path.extname(u.pathname)) return raw;
    const isPage = isSameHost(u) && (!path.extname(u.pathname) || u.pathname.endsWith('/'));
    const lp = localPathFor(u, isPage?'page':'asset');
    return rel(currentLocal, lp);
  };
  text = text.replace(/((src|href|data-dark-logo|content)\s*=\s*["'])([^"']+)(["'])/gi, (m,a,attr,b,c)=> a + replaceOne(b, attr) + c);
  text = text.replace(/url\((['"]?)([^)'" ]+)\1\)/gi, (m,q,b)=> `url(${q}${replaceOne(b)}${q})`);
  text = text.replace(/(srcset\s*=\s*["'])([^"']+)(["'])/gi, (m,a,b,c)=> a + b.split(/,\s+(?=(?:https?:)?\/\/|\/)/).map(part=>{ const bits=part.trim().split(/\s+/); bits[0]=replaceOne(bits[0]); return bits.join(' '); }).join(', ') + c);
  return text;
}
async function fetchText(u){
  const res = await fetch(u, {headers:{'user-agent':'Mozilla/5.0 local archival clone'}});
  if (!res.ok) throw new Error(`${res.status} ${u}`);
  return {text: await res.text(), type: res.headers.get('content-type')||''};
}
async function fetchBuffer(u){
  const res = await fetch(u, {headers:{'user-agent':'Mozilla/5.0 local archival clone'}});
  if (!res.ok) throw new Error(`${res.status} ${u}`);
  return {buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type')||''};
}
async function save(file, data){ await mkdir(path.dirname(path.join(outDir,file)), {recursive:true}); await writeFile(path.join(outDir,file), data); }

while (pageQueue.length) {
  const u = pageQueue.shift();
  const key = u.href;
  if (seenPages.has(key) || !isSameHost(u)) continue;
  seenPages.add(key);
  console.log('page', u.href);
  const {text: html} = await fetchText(u);
  const pageLocal = localPathFor(u, 'page');
  for (const ref of collectRefs(html, u)) {
    if (isSameHost(ref) && (!path.extname(ref.pathname) || ref.pathname.endsWith('/'))) {
      if (!seenPages.has(ref.href) && seenPages.size + pageQueue.length < 20) pageQueue.push(ref);
    } else if (ref.protocol === 'http:' || ref.protocol === 'https:') {
      seenAssets.set(ref.href, ref);
    }
  }
  await save(pageLocal, rewriteRefs(html, u, pageLocal));
}

// Download assets, parsing CSS recursively.
for (let i=0; i<[...seenAssets].length; i++) {
  const entries = [...seenAssets.values()];
  const u = entries[i];
  const lp = localPathFor(u, 'asset');
  if (seenAssets.get(u.href) === 'done') continue;
  try {
    const externalAssetHost = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|stackpath\.bootstrapcdn\.com|plausible\.umakers\.dk)$/.test(u.hostname);
    if (!isSameHost(u) && !externalAssetHost && !path.extname(u.pathname)) { seenAssets.set(u.href, 'skipped'); continue; }
    console.log('asset', u.href);
    const {buf,type} = await fetchBuffer(u);
    let data = buf;
    if (type.includes('text/css') || lp.endsWith('.css')) {
      const css = buf.toString('utf8');
      for (const ref of collectRefs(css, u)) if (ref.protocol==='http:' || ref.protocol==='https:') seenAssets.set(ref.href, ref);
      data = Buffer.from(rewriteRefs(css, u, lp));
    }
    await save(lp, data);
    seenAssets.set(u.href, 'done');
  } catch (e) { console.error('failed', u.href, e.message); }
}
console.log(`Done. Pages: ${seenPages.size}. Assets: ${[...seenAssets.values()].filter(v=>v==='done').length}. Output: ${outDir}`);
