// Filtri attivi da qualsiasi icona di PhotoCraft (Windows). node sempre.mjs [--togli]
// Attiva la preferenza di PhotoCraft che apre il collegamento locale (sezione [integrations]) e un assistente in Esecuzione automatica.
import { execFileSync } from 'node:child_process'; import { connect } from 'node:net'; import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, copyFileSync, renameSync } from 'node:fs'; import path from 'node:path'; import { canale } from './residente.mjs'; import { photoCraft, cartellaPreferenze, inEsecuzione } from './sistema.mjs';
const base = path.dirname(import.meta.dirname), casa = path.join(path.dirname(base), 'collegamento'), scambio = path.join(casa, 'scambio'), conf = path.join(casa, 'collegamento.json'), NOME = 'Assistente filtri PhotoCraft.lnk', dorme = ms => new Promise(r => setTimeout(r, ms)), esci = t => { console.log(t); process.exit(1); };
if (process.platform !== 'win32') esci('Questa funzione esiste solo su Windows: altrove usa l\'icona del plug-in.');
const ps = (c, e = {}) => execFileSync('powershell.exe', ['-NoProfile', '-Command', `$ErrorActionPreference='Stop'; $l = Join-Path ([Environment]::GetFolderPath('Startup')) '${NOME}'; ` + c], { encoding: 'utf8', env: { ...process.env, ...e } }).trim();
const ferma = async () => { for (let i = 0; i < 20; i++) { const c = await new Promise(ok => { const s = connect(canale(casa), () => { s.write('esci\n'); ok(true); }); s.on('error', () => ok(false)); }); if (!c) return; await dorme(300); } };
const dati = existsSync(conf) ? JSON.parse(readFileSync(conf, 'utf8')) : {}, pc = photoCraft(base); if (!pc && !dati.preferenze) esci('Non trovo PhotoCraft.');
const preferenze = dati.preferenze ?? cartellaPreferenze(pc), cfg = path.join(preferenze, 'config.toml');

// --- preferenze: solo tre voci di [integrations], il resto del file resta com'è
const SEZ = /^\[integrations\][ \t]*\r?\n(?:(?![ \t]*\[).*(?:\r?\n|$))*/m, riga = k => new RegExp(`^${k}[ \\t]*=[ \\t]*(.*?)[ \\t]*(\\r?)$`, 'm'), testo = () => existsSync(cfg) ? readFileSync(cfg, 'utf8') : '';
const valore = k => { const v = riga(k).exec(SEZ.exec(testo())?.[0] ?? '')?.[1]; if (v === undefined) return ''; try { return v.startsWith('"') ? JSON.parse(v) : v.replace(/^'|'$/g, ''); } catch { return v; } };
async function scrivi(voci) {
  if (inEsecuzione()) { console.log('PhotoCraft è aperto: salva il lavoro e chiudilo, continuo da solo…'); for (let i = 0; inEsecuzione(); i++) { if (i > 300) esci('PhotoCraft è ancora aperto. Chiudilo e ripeti.'); await dorme(1000); } await dorme(1000); }
  let t = testo(); mkdirSync(preferenze, { recursive: true }); if (t) copyFileSync(cfg, `${cfg}.prima-filtri-${Date.now()}`); else t = 'schema_version = 3\n'; const nl = t.includes('\r\n') ? '\r\n' : '\n'; if (!SEZ.test(t)) t = t.replace(/\s*$/, '') + `${nl}${nl}[integrations]${nl}`;
  const prima = SEZ.exec(t)[0]; let sez = prima; for (const [k, v] of Object.entries(voci)) sez = riga(k).test(sez) ? sez.replace(riga(k), (_, x, r) => `${k} = ${v}${r}`) : sez.replace(/^(\[integrations\][ \t]*\r?\n)/, (_, a) => `${a}${k} = ${v}${nl}`);
  writeFileSync(cfg + '.tmp', t.replace(prima, () => sez)); renameSync(cfg + '.tmp', cfg);
}
// La prima versione usava variabili d'ambiente: impedivano di aprire una seconda foto con PhotoCraft già aperto.
const vecchie = () => ps(`$p=$env:F_C; foreach ($k in 'PHOTOCRAFT_CONTROL_TOKEN_FILE','PHOTOCRAFT_AUTOMATION_READ_ROOT','PHOTOCRAFT_AUTOMATION_WRITE_ROOT','PHOTOCRAFT_CONTROL_PORT') { $v=[string][Environment]::GetEnvironmentVariable($k,'User'); if ($v -and ($v.StartsWith($p) -or ($k -like '*PORT' -and $v -eq $env:F_P))) { [Environment]::SetEnvironmentVariable($k,$null,'User') } }`, { F_C: casa, F_P: String(dati.porta ?? '-') });

if (process.argv.includes('--togli')) {
  await ferma(); vecchie(); ps('if (Test-Path $l) { Remove-Item $l }'); const voci = {}; for (const k of ['readRoot', 'writeRoot']) if (valore(k) === scambio) voci[k] = '""'; if (voci.readRoot && !dati.giaAttivo) voci.connectAgents = 'false';
  if (Object.keys(voci).length) await scrivi(voci); rmSync(casa, { recursive: true, force: true }); console.log('Assistente automatico tolto.'); process.exit(0);
}
if (['readRoot', 'writeRoot'].some(k => valore(k) && valore(k) !== scambio)) esci('In PhotoCraft, Preferenze > Integrazioni AI, sono già indicate altre cartelle: non le cambio. Usa l\'icona del plug-in.');
await ferma(); vecchie(); mkdirSync(scambio, { recursive: true });
const pronto = valore('connectAgents') === 'true' && valore('readRoot') === scambio && valore('writeRoot') === scambio; writeFileSync(conf, JSON.stringify({ preferenze, giaAttivo: dati.preferenze ? dati.giaAttivo : valore('connectAgents') === 'true' }));
if (!pronto) await scrivi({ connectAgents: 'true', readRoot: `'${scambio}'`, writeRoot: `'${scambio}'` });
// conhost --headless: nessuna finestra. Lo avvia Esplora risorse, così non dipende da questo terminale.
ps(`$s=(New-Object -ComObject WScript.Shell).CreateShortcut($l); $s.TargetPath=Join-Path $env:SystemRoot 'System32\\conhost.exe'; $s.Arguments='--headless "'+$env:F_N+'" "'+$env:F_R+'"'; $s.WorkingDirectory=$env:F_D; $s.WindowStyle=7; $s.Description='Collega i filtri a PhotoCraft'; $s.Save(); Start-Process explorer.exe -ArgumentList ('"'+$l+'"')`, { F_N: process.execPath, F_R: path.join(import.meta.dirname, 'residente.mjs'), F_D: casa });
console.log('Filtri attivi da qualsiasi icona di PhotoCraft. Se PhotoCraft è aperto, chiudilo e riaprilo.');
