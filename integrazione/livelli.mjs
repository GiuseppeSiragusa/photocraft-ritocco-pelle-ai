// Il risultato di un filtro va sempre su un livello nuovo con maschera, subito sopra il livello scelto, che resta com'era.
// Questo file è identico nei plug-in "Bianco e nero intelligente", "Riduzione rumore AI" e "Ritocco pelle AI".
/** Ripete le richieste che PhotoCraft dichiara di non avere eseguito: finestra ridotta a icona o finestra di dialogo aperta. */
export const insiste = (pc, pausa = 700) => { const chiama = async (...a) => { for (;;) try { return await pc.chiama(...a); } catch (e) { if (!/timeout: not run|modal dialog/i.test(e.message)) throw e; await new Promise(r => setTimeout(r, pausa)); } }; return { chiama, cmd: (command, params = {}) => chiama('engine.execute', { command, params }) }; };

const visita = l => l.flatMap(x => [x, ...visita(x.children ?? x.layers ?? [])]);
export const livelli = t => visita(t.layers ?? []), attivo = t => livelli(t).find(l => l.id === t.activeLayer), trova = (t, id) => livelli(t).find(l => l.id === id);
const ispeziona = pc => pc.cmd('document.inspect'), corrente = async pc => (await pc.cmd('document.activate', { offset: 0 })).document, neutro = l => l.blend === 'Normal' && l.opacity > .999 && (l.fill ?? 1) > .999;
const pulisci = async (pc, l) => { await pc.cmd('layer.layerStyle.clear', { layer: l.id }).catch(() => {}); if (!neutro(l)) await pc.cmd('layer.setProps', { layer: l.id, opacity: 1, fill: 1, blend: 'Normal' }); };

/** Copia un livello in un documento provvisorio, lo passa a fai() e richiude. Il documento di partenza torna attivo. */
async function aParte(pc, layer, fai) {
  const qua = await corrente(pc); await pc.cmd('layer.duplicate', { layer, document: 'new', documentName: 'provvisorio' }); const la = await corrente(pc);
  try { return await fai(la, qua); } finally { await pc.cmd('file.close', { document: la, save: 'discard' }).catch(() => {}); await pc.cmd('document.activate', { document: qua }); }
}

/** Salva i soli pixel del livello, senza maschera, opacità ed effetti: si riapplicano da soli al risultato. */
export const esporta = (pc, layer, path) => aParte(pc, layer, async () => {
  const l = attivo(await ispeziona(pc)); if (l.hasMask) await pc.cmd('layer.layerMask.delete', { layer: l.id }); await pulisci(pc, l); await pc.chiama('app.save', { path, documentSave: false, tiffCompression: 'none', tiffLayers: false });
});

/**
 * Il filtro è appena stato applicato al livello attivo: lo toglie da lì e lo mette su un livello nuovo con maschera.
 * Con rifai() il filtro viene ripetuto sul livello intero (serve con una selezione); senza, si riusa il risultato già pronto.
 * Maschera: la selezione, se c'è, altrimenti tutta bianca; una maschera già presente sul livello scelto viene ripresa.
 */
export async function spostaSuLivello(pc, nome, rifai) {
  const t = await ispeziona(pc), base = attivo(t); let id;
  if (rifai) { await pc.cmd('history.undo'); id = (await pc.cmd('layer.duplicate', { layer: base.id, name: nome })).layer; }
  else id = await aParte(pc, base.id, async (la, qua) => { await pc.cmd('document.activate', { document: qua }); await pc.cmd('history.undo'); await pc.cmd('document.activate', { document: la }); await pc.cmd('layer.copyToDocument', { document: qua, name: nome }); return attivo(await ispeziona(pc)).id; });
  const ora = await ispeziona(pc), nuovo = trova(ora, id), legato = base.clipped || !neutro(base); // fusione e opacità del livello scelto valgono anche per il nuovo
  if (!base.clipped || neutro(base)) await pulisci(pc, nuovo); else await pc.cmd('layer.layerStyle.clear', { layer: id }).catch(() => {});
  if (!!nuovo.clipped !== legato) await pc.cmd(legato ? 'layer.createClippingMask' : 'layer.releaseClippingMask', { layer: id });
  const eredita = base.hasMask && (base.clipped || neutro(base));
  if (ora.hasSelection) { if (eredita) await pc.cmd('select.loadSelection', { layer: base.id, channel: 'mask', operation: 'intersect' }); if (nuovo.hasMask) await pc.cmd('layer.layerMask.delete', { layer: id }); await pc.cmd('layer.layerMask.revealSelection', { layer: id }); }
  else if (!eredita || !nuovo.hasMask) { if (nuovo.hasMask) await pc.cmd('layer.layerMask.delete', { layer: id }); await pc.cmd('layer.layerMask.revealAll', { layer: id }); }
  await pc.cmd('layer.select', { layer: id }); await pc.cmd('channel.target', { channel: 'composite' }); if (rifai) await rifai(id); return { id, base: base.id };
}

/** Mette l'immagine del file al posto del livello id, con la stessa maschera e le stesse impostazioni. Se il livello non c'è più, non fa nulla. */
export async function sostituisci(pc, id, path, nome) {
  const prima = trova(await ispeziona(pc), id); if (!prima) return null; const qua = await corrente(pc); await pc.cmd('layer.select', { layer: id });
  await pc.chiama('app.open', { path }); const la = await corrente(pc);
  try { await pc.cmd('layer.copyToDocument', { document: qua, name: nome }); } finally { await pc.cmd('file.close', { document: la, save: 'discard' }).catch(() => {}); } await pc.cmd('document.activate', { document: qua });
  const t = await ispeziona(pc), n = attivo(t); if (!!n.clipped !== !!prima.clipped) await pc.cmd(prima.clipped ? 'layer.createClippingMask' : 'layer.releaseClippingMask', { layer: n.id });
  if (prima.hasMask) await pc.cmd('layer.layerMask.moveTo', { layer: id, to: n.id, copy: true }); await pc.cmd('layer.setProps', { layer: n.id, opacity: prima.opacity, fill: prima.fill ?? 1, blend: prima.blend, visible: prima.visible });
  await pc.cmd('layer.delete', { layer: id }); await pc.cmd('layer.select', { layer: n.id }); await pc.cmd('channel.target', { channel: 'composite' }); return n.id;
}
