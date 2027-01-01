# Converte ABPN (Apache 2.0) in ONNX: pesi a 16 bit, calcolo a 32 bit, così funziona su ogni motore.
import sys, types, re, pathlib, torch, onnx, numpy as np
from onnx import numpy_helper, helper, TensorProto
rif, pesi, fuori = map(pathlib.Path, sys.argv[1:4]); fuori.mkdir(exist_ok=True)
def carica(*file):
    m = types.ModuleType('m'); m.weights_init = lambda *a, **k: (lambda x: None)
    for f in file:
        s = (rif / f).read_text(encoding='utf8'); s = re.sub(r'from modelscope\S* import \\\n\s+\w+\n', '', s); s = re.sub(r'from \.+\S* import \w+\n', '', s); exec(compile(s, f, 'exec'), m.__dict__)
    return m
import pickle, struct, collections
def leggi(f):
    try: return torch.load(f, map_location='cpu', weights_only=True)
    except pickle.UnpicklingError: pass
    # Formato precedente a PyTorch 1.6: si accettano solo tensori e dizionari, nessun'altra classe.
    tipi = {n: getattr(torch, t) for n, t in dict(FloatStorage='float32', LongStorage='int64', HalfStorage='float16', DoubleStorage='float64', IntStorage='int32').items()}; dep = {}
    class Sicuro(pickle.Unpickler):
        def find_class(s, m, n):
            if (m, n) == ('collections', 'OrderedDict'): return collections.OrderedDict
            if (m, n) == ('torch._utils', '_rebuild_tensor_v2'): return lambda st, off, dim, passo, *a: (st, off, dim, passo)
            if m == 'torch' and n in tipi: return n
            raise pickle.UnpicklingError(f'classe non ammessa {m}.{n}')
        def persistent_load(s, i): assert i[0] == 'storage'; dep.setdefault(i[2], [i[1], i[4], None]); return i[2]
    with open(f, 'rb') as h:
        magia, versione, _ = Sicuro(h).load(), Sicuro(h).load(), Sicuro(h).load(); assert magia == 0x1950a86a20f9469cfc6c and versione == 1001
        o = Sicuro(h).load()
        for k in Sicuro(h).load():
            n, = struct.unpack('<q', h.read(8)); t = tipi[dep[k][0]]; dep[k][2] = torch.frombuffer(bytearray(h.read(n * torch.empty(0, dtype=t).element_size())), dtype=t)
    def monta(x):
        if isinstance(x, dict): return {k: monta(v) for k, v in x.items()}
        if isinstance(x, tuple) and len(x) == 4 and x[0] in dep: return torch.as_strided(dep[x[0]][2], x[2], x[3], x[1]).clone()
        return x
    return monta(o)
g = carica('unet_deploy.py').UNet(3, 3, init_weights=False); det = carica('detection_model/detection_module.py', 'detection_model/detection_unet_in.py').DetectionUNet(3, 1, init_weights=False); inp = carica('inpainting_model/gconv.py', 'inpainting_model/inpainting_unet.py').RetouchingNet(4, 3, init_weights=False)
g.load_state_dict(leggi(pesi / 'pytorch_model.pt')['generator']); j = leggi(pesi / 'joint_20210926.pth'); det.load_state_dict(j['detection_net']); inp.load_state_dict(j['inpainting_net'])
class Trova(torch.nn.Module):
    def __init__(s): super().__init__(); s.r = det
    def forward(s, x): return torch.sigmoid(s.r(x))
def leggero(m, nome):
    nuovi, cast = [], []
    for t in list(m.graph.initializer):
        a = numpy_helper.to_array(t)
        if a.dtype == np.float32 and a.size > 256:
            assert np.abs(a).max() < 65000; n = t.name; m.graph.initializer.remove(t); m.graph.initializer.append(numpy_helper.from_array(a.astype(np.float16), n + '_16')); cast.append(helper.make_node('Cast', [n + '_16'], [n], to=TensorProto.FLOAT, name='cast_' + n))
    resto = list(m.graph.node); del m.graph.node[:]; m.graph.node.extend(cast + resto)
    ini = {t.name for t in m.graph.initializer}; veri = [i for i in m.graph.input if i.name not in ini and i.name + '_16' not in ini]; del m.graph.input[:]; m.graph.input.extend(veri)
    onnx.checker.check_model(m); onnx.save(m, fuori / nome); print(nome, (fuori / nome).stat().st_size)
for rete, nome, ing, L in [(g, 'uniforma.onnx', ['foto'], 512), (Trova(), 'trova.onnx', ['foto'], 768), (inp, 'correggi.onnx', ['foto', 'maschera'], 576)]:
    rete.eval(); x = [torch.rand(1, 3, L, L) * 2 - 1] + ([torch.ones(1, 1, L, L)] if len(ing) == 2 else []); f = fuori / ('_' + nome)
    with torch.no_grad(): torch.onnx.export(rete, tuple(x), str(f), input_names=ing, output_names=['uscita'], opset_version=17, dynamo=False, do_constant_folding=True); y = rete(*x).numpy()
    leggero(onnx.load(f), nome); f.unlink()
    for k, v in zip(ing, x): v.numpy().tofile(fuori / f'{nome}.{k}.bin')
    y.astype(np.float32).tofile(fuori / f'{nome}.uscita.bin')
m = onnx.load(pesi / 'model.onnx'); print('pelle', [(i.name, [d.dim_value or d.dim_param for d in i.type.tensor_type.shape.dim]) for i in list(m.graph.input)[:1] + list(m.graph.output)], 'opset', [(o.domain, o.version) for o in m.opset_import], sorted({n.op_type for n in m.graph.node})); leggero(m, 'pelle.onnx')
