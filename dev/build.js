// Builds index.html from src/ and packs the 4-file plugin ZIP (no external packages needed).
// Usage: node dev/build.js [--no-zip] [--out path/to/goals-calendar-plugin.zip]
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src');
const jsDir = path.join(srcDir, 'js');
const args = process.argv.slice(2);
const noZip = args.includes('--no-zip');
const outIdx = args.indexOf('--out');
const zipOut = outIdx >= 0 && args[outIdx + 1]
  ? path.resolve(root, args[outIdx + 1])
  : path.join(root, 'goals-calendar-plugin.zip');

// Pure-Node CRC32 + flat ZIP writer (works on Windows 11, macOS and Linux with zero dependencies)
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const raw = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data, 'utf8');
    const comp = zlib.deflateRawSync(raw, { level: 9 });
    const crc = crc32(raw);

    const lh = Buffer.alloc(30 + nameBuf.length);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(8, 8); // deflate
    lh.writeUInt16LE(dosTime, 10);
    lh.writeUInt16LE(dosDate, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    nameBuf.copy(lh, 30);

    const ch = Buffer.alloc(46 + nameBuf.length);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(dosTime, 12);
    ch.writeUInt16LE(dosDate, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    nameBuf.copy(ch, 46);

    locals.push(lh, comp);
    centrals.push(ch);
    offset += lh.length + comp.length;
  }

  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, centralBuf, eocd]);
}

function build() {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  if (fs.existsSync(srcDir)) {
    const shell = fs.readFileSync(path.join(srcDir, 'shell.html'), 'utf8');
    const css = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');
    const jsFiles = fs.readdirSync(jsDir).filter(f => f.endsWith('.js')).sort();
    const parts = jsFiles.map(f => '// === ' + f + ' ===\n' + fs.readFileSync(path.join(jsDir, f), 'utf8'));
    const scriptBody = "(function () {\n  'use strict';\n  const VERSION = " + JSON.stringify(manifest.version) + ";\n\n" + parts.join('\n\n') + "\n})();\n";
    // Syntax check before writing index.html
    new Function(scriptBody);
    const outHtml = shell
      .replace('/*{{STYLES}}*/', () => css)
      .replace('/*{{SCRIPT}}*/', () => scriptBody);
    fs.writeFileSync(path.join(root, 'index.html'), outHtml, 'utf8');
    console.log('Built index.html (' + outHtml.split('\n').length + ' lines, ' + jsFiles.length + ' JS modules, v' + manifest.version + ')');
  } else {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);
    console.log('Verified single-file index.html (v' + manifest.version + ')');
  }

  // Also syntax-check plugin.js and keep sw.js cache version in sync
  const pluginSrc = fs.readFileSync(path.join(root, 'plugin.js'), 'utf8');
  new Function('PluginAPI', 'module', 'localStorage', pluginSrc);
  const swPath = path.join(root, 'sw.js');
  if (fs.existsSync(swPath)) {
    let swSrc = fs.readFileSync(swPath, 'utf8');
    const nextSw = swSrc.replace(/const CACHE = 'gc-pwa-v[^']*';/, "const CACHE = 'gc-pwa-v" + manifest.version + "';");
    if (nextSw !== swSrc) fs.writeFileSync(swPath, nextSw, 'utf8');
    new Function('self', 'caches', 'fetch', 'URL', nextSw);
  }

  if (!noZip) {
    const zipFiles = ['manifest.json', 'plugin.js', 'index.html', 'icon.svg'];
    const entries = zipFiles.map(name => ({ name, data: fs.readFileSync(path.join(root, name)) }));
    const zipBuf = makeZip(entries);
    fs.writeFileSync(zipOut, zipBuf);
    console.log('Packed ' + path.basename(zipOut) + ' (' + zipBuf.length + ' bytes: ' + zipFiles.join(', ') + ')');
  }
}

build();
