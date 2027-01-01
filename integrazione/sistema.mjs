// Dove si trovano PhotoCraft, le sue preferenze e i nostri file su Windows, macOS e Linux.
import { existsSync, readdirSync, statSync, readFileSync, accessSync, constants } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { homedir } from 'node:os';
import path from 'node:path';
export const SO = process.platform, FLATPAK = 'ai.storyteller.photocraft', NOME = 'PhotoCraft Ritocco';
const casa = homedir(), env = process.env;
const eseguibile = f => { try { accessSync(f, constants.X_OK); return statSync(f).isFile(); } catch { return false; } };
const nelPath = n => (env.PATH ?? '').split(path.delimiter).filter(Boolean).map(d => path.join(d, n)).find(eseguibile);

function daFile(f) {
  if (/\.appimage$/i.test(f)) return { tipo: 'appimage', app: [f], cli: [f, '--cli'] };
  return { tipo: 'normale', app: [f], cli: [path.join(path.dirname(f), SO === 'win32' ? 'photocraft-cli.exe' : 'photocraft-cli')] };
}
function appImage() {
  const trovate = [];
  for (const d of ['Applications', 'Applicazioni', 'AppImages', '.local/bin', 'bin', 'Downloads', 'Scaricati', 'Desktop', 'Scrivania', ''].map(d => path.join(casa, d)).concat('/opt'))
    try { for (const n of readdirSync(d)) if (/^photocraft.*\.appimage$/i.test(n)) { const f = path.join(d, n); if (eseguibile(f)) trovate.push([statSync(f).mtimeMs, f]); } } catch {}
  return trovate.sort((a, b) => b[0] - a[0])[0]?.[1];
}
function flatpak() {
  const f = nelPath('flatpak'); if (!f) return null;
  try { execFileSync(f, ['info', FLATPAK], { stdio: 'ignore' }); } catch { return null; }
  return { tipo: 'flatpak', app: [f, 'run', FLATPAK], cli: [f, 'run', '--command=photocraft-cli', FLATPAK] };
}

/** Percorso scritto nel registro di Windows dall'installatore di PhotoCraft, qualunque cartella sia stata scelta. */
function dalRegistro() {
  for (const r of ['HKCU', 'HKLM']) for (const k of ['Microsoft\\Windows\\CurrentVersion\\App Paths\\photocraft.exe', 'Classes\\Applications\\photocraft.exe\\shell\\open\\command'])
    try { const f = /REG_\w+\s+"?([^"\r\n]+?\.exe)/i.exec(execFileSync('reg.exe', ['query', `${r}\\Software\\${k}`, '/ve'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }))?.[1]; if (f && eseguibile(f)) return f; } catch {}
}

/** PhotoCraft installato: {tipo, app: [comando, ...], cli: [comando, ...]} oppure null. PHOTOCRAFT_BIN indica un percorso preciso. */
export function trovaPhotoCraft() {
  const exe = SO === 'win32' ? 'photocraft.exe' : SO === 'darwin' ? 'PhotoCraft' : 'photocraft';
  if (env.PHOTOCRAFT_BIN) return existsSync(env.PHOTOCRAFT_BIN) ? daFile(path.resolve(env.PHOTOCRAFT_BIN)) : null;
  const posti = SO === 'win32' ? [env.ProgramFiles, env.ProgramW6432, env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs')].filter(Boolean).flatMap(d => [path.join(d, 'PhotoCraft', exe), path.join(d, 'ArtCraft', 'PhotoCraft', exe)])
    : SO === 'darwin' ? ['/Applications', path.join(casa, 'Applications')].map(d => path.join(d, 'PhotoCraft.app/Contents/MacOS', exe))
    : ['/usr/bin', '/usr/local/bin', path.join(casa, '.local/bin'), '/opt/photocraft/bin', '/opt/photocraft'].map(d => path.join(d, exe));
  const f = (SO === 'win32' ? dalRegistro() : null) ?? posti.find(eseguibile) ?? nelPath(exe) ?? (SO === 'linux' ? appImage() : null);
  return f ? daFile(f) : SO === 'linux' ? flatpak() : null;
}

/** Cartella delle preferenze di PhotoCraft. */
export function cartellaPreferenze(pc) {
  if (env.PHOTOCRAFT_CONFIG_DIR) return env.PHOTOCRAFT_CONFIG_DIR;
  if (pc.tipo === 'flatpak') return path.join(casa, '.var/app', FLATPAK, 'config/photocraft');
  const d = path.dirname(pc.app[0]);
  if (pc.tipo === 'normale' && ['portable.txt', 'PhotoCraft.portable'].some(n => existsSync(path.join(d, n)))) return path.join(d, 'PhotoCraftData');
  if (SO === 'win32') return path.join(env.APPDATA, 'Photocraft');
  if (SO === 'darwin') return path.join(casa, 'Library/Application Support/Photocraft');
  return path.join(path.isAbsolute(env.XDG_CONFIG_HOME ?? '') ? env.XDG_CONFIG_HOME : path.join(casa, '.config'), 'photocraft');
}

/** Cartella dei plug-in, condivisa con BN Intelligente: PhotoCraft ne accetta una sola. Con Flatpak deve essere una che PhotoCraft può leggere. */
export function cartellaNostra(pc) {
  if (pc?.tipo === 'flatpak') return path.join(casa, '.var/app', FLATPAK, 'data/bn-intelligente');
  if (SO === 'win32') return path.join(casa, 'PhotoCraft Plugins');
  if (SO === 'darwin') return path.join(casa, 'Library/Application Support/BN Intelligente');
  return path.join(path.isAbsolute(env.XDG_DATA_HOME ?? '') ? env.XDG_DATA_HOME : path.join(casa, '.local/share'), 'bn-intelligente');
}

/** PhotoCraft registrato all'installazione, se c'è ancora; altrimenti lo cerca di nuovo. */
export function photoCraft(base) {
  if (!env.PHOTOCRAFT_BIN) try { const r = JSON.parse(readFileSync(path.join(base, 'installazione.json'), 'utf8')); if (existsSync(r.app[0])) return r; } catch {}
  return trovaPhotoCraft();
}

export function inEsecuzione() {
  try {
    if (SO === 'win32') return /photocraft\.exe/i.test(execFileSync('tasklist', ['/FI', 'IMAGENAME eq photocraft.exe'], { encoding: 'utf8' }));
    execFileSync('pgrep', ['-ix', 'photocraft'], { stdio: 'ignore' }); return true;
  } catch { return false; }
}

/** Messaggio a schermo; il testo passa come dato, mai come codice. */
export function avviso(testo) {
  const prova = ([c, a, e], ...resto) => { const p = spawn(c, a, { env: { ...env, ...e }, windowsHide: true, stdio: 'ignore' }); p.on('error', () => resto.length && prova(...resto)); };
  if (SO === 'win32') prova(['powershell.exe', ['-NoProfile', '-Command', 'Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.MessageBox]::Show($env:BN_TESTO, "PhotoCraft Ritocco")'], { BN_TESTO: testo }]);
  else if (SO === 'darwin') prova(['osascript', ['-e', 'on run a', '-e', 'display dialog (item 1 of a) with title "PhotoCraft Ritocco" buttons {"OK"} default button 1', '-e', 'end run', testo]]);
  else prova(['zenity', ['--info', '--no-markup', '--title=PhotoCraft Ritocco', '--text=' + testo]], ['kdialog', ['--msgbox', testo]], ['notify-send', ['PhotoCraft Ritocco', testo]]);
}
export function apriPagina(url) { spawn(...(SO === 'win32' ? ['explorer.exe', [url]] : SO === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]), { stdio: 'ignore' }).on('error', () => {}); }
