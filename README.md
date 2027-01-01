# Ritocco pelle AI per PhotoCraft

Uniforma la pelle e toglie brufoli e macchie **conservando i pori**, con reti neurali che lavorano **sul tuo computer**: nessuna foto viene inviata in rete. Si usa dentro [PhotoCraft](https://getartcraft.com/apps/photocraft), su Windows, macOS e Linux.

## Installazione

PhotoCraft deve essere già installato. Il resto è automatico: la prima volta scarica fino a 340 MB (motore e modelli AI).

**Windows** (PowerShell):

```powershell
irm https://raw.githubusercontent.com/GiuseppeSiragusa/photocraft-ritocco-pelle-ai/main/install.ps1 | iex
```

**macOS e Linux** (Terminale):

```sh
curl -fsSL https://raw.githubusercontent.com/GiuseppeSiragusa/photocraft-ritocco-pelle-ai/main/install.sh | sh
```

Per aggiornare ripeti la stessa riga. Su Windows puoi anche scaricare lo ZIP (*Code > Download ZIP*), estrarlo e fare doppio clic su `Installa.cmd`.

## Uso

1. Apri PhotoCraft dall'icona **PhotoCraft Ritocco** (Desktop e menu Start in Windows, *Applicazioni* della cartella Inizio su macOS, menu delle applicazioni su Linux).
2. Apri il ritratto.
3. Menu **Filtro**, tra i plug-in: **Ritocco pelle AI…**
4. Scegli un profilo o trascina i cursori, poi premi OK.
5. Vedi subito una versione rapida, che ammorbidisce soltanto. Dopo qualche secondo, al suo posto compare il livello **Ritocco pelle AI** con il ritocco vero e la sua maschera; il livello di partenza resta intatto sotto.

Profili: **naturale**, **ritratto**, **beauty** (il più marcato) e **difetti** (toglie solo brufoli e macchie).

| Cursore | Effetto |
|---|---|
| uniforma | attenua ombre e macchie di colore, come un dodge & burn |
| difetti | quanto togliere di brufoli, segni e macchie |
| rossori | riporta le zone arrossate verso il tono medio del viso |
| pori | 100 = trama originale; più basso = pelle più liscia |
| nei | conserva (iniziale) oppure togli |

### Miscelare con la maschera

Il filtro non tocca il livello scelto: crea **subito sopra** un livello nuovo **con la sua maschera**. Prima di aprire il filtro, clicca nel pannello Livelli quello che vuoi elaborare. Poi, per miscelare:

- clicca la miniatura della maschera e dipingi di **nero** dove vuoi togliere l'effetto, di **bianco** dove lo vuoi, di **grigio** per dosarlo;
- cambia l'opacità o il metodo di fusione del livello per dosare tutto insieme.

Con una **selezione** attiva la maschera mostra solo quella parte; puoi allargarla dipingendo di bianco. Il livello nuovo diventa quello attivo: per ripartire dalla foto, riclicca prima il suo livello.

Ripetere il filtro sullo stesso livello con altri valori è veloce. Se dipingi sulla maschera della versione rapida mentre la rete lavora, il ritocco resta; se elimini quel livello, il risultato viene scartato.

**Se il livello non arriva**, PhotoCraft è stato aperto dalla sua icona normale: lì c'è solo la versione rapida.

## Da qualsiasi icona (Windows, facoltativo)

Per avere i filtri completi comunque apri PhotoCraft, anche con un doppio clic su una foto, esegui una volta in PowerShell:

```powershell
node "$HOME\PhotoCraft Plugins\ritocco-pelle-ai\integrazione\sempre.mjs"
```

Se Windows non trova `node`, al suo posto scrivi `& "$HOME\PhotoCraft Plugins\node\node.exe"`. Poi chiudi e riapri PhotoCraft.

Vale per tutti i plug-in di questa serie. Aggiunge un piccolo assistente all'avvio di Windows e quattro variabili d'ambiente `PHOTOCRAFT_...`, con cui PhotoCraft apre un collegamento raggiungibile solo dal tuo PC (`127.0.0.1`) e protetto da una chiave. Attenzione: un programma che gira con il tuo account potrebbe leggere la chiave e comandare PhotoCraft. Per tornare indietro ripeti il comando aggiungendo `--togli`.

## Limiti

- Lavora su viso e collo, fino a 20 volti per foto. Il viso deve essere largo almeno 100 pixel circa; braccia e corpo non vengono ritoccati.
- La distinzione tra nei e brufoli si basa su colore e contrasto: può sbagliare. Controlla sempre il risultato.
- Foto RGB o in scala di grigio, a 8 o 16 bit. Viene elaborato solo il livello scelto, non l'insieme dei livelli.
- Da un'azione resta la versione rapida.
- Mac con processore Intel: il motore AI non esiste, resta la versione rapida. Senza scheda video adatta lavora il processore, più lentamente.
- Provato su ritratti generati al computer e sugli esempi del modello, non su una raccolta di foto reali.

Non schiarisce la carnagione: la funzione prevista dal modello originale è stata esclusa di proposito. Ritocca le foto di altre persone con il loro consenso.

## Come funziona

Una rete trova i volti e una la pelle; una terza individua i difetti e una quarta ricostruisce solo quei punti. L'ultima calcola una mappa di luce morbida, applicata alla foto a piena risoluzione: per questo i pori restano. L'icona avvia PhotoCraft con un assistente, che esegue le reti in un processo separato e riporta il risultato con il [protocollo di controllo](https://github.com/storytold/photocraft/blob/main/docs/control-protocol.md), solo su `127.0.0.1` e con una chiave nuova a ogni avvio.

Convive con [Riduzione rumore AI](https://github.com/GiuseppeSiragusa/photocraft-antirumore-ai) e [Bianco e nero intelligente](https://github.com/GiuseppeSiragusa/photocraft-bn-intelligente): una qualsiasi delle icone li attiva tutti.

L'installatore modifica due voci delle preferenze di PhotoCraft (la cartella dei plug-in) e ne salva prima una copia.

## Componenti di terzi

L'installatore li scarica in versioni fisse e ne controlla l'impronta.

| Componente | Autori | Licenza |
|---|---|---|
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) 1.31.1 | Microsoft | MIT |
| [ABPN, ritocco pelle](https://modelscope.cn/models/iic/cv_unet_skin_retouching_torch), convertito in ONNX ([ramo `modelli`](https://github.com/GiuseppeSiragusa/photocraft-ritocco-pelle-ai/tree/modelli)) | Alibaba DAMO Academy | Apache 2.0 |
| [YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet), ricerca dei volti | Shiqi Yu | MIT |
| [Node.js](https://nodejs.org), solo se manca | OpenJS Foundation | MIT |

`test/volto.jpg` è una persona inesistente, da [synthetic-identity-faces](https://huggingface.co/datasets/willalexm/synthetic-identity-faces) di willalexm, licenza CC BY 4.0, ricompressa.

## Disinstallare

Windows: `$env:PELLE_DISINSTALLA=1; irm https://raw.githubusercontent.com/GiuseppeSiragusa/photocraft-ritocco-pelle-ai/main/install.ps1 | iex`

macOS e Linux: `curl -fsSL https://raw.githubusercontent.com/GiuseppeSiragusa/photocraft-ritocco-pelle-ai/main/install.sh | sh -s -- --disinstalla`

Se PhotoCraft è in una cartella insolita, indica il programma con `PHOTOCRAFT_BIN` prima di installare.

## Sviluppo

```sh
npm run build            # ricompila il plug-in da plugin/filtro.wat
npm test                 # calcoli e versione rapida
npm run componenti       # scarica motore e modelli in questa cartella
npm run test:photocraft  # prove con PhotoCraft vero
```

Progetto indipendente, non affiliato a PhotoCraft. Licenza [MIT](LICENSE).
