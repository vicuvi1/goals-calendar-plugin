// Automated Code Health & Static Guardrail Check (zero dependencies)
// Catches dead buttons, missing SVG icons, duplicate functions, undefined CSS vars, and version drift.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const jsDir = path.join(root, 'src', 'js');
const files = fs.readdirSync(jsDir).filter(f => f.endsWith('.js')).sort();
const allJs = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
const css = fs.readFileSync(path.join(root, 'src', 'styles.css'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'shell.html'), 'utf8');
const stateJs = fs.readFileSync(path.join(jsDir, '01-state.js'), 'utf8');
const eventsJs = fs.readFileSync(path.join(jsDir, '09-events.js'), 'utf8');

let fail = 0;
const ok = (name, cond, extra) => {
  if (!cond) fail++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
};

// 1. Every ic('...') call maps to an existing SVG path in ICONS
const iconsObj = JSON.parse(stateJs.match(/const ICONS = (\{[^\n]+\});/)[1]);
const missingIcons = [];
for (const m of allJs.matchAll(/\bic\('([a-z0-9_-]+)'\)/g)) {
  if (!iconsObj[m[1]] && missingIcons.indexOf(m[1]) < 0) missingIcons.push(m[1]);
}
ok('All ic() calls reference valid SVG icons', missingIcons.length === 0, missingIcons.join(', '));

// 2. Every data-act="..." in JS and shell.html maps to a handler in acts
const actsBlock = eventsJs.match(/const acts = \{([\s\S]*?)\n  \};/)[1];
const actKeys = new Set();
for (const m of actsBlock.matchAll(/^\s+(?:'([a-z0-9-]+)'|([a-zA-Z0-9_]+))\s*:/gm)) {
  actKeys.add(m[1] || m[2]);
}
const missingActs = [];
for (const m of (allJs + '\n' + shell).matchAll(/data-act="([a-z0-9-]+)"/g)) {
  if (!actKeys.has(m[1]) && missingActs.indexOf(m[1]) < 0) missingActs.push(m[1]);
}
ok('All data-act attributes map to registered action handlers', missingActs.length === 0, missingActs.join(', '));

// 3. No duplicate top-level function declarations across src/js/*.js
const fnOwners = {};
for (const f of files) {
  const src = fs.readFileSync(path.join(jsDir, f), 'utf8');
  for (const m of src.matchAll(/^  (?:async )?function ([a-zA-Z0-9_]+)\(/gm)) {
    (fnOwners[m[1]] = fnOwners[m[1]] || []).push(f);
  }
}
const dups = Object.entries(fnOwners).filter(([, arr]) => arr.length > 1).map(([k, arr]) => k + '(' + arr.join(',') + ')');
ok('No duplicate top-level function declarations across modules', dups.length === 0, dups.join('; '));

// 4. All CSS var(--...) tokens are either defined in styles.css or allowed host/inline tokens
const HOST_AND_INLINE_VARS = new Set([
  '--c-primary', '--c-contrast', '--card-bg', '--divider-color', '--color-danger',
  '--color-success', '--color-warning', '--font-primary-stack', '--text-color', '--text-color-muted',
  '--gc', '--hc', '--ct',
]);
const defVars = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m => m[1]));
const undefVars = [];
for (const m of (css + '\n' + allJs).matchAll(/var\((--[a-z0-9-]+)/g)) {
  if (!defVars.has(m[1]) && !HOST_AND_INLINE_VARS.has(m[1]) && undefVars.indexOf(m[1]) < 0) undefVars.push(m[1]);
}
ok('All CSS custom properties are defined (zero dangling vars)', undefVars.length === 0, undefVars.join(', '));

// 5. Version & PWA consistency across manifest.json, index.html, sw.js, and app.webmanifest
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const builtHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const webManifest = JSON.parse(fs.readFileSync(path.join(root, 'app.webmanifest'), 'utf8'));
ok('manifest.json, index.html, and sw.js share exact version v' + manifest.version,
  builtHtml.includes('const VERSION = "' + manifest.version + '";') &&
  swSrc.includes("const CACHE = 'gc-pwa-v" + manifest.version + "';"));
ok('app.webmanifest is valid standalone PWA manifest',
  webManifest.display === 'standalone' && Array.isArray(webManifest.icons) && webManifest.icons.length > 0);

// 6. Single-source normalizeSettings() used in storage, backup restore, and cloud sync
const storageJs = fs.readFileSync(path.join(jsDir, '03-storage.js'), 'utf8');
const modalsJs = fs.readFileSync(path.join(jsDir, '08-modals.js'), 'utf8');
const phase9Js = fs.readFileSync(path.join(jsDir, '08g-phase9.js'), 'utf8');
ok('normalizeSettings() is centralized and reused across load, restore, and cloud sync',
  storageJs.includes('function normalizeSettings(') &&
  modalsJs.includes('normalizeSettings(parsed.settings)') &&
  phase9Js.includes('normalizeSettings(parsed.settings)'));

console.log('\n' + (fail ? fail + ' HEALTH CHECK(S) FAILED' : 'ALL CODE HEALTH CHECKS PASSED'));
process.exit(fail ? 1 : 0);
