// Builds the web app into ./dist from the plugin view (../index.html) and the web shell (./src).
// usage: node build.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const root = __dirname, src = path.join(root, 'src'), out = path.join(root, 'dist');
const read = f => fs.readFileSync(f, 'utf8');

const plugin = read(path.join(root, '..', 'index.html'));
const style = plugin.match(/<style>([\s\S]*?)<\/style>/)[1];
const body = plugin.match(/<body>([\s\S]*?)<script>/)[1];
const script = plugin.match(/<script>([\s\S]*)<\/script>/)[1];
const reminders = read(path.join(root, '..', 'plugin.js'));
const logo = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.4 6 14 4H5v17h2v-7h5.6l.4 2h7V6z"/></svg>';

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'icons'), { recursive: true });
const parts = [style, body, script, reminders].concat(['shell.html', 'shell.css', 'app.js', 'sw.js', 'config.js'].map(f => read(path.join(src, f))));
const version = crypto.createHash('sha1').update(parts.join('\n')).digest('hex').slice(0, 10);
const fill = s => s.replace(/\{\{VERSION\}\}/g, version);

fs.writeFileSync(path.join(out, 'index.html'), fill(read(path.join(src, 'shell.html')))
  .replace(/\{\{LOGO\}\}/g, () => logo).replace('{{PLUGIN_STYLE}}', () => style).replace('{{PLUGIN_BODY}}', () => body));
fs.writeFileSync(path.join(out, 'plugin-view.js'), script);
fs.writeFileSync(path.join(out, 'reminders.js'), reminders);
fs.writeFileSync(path.join(out, 'sw.js'), fill(read(path.join(src, 'sw.js'))));
for (const f of ['shell.css', 'app.js', 'config.js', 'manifest.webmanifest']) fs.copyFileSync(path.join(src, f), path.join(out, f));
for (const f of fs.readdirSync(path.join(src, 'icons'))) fs.copyFileSync(path.join(src, 'icons', f), path.join(out, 'icons', f));
const umd = path.join(root, 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd');
for (const f of fs.readdirSync(umd)) if (f.endsWith('.js')) fs.copyFileSync(path.join(umd, f), path.join(out, f));
console.log('built web/dist, version ' + version);
