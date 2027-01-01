# Modelli di Ritocco pelle AI

Li scarica l'installatore, che ne controlla l'impronta SHA-256. Non serve prenderli a mano.

| File | Origine | Licenza |
|---|---|---|
| `uniforma.onnx`, `trova.onnx`, `correggi.onnx`, `pelle.onnx` | [ABPN, ritocco pelle](https://modelscope.cn/models/iic/cv_unet_skin_retouching_torch), Alibaba DAMO Academy | [Apache 2.0](LICENSE-ABPN.txt) |
| `volti.onnx` | [YuNet 2023mar](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet), Shiqi Yu, non modificato | [MIT](LICENSE-YuNet.txt) |

**Modifiche ai file ABPN**: convertiti da PyTorch a ONNX (`pelle.onnx` era già in ONNX) e pesi salvati a 16 bit. Lo script è in `conversione/`; usa il codice delle reti di [ModelScope](https://github.com/modelscope/modelscope) (Apache 2.0).

Articolo: Lei e altri, *ABPN: Adaptive Blend Pyramid Network for Real-Time Local Retouching of Ultra High-Resolution Photo*, CVPR 2022.
