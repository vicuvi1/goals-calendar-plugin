// Builds a standalone preview of the plugin that mimics the host: theme variables + UI kit + mock data.
// usage: node harness.js <plugin index.html> <sp src dir> <out dir>
const fs = require('fs'); const path = require('path');
const [pluginPath, spSrc, outDir] = process.argv.slice(2);
const tpl = f => { const s = fs.readFileSync(path.join(spSrc, 'app/plugins/util', f), 'utf8'); return s.slice(s.indexOf('`') + 1, s.lastIndexOf('`')); };
const kit = tpl('plugin-ui-kit-elements.css.ts') + '\n' + tpl('plugin-ui-kit-components.css.ts');
let vars = fs.readFileSync(path.join(spSrc, 'styles/_css-variables.scss'), 'utf8')
  .split('\n').filter(l => !/^\s*\/\//.test(l) && !/^\s*@use/.test(l)).map(l => l.replace(/\s\/\/ .*$/, '')).join('\n')
  .replace(/#\{fonts\.\$primary-stack\}/g, "'Open Sans', 'Segoe UI', system-ui, sans-serif")
  .replace(/#\{fonts\.\$[a-z-]+\}/g, 'monospace').replace(/#\{[^}]*\}/g, 'initial')
  .replace(/body\.isDarkTheme/g, ':root.isDarkTheme').replace(/(^|[\s,(])body(?=[\s,{)])/gm, '$1:root');
const plugin = fs.readFileSync(pluginPath, 'utf8');
const style = plugin.match(/<style>([\s\S]*?)<\/style>/)[1];
const body = plugin.match(/<body>([\s\S]*?)<script>/)[1];
const script = plugin.match(/<script>([\s\S]*)<\/script>/)[1];
const mock = fs.readFileSync(path.join(__dirname, 'mock-api.js'), 'utf8');
for (const dark of [false, true]) {
  const html = `<!doctype html><html class="${dark ? 'isDarkTheme' : ''}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${vars}
:root{--palette-primary-500:#6495ed;--palette-primary-contrast-500:#000;--palette-accent-500:#ff4081;--palette-warn-500:#e11826;--palette-warn-contrast-500:#fff;--c-warn-contrast:#fff;--is-dark-theme:${dark ? 1 : 0};
 background:var(--bg);color:var(--text-color);font-family:var(--font-primary-stack);}
body{margin:0;background:var(--bg)}
</style>

<style>${style}</style></head><body class="${dark ? 'isDarkTheme' : ''}">${body}
<script>${mock}</script><script>${script}</script>
<script>
 const q=new URLSearchParams(location.search);
 setTimeout(()=>{ const t=q.get('tab'); if(t) document.querySelector('[data-tab='+t+']').click();
  const g=q.get('goal'); if(g) setTimeout(()=>{const c=document.querySelector('.goal-card[data-id='+g+']'); if(c) c.click();},50);
  const a=q.get('act'); if(a) setTimeout(()=>{const c=document.querySelector('[data-act='+a+']'); if(c) c.click();},150);
 },400);
</script></body></html>`;
  fs.writeFileSync(path.join(outDir, dark ? 'preview-dark.html' : 'preview-light.html'), html);
}
console.log('built');

