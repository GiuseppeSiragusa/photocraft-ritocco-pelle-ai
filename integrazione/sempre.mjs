// Filtri attivi da qualsiasi icona di PhotoCraft (Windows). node sempre.mjs [--togli]
// Attiva: 4 variabili d'ambiente dell'utente, che fanno aprire a PhotoCraft il collegamento locale, e un collegamento in Esecuzione automatica.
import { execFileSync } from 'node:child_process'; import { createServer, connect } from 'node:net'; import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'; import path from 'node:path'; import { canale } from './residente.mjs';
const qui = import.meta.dirname, casa = path.join(path.dirname(path.dirname(qui)), 'collegamento'), NOME = 'Assistente filtri PhotoCraft.lnk', dorme = ms => new Promise(r => setTimeout(r, ms));
const ps = (c, e = {}) => execFileSync('powershell.exe', ['-NoProfile', '-Command', `$ErrorActionPreference='Stop'; $l = Join-Path ([Environment]::GetFolderPath('Startup')) '${NOME}'; ` + c], { encoding: 'utf8', env: { ...process.env, ...e } }).trim();
const VAR = porta => ({ PHOTOCRAFT_CONTROL_PORT: String(porta), PHOTOCRAFT_CONTROL_TOKEN_FILE: path.join(casa, 'chiave'), PHOTOCRAFT_AUTOMATION_READ_ROOT: path.join(casa, 'scambio'), PHOTOCRAFT_AUTOMATION_WRITE_ROOT: path.join(casa, 'scambio') });
const ferma = async () => { for (let i = 0; i < 20; i++) { const c = await new Promise(ok => { const s = connect(canale(casa), () => { s.write('esci\n'); ok(true); }); s.on('error', () => ok(false)); }); if (!c) return; await dorme(300); } };
if (process.platform !== 'win32') { console.log('Questa funzione esiste solo su Windows: altrove usa l\'icona del plug-in.'); process.exit(1); }
const conf = path.join(casa, 'collegamento.json'), leggi = () => JSON.parse(ps(`$o=@{}; foreach ($k in '${Object.keys(VAR(0)).join("','")}') { $o[$k] = [string][Environment]::GetEnvironmentVariable($k,'User') }; ConvertTo-Json $o -Compress`));
if (process.argv.includes('--togli')) {
  await ferma(); const ora = leggi(); if (existsSync(conf)) for (const [k, v] of Object.entries(VAR(JSON.parse(readFileSync(conf, 'utf8')).porta))) if (ora[k] === v) ps(`[Environment]::SetEnvironmentVariable($env:F_K,$null,'User')`, { F_K: k });
  ps('if (Test-Path $l) { Remove-Item $l }'); rmSync(casa, { recursive: true, force: true }); console.log('Assistente automatico tolto. Chiudi e riapri PhotoCraft.'); process.exit(0);
}
const ora = leggi(), porta = existsSync(conf) ? JSON.parse(readFileSync(conf, 'utf8')).porta : await new Promise(ok => { const prova = () => { const p = 20000 + Math.floor(Math.random() * 20000), s = createServer(); s.on('error', prova); s.listen(p, '127.0.0.1', () => s.close(() => ok(p))); }; prova(); }), vuole = VAR(porta);
if (Object.entries(vuole).some(([k, v]) => ora[k] && ora[k] !== v)) { console.log('Un altro programma usa già il collegamento di PhotoCraft (variabili PHOTOCRAFT_...): non le cambio.'); process.exit(1); }
mkdirSync(path.join(casa, 'scambio'), { recursive: true }); writeFileSync(conf, JSON.stringify({ porta })); await ferma();
for (const [k, v] of Object.entries(vuole)) if (ora[k] !== v) ps(`[Environment]::SetEnvironmentVariable($env:F_K,$env:F_V,'User')`, { F_K: k, F_V: v });
// conhost --headless: nessuna finestra. Lo avvia Esplora risorse, così non dipende da questo terminale.
ps(`$s=(New-Object -ComObject WScript.Shell).CreateShortcut($l); $s.TargetPath=Join-Path $env:SystemRoot 'System32\\conhost.exe'; $s.Arguments='--headless "'+$env:F_N+'" "'+$env:F_R+'"'; $s.WorkingDirectory=$env:F_D; $s.WindowStyle=7; $s.Description='Collega i filtri a PhotoCraft'; $s.Save(); Start-Process explorer.exe -ArgumentList ('"'+$l+'"')`, { F_N: process.execPath, F_R: path.join(qui, 'residente.mjs'), F_D: casa });
console.log('Filtri attivi da qualsiasi icona di PhotoCraft. Se PhotoCraft è aperto, chiudilo e riaprilo.');
