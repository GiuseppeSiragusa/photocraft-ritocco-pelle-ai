// Installa il plug-in, l'assistente e l'icona "PhotoCraft Ritocco" su Windows, macOS e Linux.
// node plugin/installa.mjs [--disinstalla]     PHOTOCRAFT_BIN=/percorso indica un PhotoCraft non standard.
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, rmSync, readdirSync, chmodSync, constants } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import path from 'node:path';
import { trovaPhotoCraft, cartellaPreferenze, cartellaNostra, inEsecuzione, SO, NOME } from '../integrazione/sistema.mjs'; import { installaComponenti, disponibile } from './componenti.mjs';
const esci = t => { console.error('ERRORE: ' + t); process.exit(1); }, base = path.dirname(import.meta.dirname), casa = homedir();
const WASM = 'ritocco-pelle-ai.wasm', via = process.argv.includes('--disinstalla');
const pc = trovaPhotoCraft(); if (!pc && !via) esci('non trovo PhotoCraft. Installalo da https://getartcraft.com/apps/photocraft e riprova; se è in una cartella particolare, indicala con PHOTOCRAFT_BIN.');
const nostra = cartellaNostra(pc), ass = path.join(nostra, 'ritocco-pelle-ai'), cfg = pc && path.join(cartellaPreferenze(pc), 'config.toml');

// --- preferenze: due sole voci in [plugIns], il resto del file resta com'è
const toml = t => t.includes("'") ? JSON.stringify(t) : `'${t}'`, leggi = v => { if (v === undefined) return ''; try { return v.startsWith('"') ? JSON.parse(v) : v.replace(/^'|'$/g, ''); } catch { return v; } };
const SEZ = /^\[plugIns\][ \t]*\r?\n(?:(?![ \t]*\[).*(?:\r?\n|$))*/m, riga = k => new RegExp(`^${k}[ \\t]*=[ \\t]*(.*?)[ \\t]*(\\r?)$`, 'm');
const voce = k => riga(k).exec(SEZ.exec(testo)?.[0] ?? '')?.[1];
let testo = cfg && existsSync(cfg) ? readFileSync(cfg, 'utf8') : '';
async function scrivi(valori) {
  if (inEsecuzione()) { console.log('PhotoCraft è aperto: salva il lavoro e chiudilo, continuo da solo…'); for (let i = 0; inEsecuzione(); i++) { if (i > 300) esci('PhotoCraft è ancora aperto. Chiudilo e riprova.'); await new Promise(r => setTimeout(r, 1000)); } await new Promise(r => setTimeout(r, 1000)); }
  testo = existsSync(cfg) ? readFileSync(cfg, 'utf8') : '';
  if (testo) { const copia = `${cfg}.prima-pelle-${Date.now()}`; copyFileSync(cfg, copia, constants.COPYFILE_EXCL); console.log('Copia delle preferenze: ' + copia); } else testo = 'schema_version = 3\n';
  const nl = testo.includes('\r\n') ? '\r\n' : '\n'; if (!SEZ.test(testo)) testo = testo.replace(/\s*$/, '') + `${nl}${nl}[plugIns]${nl}`;
  let sez = SEZ.exec(testo)[0]; const prima = sez;
  for (const [k, v] of Object.entries(valori)) sez = riga(k).test(sez) ? sez.replace(riga(k), (_, x, r) => `${k} = ${v}${r}`) : sez.replace(/^(\[plugIns\][ \t]*\r?\n)/, (_, t) => `${t}${k} = ${v}${nl}`);
  mkdirSync(path.dirname(cfg), { recursive: true }); writeFileSync(cfg + '.tmp', testo.replace(prima, () => sez)); renameSync(cfg + '.tmp', cfg);
}

// --- icona
const nodo = process.env.PELLE_NODE || process.execPath, avvia = path.join(ass, 'integrazione', 'avvia.mjs');
const appMac = path.join(casa, 'Applications', NOME + '.app'), voceLinux = path.join(process.env.XDG_DATA_HOME || path.join(casa, '.local/share'), 'applications', 'photocraft-ritocco.desktop');
const ps = (c, e = {}) => execFileSync('powershell.exe', ['-NoProfile', '-Command', c], { encoding: 'utf8', env: { ...process.env, ...e } }).trim(), LNK = `$tutti='Desktop','Programs' | ForEach-Object { Join-Path ([Environment]::GetFolderPath($_)) '${NOME}.lnk' }; `;
const sh = t => `'${t.replaceAll("'", `'\\''`)}'`;
function icona() {
  if (SO === 'win32') return ps(LNK + `foreach ($l in $tutti) { $s=(New-Object -ComObject WScript.Shell).CreateShortcut($l); $s.TargetPath=$env:BN_N; $s.Arguments='"'+$env:BN_A+'"'; $s.WorkingDirectory=$env:BN_D; $s.IconLocation=$env:BN_I+',0'; $s.WindowStyle=7; $s.Description='PhotoCraft con il ritocco pelle AI'; $s.Save() }; 'Desktop e menu Start'`, { BN_N: nodo, BN_A: avvia, BN_D: ass, BN_I: pc.app[0] });
  if (SO === 'darwin') {
    const c = path.join(appMac, 'Contents'), ris = path.join(path.dirname(path.dirname(pc.app[0])), 'Resources'); mkdirSync(path.join(c, 'MacOS'), { recursive: true }); mkdirSync(path.join(c, 'Resources'), { recursive: true });
    const ico = existsSync(ris) && readdirSync(ris).find(n => n.endsWith('.icns')); if (ico) copyFileSync(path.join(ris, ico), path.join(c, 'Resources', 'icona.icns'));
    writeFileSync(path.join(c, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>CFBundleName</key><string>${NOME}</string><key>CFBundleIdentifier</key><string>it.ritoccopelle.avvio</string><key>CFBundleExecutable</key><string>avvia</string><key>CFBundleIconFile</key><string>icona</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>1.2.0</string><key>LSUIElement</key><true/></dict></plist>\n`);
    const f = path.join(c, 'MacOS', 'avvia'); writeFileSync(f, `#!/bin/sh\nexec ${sh(nodo)} ${sh(avvia)} "$@"\n`); chmodSync(f, 0o755); return appMac;
  }
  const q = t => `"${t.replace(/(["`$\\])/g, '\\\\$1').replaceAll('%', '%%')}"`; mkdirSync(path.dirname(voceLinux), { recursive: true });
  writeFileSync(voceLinux, `[Desktop Entry]\nType=Application\nName=${NOME}\nComment=PhotoCraft con il ritocco pelle AI\nExec=${q(nodo)} ${q(avvia)} %F\nIcon=ai.storyteller.photocraft\nTerminal=false\nCategories=Graphics;Photography;\n`); return voceLinux;
}

// --- filtri da qualsiasi icona (integrazione/sempre.mjs): solo se l'hai attivato tu, qui si aggiorna
const sempre = () => SO === 'win32' && existsSync(path.join(nostra, 'collegamento', 'collegamento.json')), aggancia = (dove, ...opz) => { try { execFileSync(nodo, [path.join(dove, 'integrazione', 'sempre.mjs'), ...opz], { stdio: 'inherit' }); } catch { console.log('Assistente automatico non aggiornato: ripeti con sempre.mjs.'); } };

if (via) {
  if (cfg && existsSync(nostra) && leggi(voce('additionalPluginsFolder')) === nostra && !readdirSync(nostra).some(n => n.endsWith('.wasm') && n !== WASM)) await scrivi({ additionalPluginsFolder: '""', useAdditionalPluginsFolder: 'false' });
  if (SO === 'win32') ps(LNK + 'foreach ($l in $tutti) { if (Test-Path $l) { Remove-Item $l } }'); else rmSync(SO === 'darwin' ? appMac : voceLinux, { recursive: true, force: true });
  const altro = sempre() && readdirSync(nostra).map(n => path.join(nostra, n)).find(x => x !== ass && existsSync(path.join(x, 'installazione.json')) && existsSync(path.join(x, 'integrazione', 'sempre.mjs')));
  if (sempre() && !altro && existsSync(path.join(ass, 'integrazione', 'sempre.mjs'))) aggancia(ass, '--togli');
  for (const n of [WASM, 'ritocco-pelle-ai']) rmSync(path.join(nostra, n), { recursive: true, force: true });
  if (altro) aggancia(altro); // l'assistente automatico passa a un altro plug-in
  console.log('Rimosso, insieme a motore e modelli AI.'); process.exit(0);
}
mkdirSync(ass, { recursive: true }); copyFileSync(path.join(base, 'plugin', WASM), path.join(nostra, WASM));
copyFileSync(path.join(base, 'modulo.mjs'), path.join(ass, 'modulo.mjs')); for (const d of ['integrazione', 'ai']) cpSync(path.join(base, d), path.join(ass, d), { recursive: true, filter: f => !f.endsWith('.log') });
mkdirSync(path.join(ass, 'plugin'), { recursive: true }); for (const f of [WASM, 'manifest.json', 'stili.json']) copyFileSync(path.join(base, 'plugin', f), path.join(ass, 'plugin', f));
writeFileSync(path.join(ass, 'installazione.json'), JSON.stringify(pc, null, 2));
const attuale = leggi(voce('additionalPluginsFolder')), attiva = voce('useAdditionalPluginsFolder') === 'true';
if (attuale && attuale !== nostra && attiva) { mkdirSync(attuale, { recursive: true }); copyFileSync(path.join(base, 'plugin', WASM), path.join(attuale, WASM)); console.log('Usi già una cartella per i plug-in: ho messo il filtro lì, ' + attuale); }
else if (attuale !== nostra || !attiva) await scrivi({ additionalPluginsFolder: toml(nostra), useAdditionalPluginsFolder: 'true' });
if (disponibile()) await installaComponenti(ass).catch(e => esci('non riesco a scaricare i componenti AI. Controlla la connessione e ripeti l\'installazione. ' + e.message));
else console.log('ATTENZIONE: il motore AI non esiste per questo computer (per esempio Mac con processore Intel). Resta disponibile la versione rapida.');
console.log(`PhotoCraft: ${pc.app.join(' ')}\nFile: ${nostra}\nIcona: ${icona()}\n\nFATTO. Chiudi PhotoCraft se è aperto e riaprilo da "${NOME}".`);
if (sempre() || process.argv.includes('--sempre')) aggancia(ass);
