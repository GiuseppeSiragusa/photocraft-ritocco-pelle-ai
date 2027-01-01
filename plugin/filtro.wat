;; Ritocco pelle AI: anteprima rapida dentro PhotoCraft (ABI plug-in v1).
;; Media pesata dei vicini simili: luminosita su 5x5 pixel, colore su 5x5 pixel distanziati di 4. La guida e la luminosita gia ammorbidita.
;; build.mjs aggiunge manifest (@MANIFEST), chiavi dei parametri (@K_, @L_) e valori dei profili (@R_).
(module
  (memory (export "memory") 1)
  (global $stile (mut i32) (i32.const 0))
  (global $lato (mut i32) (i32.const 0))
  (global $meta (mut i32) (i32.const 0))
  (global $sw (mut f32) (f32.const 0))
  (global $s1 (mut f32) (f32.const 0))
  (global $s2 (mut f32) (f32.const 0))

  (func (export "pc_abi_version") (result i32) (i32.const 1))
  (func (export "pc_manifest") (result i64) (i64.const @MANIFEST))

  (func (export "pc_alloc") (param $size i32) (result i32)
    (local $old i32)
    (local.set $old (memory.grow (i32.add (i32.shr_u (local.get $size) (i32.const 16)) (i32.const 1))))
    (if (result i32) (i32.eq (local.get $old) (i32.const -1))
      (then (i32.const 0))
      (else (i32.shl (local.get $old) (i32.const 16)))))

  ;; Legge l'intero che segue la chiave "nome": nel JSON (0 se manca).
  (func $num (param $p i32) (param $n i32) (param $k i32) (param $kl i32) (result i32)
    (local $i i32) (local $j i32) (local $c i32) (local $neg i32) (local $v i32)
    (block $trovata
      (loop $cerca
        (if (i32.gt_s (i32.add (local.get $i) (local.get $kl)) (local.get $n)) (then (return (i32.const 0))))
        (local.set $j (i32.const 0))
        (block $diversa
          (loop $conf
            (br_if $trovata (i32.eq (local.get $j) (local.get $kl)))
            (br_if $diversa (i32.ne
              (i32.load8_u (i32.add (local.get $p) (i32.add (local.get $i) (local.get $j))))
              (i32.load8_u (i32.add (local.get $k) (local.get $j)))))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $conf)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $cerca)))
    (local.set $i (i32.add (local.get $i) (local.get $kl)))
    (if (i32.and (i32.lt_s (local.get $i) (local.get $n)) (i32.eq (i32.load8_u (i32.add (local.get $p) (local.get $i))) (i32.const 45)))
      (then (local.set $neg (i32.const 1)) (local.set $i (i32.add (local.get $i) (i32.const 1)))))
    (block $fine
      (loop $cifre
        (br_if $fine (i32.ge_s (local.get $i) (local.get $n)))
        (local.set $c (i32.sub (i32.load8_u (i32.add (local.get $p) (local.get $i))) (i32.const 48)))
        (br_if $fine (i32.gt_u (local.get $c) (i32.const 9)))
        (local.set $v (i32.add (i32.mul (local.get $v) (i32.const 10)) (local.get $c)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $cifre)))
    (if (result i32) (local.get $neg) (then (i32.sub (i32.const 0) (local.get $v))) (else (local.get $v))))

  ;; 1 se il testo (k, kl) compare nel JSON.
  (func $contiene (param $p i32) (param $n i32) (param $k i32) (param $kl i32) (result i32)
    (local $i i32) (local $j i32)
    (loop $cerca
      (if (i32.gt_s (i32.add (local.get $i) (local.get $kl)) (local.get $n)) (then (return (i32.const 0))))
      (local.set $j (i32.const 0))
      (block $diversa
        (loop $conf
          (if (i32.eq (local.get $j) (local.get $kl)) (then (return (i32.const 1))))
          (br_if $diversa (i32.ne
            (i32.load8_u (i32.add (local.get $p) (i32.add (local.get $i) (local.get $j))))
            (i32.load8_u (i32.add (local.get $k) (local.get $j)))))
          (local.set $j (i32.add (local.get $j) (i32.const 1)))
          (br $conf)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $cerca))
    (i32.const 0))

  ;; Stile scelto: 1, 2, 3..., oppure 0 se manuale.
  (func $trova_stile (param $p i32) (param $n i32) (result i32)
@STILI
    (i32.const 0))

  ;; Parametro -> frazione. Con un profilo scelto, un cursore non toccato prende il valore del profilo.
  (func $pct (param $p i32) (param $n i32) (param $k i32) (param $kl i32) (param $riga i32) (result f32)
    (local $v i32)
    (local.set $v (call $num (local.get $p) (local.get $n) (local.get $k) (local.get $kl)))
    (if (i32.eq (local.get $v) (i32.load8_s (local.get $riga))) (then
      (local.set $v (i32.load8_s (i32.add (local.get $riga) (global.get $stile))))))
    (f32.div (f32.convert_i32_s (local.get $v)) (f32.const 100)))

  (func $clamp (param $v f32) (result f32)
    (f32.min (f32.const 1) (f32.max (f32.const 0) (local.get $v))))

  ;; Somma i vicini (5x5, oppure 3x3 nelle foto grandi) a distanza "passo" pesandoli con la somiglianza nella guida (pg). pa e pb: piani da mediare.
  (func $raccogli (param $pg i32) (param $pa i32) (param $pb i32) (param $passo i32) (param $riga i32) (param $k f32)
    (local $i i32) (local $j i32) (local $o i32) (local $c f32) (local $t f32) (local $sw f32) (local $sa f32) (local $sb f32)
    (local.set $c (f32.load (local.get $pg)))
    (local.set $j (global.get $lato))
    (local.set $o (i32.mul (i32.add (local.get $riga) (local.get $passo)) (global.get $meta)))
    (loop $righe
      (local.set $i (global.get $lato))
      (loop $vicini
        (local.set $t (f32.sub (f32.load (i32.add (local.get $pg) (local.get $o))) (local.get $c)))
        (local.set $t (f32.div (f32.const 1) (f32.add (f32.const 1) (f32.mul (f32.mul (local.get $t) (local.get $t)) (local.get $k)))))
        (local.set $t (f32.mul (local.get $t) (local.get $t)))
        (local.set $sw (f32.add (local.get $sw) (local.get $t)))
        (local.set $sa (f32.add (local.get $sa) (f32.mul (local.get $t) (f32.load (i32.add (local.get $pa) (local.get $o))))))
        (local.set $sb (f32.add (local.get $sb) (f32.mul (local.get $t) (f32.load (i32.add (local.get $pb) (local.get $o))))))
        (local.set $o (i32.add (local.get $o) (local.get $passo)))
        (local.set $i (i32.sub (local.get $i) (i32.const 1)))
        (br_if $vicini (local.get $i)))
      (local.set $o (i32.add (local.get $o) (i32.sub (local.get $riga) (i32.mul (local.get $passo) (global.get $lato)))))
      (local.set $j (i32.sub (local.get $j) (i32.const 1)))
      (br_if $righe (local.get $j)))
    (global.set $sw (local.get $sw))
    (global.set $s1 (f32.div (local.get $sa) (local.get $sw)))
    (global.set $s2 (f32.div (local.get $sb) (local.get $sw))))

  (func $tre (param $p i32) (param $d i32) (result f32)
    (f32.add (f32.mul (f32.load (local.get $p)) (f32.const 0.5)) (f32.mul (f32.const 0.25)
      (f32.add (f32.load (i32.sub (local.get $p) (local.get $d))) (f32.load (i32.add (local.get $p) (local.get $d)))))))

  (func (export "pc_filter") (param $buf i32) (param $len i32) (param $w i32) (param $h i32) (param $ch i32) (param $fmt i32) (param $p i32) (param $pl i32) (result i32)
    (local $modo i32) (local $alfa i32) (local $col i32) (local $x i32) (local $y i32) (local $x0 i32) (local $y0 i32) (local $passo i32)
    (local $grande i32) (local $vecchio i32) (local $m1 f32) (local $m2 f32) (local $py i32) (local $d i32) (local $q i32) (local $i i32) (local $n i32) (local $riga i32)
    (local $forza f32) (local $colore f32) (local $dett f32) (local $grana f32) (local $kl f32) (local $kc f32) (local $v f32) (local $u f32) (local $z f32)
    (local.set $modo (i32.and (i32.shr_u (local.get $fmt) (i32.const 16)) (i32.const 255)))
    (local.set $alfa (i32.and (i32.shr_u (local.get $fmt) (i32.const 8)) (i32.const 1)))
    (local.set $col (i32.sub (local.get $ch) (local.get $alfa)))
    (if (i32.eqz (i32.or (i32.eq (local.get $col) (i32.const 1))
          (i32.and (i32.eq (local.get $col) (i32.const 3)) (i32.or (i32.eq (local.get $modo) (i32.const 3)) (i32.eq (local.get $modo) (i32.const 2))))))
      (then (return (i32.const 2))))
    (if (i32.or (i32.lt_s (local.get $w) (i32.const 21)) (i32.lt_s (local.get $h) (i32.const 21))) (then (return (i32.const 0))))
    (global.set $stile (call $trova_stile (local.get $p) (local.get $pl)))
    (local.set $v (call $pct (local.get $p) (local.get $pl) (i32.const @K_uniforma) (i32.const @L_uniforma) (i32.const @R_uniforma)))
    (local.set $forza (call $clamp (f32.add (f32.add (f32.mul (local.get $v) (f32.const 0.35)) (f32.mul (call $pct (local.get $p) (local.get $pl) (i32.const @K_difetti) (i32.const @L_difetti) (i32.const @R_difetti)) (f32.const 0.15))) (f32.mul (f32.sub (f32.const 1) (call $pct (local.get $p) (local.get $pl) (i32.const @K_pori) (i32.const @L_pori) (i32.const @R_pori))) (f32.const 0.6)))))
    (local.set $colore (call $clamp (f32.add (f32.mul (local.get $v) (f32.const 0.6)) (f32.mul (call $pct (local.get $p) (local.get $pl) (i32.const @K_rossori) (i32.const @L_rossori) (i32.const @R_rossori)) (f32.const 0.6)))))
    (local.set $dett (f32.const 0.5))
    (local.set $x0 (call $num (local.get $p) (local.get $pl) (i32.const @K_x) (i32.const @L_x)))
    (local.set $y0 (call $num (local.get $p) (local.get $pl) (i32.const @K_y) (i32.const @L_y)))
    ;; oltre 6 megapixel: 3x3 a passo doppio e colore calcolato un pixel si e uno no, per restare nei tempi
    (local.set $grande (i32.gt_u (i32.mul (call $num (local.get $p) (local.get $pl) (i32.const @K_canvasWidth) (i32.const @L_canvasWidth))
      (call $num (local.get $p) (local.get $pl) (i32.const @K_canvasHeight) (i32.const @L_canvasHeight))) (i32.const 6000000)))
    (global.set $lato (i32.sub (i32.const 5) (i32.shl (local.get $grande) (i32.const 1))))
    (global.set $meta (i32.sub (local.get $grande) (i32.const 2)))
    ;; soglie di somiglianza: crescono con la forza
    (local.set $v (f32.add (f32.const 0.01) (f32.mul (f32.const 0.1) (f32.mul (local.get $forza) (local.get $forza)))))
    (local.set $kl (f32.div (f32.const 1) (f32.mul (local.get $v) (local.get $v))))
    (local.set $v (f32.add (f32.const 0.02) (f32.mul (f32.const 0.12) (local.get $colore))))
    (local.set $kc (f32.div (f32.const 1) (f32.mul (local.get $v) (local.get $v))))
    (local.set $n (i32.mul (local.get $w) (local.get $h)))
    (local.set $d (i32.shl (local.get $n) (i32.const 2)))
    (local.set $riga (i32.shl (local.get $w) (i32.const 2)))
    (local.set $passo (i32.shl (local.get $ch) (i32.const 2)))
    ;; cinque piani: luminosita, due differenze di colore, guida, appoggio
    (local.set $i (memory.grow (i32.add (i32.shr_u (i32.mul (local.get $d) (i32.const 5)) (i32.const 16)) (i32.const 1))))
    (if (i32.eq (local.get $i) (i32.const -1)) (then (return (i32.const 3))))
    (local.set $py (i32.shl (local.get $i) (i32.const 16)))
    (local.set $q (local.get $buf))
    (local.set $i (i32.const 0))
    (loop $piani
      (local.set $modo (i32.add (local.get $py) (i32.shl (local.get $i) (i32.const 2))))
      (if (i32.eq (local.get $col) (i32.const 3))
        (then
          (local.set $v (f32.add (f32.add (f32.mul (f32.load (local.get $q)) (f32.const 0.299)) (f32.mul (f32.load offset=4 (local.get $q)) (f32.const 0.587))) (f32.mul (f32.load offset=8 (local.get $q)) (f32.const 0.114))))
          (f32.store (i32.add (local.get $modo) (local.get $d)) (f32.sub (f32.load (local.get $q)) (local.get $v)))
          (f32.store (i32.add (local.get $modo) (i32.shl (local.get $d) (i32.const 1))) (f32.sub (f32.load offset=8 (local.get $q)) (local.get $v))))
        (else (local.set $v (f32.load (local.get $q)))))
      (f32.store (local.get $modo) (local.get $v))
      (local.set $q (i32.add (local.get $q) (local.get $passo)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $piani (i32.lt_s (local.get $i) (local.get $n))))
    ;; guida: sfocatura 3x3 in due passate
    (local.set $i (local.get $w))
    (loop $orizz
      (local.set $modo (i32.add (local.get $py) (i32.shl (local.get $i) (i32.const 2))))
      (f32.store (i32.add (local.get $modo) (i32.shl (local.get $d) (i32.const 2))) (call $tre (local.get $modo) (i32.const 4)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $orizz (i32.lt_s (local.get $i) (i32.sub (local.get $n) (local.get $w)))))
    (local.set $i (local.get $w))
    (loop $vert
      (local.set $modo (i32.add (i32.add (local.get $py) (i32.shl (local.get $i) (i32.const 2))) (i32.shl (local.get $d) (i32.const 2))))
      (f32.store (i32.sub (local.get $modo) (local.get $d)) (call $tre (local.get $modo) (local.get $riga)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $vert (i32.lt_s (local.get $i) (i32.sub (local.get $n) (local.get $w)))))
    (local.set $y (i32.const 10))
    (loop $righe
      (local.set $x (i32.const 10))
      (local.set $vecchio (i32.const 1))
      (loop $pixel
        (local.set $i (i32.add (i32.mul (local.get $y) (local.get $w)) (local.get $x)))
        (local.set $q (i32.add (local.get $buf) (i32.mul (local.get $i) (local.get $passo))))
        (block $salta
          (if (i32.eqz (i32.and (i32.and (i32.add (local.get $x0) (local.get $x)) (i32.const 1)) (local.get $grande))) (then (local.set $vecchio (i32.const 1))))
          (if (local.get $alfa) (then (br_if $salta (f32.le (f32.load (i32.add (local.get $q) (i32.shl (local.get $col) (i32.const 2)))) (f32.const 0)))))
          (local.set $modo (i32.add (local.get $py) (i32.shl (local.get $i) (i32.const 2))))
          (call $raccogli (i32.add (local.get $modo) (i32.mul (local.get $d) (i32.const 3))) (local.get $modo) (local.get $modo) (i32.shl (i32.const 4) (local.get $grande)) (i32.shl (local.get $riga) (local.get $grande)) (local.get $kl))
          (local.set $v (f32.load (local.get $modo)))
          ;; quanto il colore somiglia a pelle: piu rosso e meno blu della luminosita, a ogni carnagione
          (local.set $grana (f32.const 1))
          (if (i32.eq (local.get $col) (i32.const 3)) (then
            (local.set $z (f32.add (local.get $v) (f32.const 0.02)))
            (local.set $grana (f32.mul
              (call $clamp (f32.mul (f32.sub (f32.div (f32.load (i32.add (local.get $modo) (local.get $d))) (local.get $z)) (f32.const 0.06)) (f32.const 12)))
              (call $clamp (f32.mul (f32.sub (f32.div (f32.sub (f32.const 0) (f32.load (i32.add (local.get $modo) (i32.shl (local.get $d) (i32.const 1))))) (local.get $z)) (f32.const 0.08)) (f32.const 12)))))))
          ;; pochi vicini simili = struttura: li torna il dettaglio
          (local.set $z (f32.mul (local.get $forza) (f32.sub (f32.const 1) (f32.mul (local.get $dett) (f32.sub (f32.const 1) (f32.div (global.get $sw) (f32.convert_i32_s (i32.mul (global.get $lato) (global.get $lato)))))))))
          (local.set $v (f32.add (local.get $v) (f32.mul (f32.mul (local.get $z) (local.get $grana)) (f32.sub (global.get $s1) (local.get $v)))))
          (if (i32.eq (local.get $col) (i32.const 3))
            (then
              (if (local.get $vecchio) (then
              (call $raccogli (i32.add (local.get $modo) (i32.mul (local.get $d) (i32.const 3))) (i32.add (local.get $modo) (local.get $d)) (i32.add (local.get $modo) (i32.shl (local.get $d) (i32.const 1))) (i32.shl (i32.const 16) (local.get $grande)) (i32.shl (local.get $riga) (i32.add (i32.const 2) (local.get $grande))) (local.get $kc))
              (local.set $m1 (global.get $s1)) (local.set $m2 (global.get $s2)) (local.set $vecchio (i32.const 0))))
              (local.set $u (f32.load (i32.add (local.get $modo) (local.get $d))))
              (local.set $u (f32.add (local.get $u) (f32.mul (f32.mul (local.get $colore) (local.get $grana)) (f32.sub (local.get $m1) (local.get $u)))))
              (local.set $z (f32.load (i32.add (local.get $modo) (i32.shl (local.get $d) (i32.const 1)))))
              (local.set $z (f32.add (local.get $z) (f32.mul (f32.mul (local.get $colore) (local.get $grana)) (f32.sub (local.get $m2) (local.get $z)))))
              (f32.store (local.get $q) (call $clamp (f32.add (local.get $v) (local.get $u))))
              (f32.store offset=8 (local.get $q) (call $clamp (f32.add (local.get $v) (local.get $z))))
              ;; verde: la somma pesata delle tre differenze e zero
              (f32.store offset=4 (local.get $q) (call $clamp (f32.sub (local.get $v) (f32.add (f32.mul (local.get $u) (f32.const 0.50936968)) (f32.mul (local.get $z) (f32.const 0.19420784)))))))
            (else (f32.store (local.get $q) (call $clamp (local.get $v))))))
        (local.set $x (i32.add (local.get $x) (i32.const 1)))
        (br_if $pixel (i32.lt_s (local.get $x) (i32.sub (local.get $w) (i32.const 10)))))
      (local.set $y (i32.add (local.get $y) (i32.const 1)))
      (br_if $righe (i32.lt_s (local.get $y) (i32.sub (local.get $h) (i32.const 10)))))
    (i32.const 0)))
