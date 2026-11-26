/* Builds the landing page from the design components in project/ into ../../site: index.html, landing.js, landing.css and the images and fonts under a/ */
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '../../site');
const blobs = process.argv[2];
const ROOT = 'Paper';

const ext = (buf) => {
  const head = buf.subarray(0, 12).toString('latin1');
  if (head.startsWith('\x89PNG')) return 'png';
  if (head.startsWith('\xff\xd8')) return 'jpg';
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') return 'webp';
  if (head.startsWith('wOF2')) return 'woff2';
  if (buf.subarray(0, 400).toString('utf8').includes('<svg')) return 'svg';
  throw new Error('unknown asset type');
};
const used = new Map();
const assets = (text) => text.replace(/\/_blob\/([0-9a-f]{32})/g, (_, id) => {
  if (!used.has(id)) used.set(id, ext(readFileSync(join(blobs, id))));
  return `a/${id}.${used.get(id)}`;
});

const parts = {}, css = [], links = new Set();
const load = (name) => {
  if (parts[name]) return;
  const src = readFileSync(join(here, 'project', `${name}.dc.html`), 'utf8');
  let body = src.match(/<x-dc>([\s\S]*)<\/x-dc>/)[1];
  const helmet = body.match(/<helmet>([\s\S]*?)<\/helmet>/);
  if (helmet) {
    for (const m of helmet[1].matchAll(/<style>([\s\S]*?)<\/style>/g)) css.push(`/* ${name} */\n${assets(m[1].trim())}`);
    for (const m of helmet[1].matchAll(/<link[^>]+>/g)) links.add(m[0]);
    body = body.replace(helmet[0], '');
  }
  const script = src.match(/<script type="text\/x-dc"[^>]*data-props='([^']*)'[^>]*>([\s\S]*?)<\/script>/);
  const props = JSON.parse(script[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'"));
  const defs = {};
  for (const k in props) if (k[0] !== '$' && 'default' in props[k]) defs[k] = props[k].default;
  parts[name] = { tpl: assets(body.trim()), defs, js: assets(script[2].trim()) };
  for (const m of body.matchAll(/<dc-import name="(\w+)"/g)) load(m[1]);
};
load(ROOT);

const order = Object.keys(parts).reverse();
const bundle = [readFileSync(join(here, 'runtime.js'), 'utf8')];
for (const name of order) {
  const p = parts[name];
  bundle.push(`DC.define(${JSON.stringify(name)}, ${JSON.stringify(p.tpl)}, ${JSON.stringify(p.defs)}, (DCLogic) => {\n${p.js}\nreturn Component;\n});`);
}
bundle.push(`DC.mount(${JSON.stringify(ROOT)}, document.getElementById('root'), {});`);
writeFileSync(join(site, 'landing.js'), bundle.join('\n\n') + '\n');
writeFileSync(join(site, 'landing.css'), css.join('\n\n') + '\n');

mkdirSync(join(site, 'a'), { recursive: true });
for (const [id, e] of used) copyFileSync(join(blobs, id), join(site, 'a', `${id}.${e}`));

const fonts = [...links].filter((l) => /fonts\.googleapis\.com\/css2/.test(l) && /Geist\+Mono/.test(l));
const page = readFileSync(join(here, 'page.html'), 'utf8')
  .replace('<!-- fonts -->', fonts.join('\n'))
  .replace('<!-- prerender -->', existsSync(join(here, 'prerender.html')) ? readFileSync(join(here, 'prerender.html'), 'utf8').trim() : '');
writeFileSync(join(site, 'index.html'), page);
console.log(`built ${order.join(', ')}: ${used.size} assets, ${(bundle.join('').length / 1024).toFixed(0)} KB script, ${(css.join('').length / 1024).toFixed(0)} KB css`);
