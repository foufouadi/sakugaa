(module
  ;; Code source du petit programme de lib/dot.ts. Après un changement, copier là-bas le résultat de :
  ;; npx --package wabt wat2wasm lib/dot.wat --output=/tmp/dot.wasm && base64 -w0 /tmp/dot.wasm
  (memory (export "memory") 1)
  ;; Somme des produits de deux rectangles de nombres : « width » octets par ligne, multiple de 16, puis « skip » octets jusqu'à la suivante.
  (func (export "dot") (param $a i32) (param $b i32) (param $width i32) (param $height i32) (param $skip i32) (result f32)
    (local $s0 v128) (local $s1 v128) (local $s2 v128) (local $s3 v128) (local $end i32) (local $last i32)
    (loop $rows
      (local.set $end (i32.add (local.get $a) (local.get $width)))
      (local.set $last (i32.sub (local.get $end) (i32.const 64)))
      (block $done
        (loop $four
          (br_if $done (i32.gt_u (local.get $a) (local.get $last)))
          (local.set $s0 (f32x4.add (local.get $s0) (f32x4.mul (v128.load (local.get $a)) (v128.load (local.get $b)))))
          (local.set $s1 (f32x4.add (local.get $s1) (f32x4.mul (v128.load offset=16 (local.get $a)) (v128.load offset=16 (local.get $b)))))
          (local.set $s2 (f32x4.add (local.get $s2) (f32x4.mul (v128.load offset=32 (local.get $a)) (v128.load offset=32 (local.get $b)))))
          (local.set $s3 (f32x4.add (local.get $s3) (f32x4.mul (v128.load offset=48 (local.get $a)) (v128.load offset=48 (local.get $b)))))
          (local.set $a (i32.add (local.get $a) (i32.const 64)))
          (local.set $b (i32.add (local.get $b) (i32.const 64)))
          (br $four)))
      (block $ended
        (loop $one
          (br_if $ended (i32.ge_u (local.get $a) (local.get $end)))
          (local.set $s0 (f32x4.add (local.get $s0) (f32x4.mul (v128.load (local.get $a)) (v128.load (local.get $b)))))
          (local.set $a (i32.add (local.get $a) (i32.const 16)))
          (local.set $b (i32.add (local.get $b) (i32.const 16)))
          (br $one)))
      (local.set $a (i32.add (local.get $a) (local.get $skip)))
      (local.set $b (i32.add (local.get $b) (local.get $skip)))
      (br_if $rows (local.tee $height (i32.sub (local.get $height) (i32.const 1)))))
    (local.set $s0 (f32x4.add (f32x4.add (local.get $s0) (local.get $s1)) (f32x4.add (local.get $s2) (local.get $s3))))
    (f32.add
      (f32.add (f32x4.extract_lane 0 (local.get $s0)) (f32x4.extract_lane 1 (local.get $s0)))
      (f32.add (f32x4.extract_lane 2 (local.get $s0)) (f32x4.extract_lane 3 (local.get $s0))))))
