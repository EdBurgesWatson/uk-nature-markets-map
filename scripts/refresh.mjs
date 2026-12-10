// Weekly refresh of biodiversity gain site data for naturemarketsmap.co.uk
// Reads Natural England's biodiversity gain site register (Open Government Licence v3.0)
// and the Forestry Commission's Woodland Carbon Code Projects service (OGL), then writes:
//   data/bng.json                 the data the site loads
//   data/history.json             one summary row per run
//   data/snapshots/YYYY-MM-DD.json a dated copy of data/bng.json
// It writes nothing if the register looks wrong, so the site keeps the last good data.
// Personal data is never copied: planning project names, land boundaries and planning
// references are dropped, and an unrecognised responsible body that doesn't look like an
// organisation is shown as "Responsible body named on the register".

import fs from 'node:fs';

const API = 'https://environment.data.gov.uk/bng/api/search';
const WCC = 'https://services9.arcgis.com/RCPJF8Z8BrfjscvL/arcgis/rest/services/Woodland_Carbon_Code_Projects_Read_Only_View/FeatureServer/0/query';
const UA = 'naturemarketsmap.co.uk weekly refresh (hello@naturemarketsmap.co.uk)';
const today = new Date().toISOString().slice(0, 10);
const GENERIC = 'Responsible body named on the register';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const r1 = x => x < 0.1 ? Math.round(x * 100) / 100 : Math.round(x * 10) / 10;
const r2 = x => Math.round((+x || 0) * 100) / 100;

const prev = JSON.parse(fs.readFileSync('data/bng.json', 'utf8'));
const names = JSON.parse(fs.readFileSync('scripts/body-names.json', 'utf8'));
const prevSites = new Map(prev.bngdata.sites.map(s => [s.ref, s]));

// Polite by design: one request at a time, a pause between requests, and when the register
// says "too many requests" (HTTP 429) we wait as long as it asks and slow down for the rest of the run.
let gap = 2000;
async function getJson(url, opts = {}, tries = 5) {
  for (let t = 1; t <= tries; t++) {
    let wait = 5000 * t;
    try {
      const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, ...(opts.headers || {}) } });
      if (r.ok) return await r.json();
      if (r.status === 429) {
        const ra = +r.headers.get('retry-after');
        wait = Math.max(ra > 0 ? ra * 1000 : 0, 30000 * t);
        gap = Math.min(gap + 1000, 6000);
      }
      console.log(`HTTP ${r.status} for ${url} (try ${t}); waiting ${Math.round(wait / 1000)}s`);
    } catch (e) { console.log(`${e.message} for ${url} (try ${t})`); }
    await sleep(wait);
  }
  throw new Error('Failed: ' + url);
}

// ---------- British National Grid reference to WGS84 (Helmert; accurate to a few metres) ----------
function gridToEN(g) {
  g = g.replace(/\s/g, '').toUpperCase();
  const m = g.match(/^([A-HJ-Z])([A-HJ-Z])(\d*)$/);
  if (!m || m[3].length % 2) return null;
  let l1 = m[1].charCodeAt(0) - 65, l2 = m[2].charCodeAt(0) - 65;
  if (l1 > 7) l1--; if (l2 > 7) l2--;

  const E0 = (((l1 - 2) % 5 + 5) % 5) * 5 + (l2 % 5), N0 = (19 - Math.floor(l1 / 5) * 5) - Math.floor(l2 / 5);
  const d = m[3].length / 2, f = 10 ** (5 - d);
  const e = +(m[3].slice(0, d) || 0) * f, n = +(m[3].slice(d) || 0) * f;
  return { E: E0 * 100000 + e + f / 2 * (d < 5 ? 1 : 0), N: N0 * 100000 + n + f / 2 * (d < 5 ? 1 : 0), prec: f };
}
function enToWgs84(E, N) {
  const a = 6377563.396, b = 6356256.909, F0 = 0.9996012717, lat0 = 49 * Math.PI / 180, lon0 = -2 * Math.PI / 180, N0 = -100000, E0 = 400000;
  const e2 = 1 - b * b / (a * a), n = (a - b) / (a + b);
  let lat = lat0, M = 0;
  do {
    lat = (N - N0 - M) / (a * F0) + lat;
    const dl = lat - lat0, sl = lat + lat0;
    M = b * F0 * ((1 + n + 5 / 4 * n * n + 5 / 4 * n ** 3) * dl - (3 * n + 3 * n * n + 21 / 8 * n ** 3) * Math.sin(dl) * Math.cos(sl)
      + (15 / 8 * n * n + 15 / 8 * n ** 3) * Math.sin(2 * dl) * Math.cos(2 * sl) - 35 / 24 * n ** 3 * Math.sin(3 * dl) * Math.cos(3 * sl));
  } while (Math.abs(N - N0 - M) >= 0.00001);
  const s = Math.sin(lat), c = Math.cos(lat), t = Math.tan(lat);
  const nu = a * F0 / Math.sqrt(1 - e2 * s * s), rho = a * F0 * (1 - e2) / (1 - e2 * s * s) ** 1.5, eta2 = nu / rho - 1;
  const VII = t / (2 * rho * nu), VIII = t / (24 * rho * nu ** 3) * (5 + 3 * t * t + eta2 - 9 * t * t * eta2), IX = t / (720 * rho * nu ** 5) * (61 + 90 * t * t + 45 * t ** 4);
  const X = 1 / (c * nu), XI = 1 / (c * 6 * nu ** 3) * (nu / rho + 2 * t * t), XII = 1 / (c * 120 * nu ** 5) * (5 + 28 * t * t + 24 * t ** 4), XIIA = 1 / (c * 5040 * nu ** 7) * (61 + 662 * t * t + 1320 * t ** 4 + 720 * t ** 6);
  const dE = E - E0;
  const phi = lat - VII * dE ** 2 + VIII * dE ** 4 - IX * dE ** 6, lam = lon0 + X * dE - XI * dE ** 3 + XII * dE ** 5 - XIIA * dE ** 7;
  // OSGB36 -> WGS84 via Helmert
  const toXYZ = (p, l, A, B) => { const e = 1 - B * B / (A * A), v = A / Math.sqrt(1 - e * Math.sin(p) ** 2); return [v * Math.cos(p) * Math.cos(l), v * Math.cos(p) * Math.sin(l), (1 - e) * v * Math.sin(p)]; };
  const [x1, y1, z1] = toXYZ(phi, lam, a, b);
  const tx = 446.448, ty = -125.157, tz = 542.06, sc = -20.4894e-6, rx = 0.1502 / 3600 * Math.PI / 180, ry = 0.247 / 3600 * Math.PI / 180, rz = 0.8421 / 3600 * Math.PI / 180;
  const x2 = tx + (1 + sc) * x1 - rz * y1 + ry * z1, y2 = ty + rz * x1 + (1 + sc) * y1 - rx * z1, z2 = tz - ry * x1 + rx * y1 + (1 + sc) * z1;
  const A2 = 6378137, B2 = 6356752.3142, e22 = 1 - B2 * B2 / (A2 * A2), p = Math.sqrt(x2 * x2 + y2 * y2);
  let la = Math.atan2(z2, p * (1 - e22)), la0;
  do { la0 = la; const v = A2 / Math.sqrt(1 - e22 * Math.sin(la) ** 2); la = Math.atan2(z2 + e22 * v * Math.sin(la), p); } while (Math.abs(la - la0) > 1e-12);
  return [Math.round(la * 180 / Math.PI * 1e5) / 1e5, Math.round(Math.atan2(y2, x2) * 180 / Math.PI * 1e5) / 1e5];
}

// ---------- responsible body names ----------
const ORG = /\b(LPA|Ltd|Limited|LLP|plc|CIC|Trust|Council|Authority|Holdings|Project|Society|Foundation|Partnership|Group|Science|International|Nature|Wildlife|Estates?|Farms?|Land|Environment(al)?|Ecology|Consult(ing|ancy|ants)|Biocensus|Company|Park|Bank|Restoration|Conservation|Agency|University|College|Diocese|Network|Services|Solutions|Associates|Capital|Habitat|Rewilding|Wilding|Covenant)\b/i;
function bodyName(list) {
  const raw = (list || []).filter(Boolean).join(', ');
  if (!raw) return { body: GENERIC, lpa: false };
  if (names[raw]) return { body: names[raw], lpa: /LPA$/.test(names[raw]) };
  const parts = list.map(p => {
    if (names[p]) return names[p];
    if (!ORG.test(p)) return GENERIC;
    let x = p.replace(/,?\s+(Limited|Ltd\.?|LTD|plc|PLC)$/i, '').trim();
    if (x === x.toUpperCase()) x = x.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
    return x;
  });
  const body = [...new Set(parts)].join(', ');
  return { body: parts.includes(GENERIC) ? GENERIC : body, lpa: list.every(p => /LPA$/.test(p)) };
}

// ---------- 1. the list of sites ----------
const list = await getJson(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ term: 'BGS', page: '1', resultsPerPage: '5000' }) });
const active = list.filter(x => !x.removalDate && /^BGS-\d{9}$/.test(x.referenceNumber));
console.log(`Register list: ${list.length} rows, ${active.length} active`);
if (active.length < prevSites.size * 0.9) throw new Error(`Only ${active.length} active sites, against ${prevSites.size} last time. Not saving.`);

// ---------- 2. each site's record ----------
const T = [...prev.bnghab.T], Ti = Object.fromEntries(T.map((t, i) => [t, i]));
const ix = v => { v = v ?? ''; if (!(v in Ti)) { Ti[v] = T.length; T.push(v); } return Ti[v]; };
const iv = x => /^creat/i.test(x || '') ? 'C' : /^enhanc/i.test(x || '') ? 'E' : 'O';
const grp = l => { const m = {}; for (const h of l || []) { const k = ix(h.type) + '|' + iv(h.interventionType); m[k] = (m[k] || 0) + (+h.size || 0); }
  return Object.entries(m).map(([k, v]) => { const [t, i] = k.split('|'); return [+t, i, r1(v)]; }).sort((a, b) => b[2] - a[2]); };

const habs = {}; let failed = 0, extract = '';
const queue = [...active];
async function worker() {
  while (queue.length) {
    const x = queue.shift(), ref = x.referenceNumber;
    try {
      const j = await getJson(`${API}/${ref}`, {}, 3);
      const im = j.improvements || {}, al = j.allocations || [], u = [0, 0, 0], ls = new Set();
      for (const a of al) { u[0] += +a.areaUnits || 0; u[1] += +a.hedgerowUnits || 0; u[2] += +a.watercoursesUnits || 0; ls.add(a.localPlanningAuthority); }
      habs[ref] = [r2(j.siteSize), (j.startDate || '').slice(0, 10), (j.removalDate || '').slice(0, 10), grp(im.areas), grp(im.hedgerows), grp(im.watercourses), al.length, u.map(r2), ls.size];
      if (j.extractDate > extract) extract = j.extractDate;
    } catch (e) {
      failed++;
      if (prev.bnghab.sites[ref]) habs[ref] = prev.bnghab.sites[ref];
    }
    await sleep(gap);
  }
}
await worker();
console.log(`Records: ${active.length - failed} read, ${failed} failed (kept last week's where available)`);
if (failed > active.length * 0.1) throw new Error(`${failed} records failed. Not saving.`);

// One-off corrections: on 10 Dec 2026 two existing sites were wrongly recorded as new.
const FIRST_FIX = { 'BGS-250226001': '2026-12-09', 'BGS-120625003': '2026-12-09' };
const sites = [];
for (const x of active) {
  const ref = x.referenceNumber, old = prevSites.get(ref);
  if (habs[ref] && habs[ref][2]) continue; // removed on its record
  let s;
  const norm = g => (g || '').replace(/\s/g, '').toUpperCase();
  if (old && norm(old.grid) === norm(x.gridReference)) s = { ...old };
  else {
    const en = gridToEN(x.gridReference || '');
    if (!en) { console.log(`Skipping ${ref}: grid reference ${x.gridReference} not recognised`); continue; }
    const [lat, lon] = enToWgs84(en.E, en.N);
    s = { ref, grid: x.gridReference, lat, lon, ...(old ? { body: old.body, lpa: old.lpa } : bodyName(x.responsibleBodies)), first: old ? (old.first || prev.bngdata.retrieved) : today };
  }
  if (!s.first) s.first = prev.bngdata.retrieved;
  if (FIRST_FIX[ref]) s.first = FIRST_FIX[ref];
  sites.push(s);
}

// ---------- 3. woodland carbon counts (distinct projects by status) ----------
let wood = null;
try {
  const seen = new Map(); let off = 0;
  for (;;) {
    const p = new URLSearchParams({ where: '1=1', outFields: 'Project_ID,Project_status', returnDistinctValues: 'true', returnGeometry: 'false', resultOffset: off, resultRecordCount: 2000, f: 'json' });
    const j = await getJson(`${WCC}?${p}`);
    for (const f of j.features || []) seen.set(f.attributes.Project_ID, f.attributes.Project_status);
    if (!j.exceededTransferLimit) break; off += 2000;
  }
  wood = {}; for (const st of seen.values()) wood[st] = (wood[st] || 0) + 1;
} catch (e) { console.log('Woodland counts unavailable: ' + e.message); }

// ---------- 4. write ----------
const hs = sites.map(s => habs[s.ref]).filter(Boolean);
const sum = f => hs.reduce((a, h) => a + f(h), 0);
const areaBy = k => sum(h => h[3].filter(x => x[1] === k).reduce((a, x) => a + x[2], 0));
const row = {
  date: today, gain_sites: sites.length, new_sites: sites.filter(s => s.first === today).length,
  gain_ha: Math.round(sum(h => h[0])), created_ha: Math.round(areaBy('C')), enhanced_ha: Math.round(areaBy('E')),
  allocations: sum(h => h[6]), sites_with_allocations: hs.filter(h => h[6]).length,
  area_units_allocated: r2(sum(h => h[7][0])), hedgerow_units_allocated: r2(sum(h => h[7][1])), watercourse_units_allocated: r2(sum(h => h[7][2])),
  woodland_projects: wood
};
const out = {
  bngdata: { source: 'Natural England Biodiversity Gain Site Register', retrieved: today, count: sites.length, sites },
  bnghab: { T, sites: Object.fromEntries(sites.filter(s => habs[s.ref]).map(s => [s.ref, habs[s.ref]])), extract, retrieved: today,
    source: 'Natural England Biodiversity Gain Site Register, individual site records', format: prev.bnghab.format }
};
const json = JSON.stringify(out);
fs.writeFileSync('data/bng.json', json);
fs.mkdirSync('data/snapshots', { recursive: true });
fs.writeFileSync(`data/snapshots/${today}.json`, json);
const hist = fs.existsSync('data/history.json') ? JSON.parse(fs.readFileSync('data/history.json', 'utf8')) : [];
const keep = hist.filter(h => h.date !== today).map(h => h.date === '2026-12-10' && h.new_sites === 7 ? { ...h, new_sites: 5 } : h); keep.push(row);
fs.writeFileSync('data/history.json', JSON.stringify(keep, null, 1));
console.log('Saved', JSON.stringify(row));
