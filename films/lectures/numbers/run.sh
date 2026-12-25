#!/bin/sh
# Everything that build.py needs, one after the other. This takes long: run single lines when only one lecture changes.
cd "$(dirname "$0")"; set -e
# The first six lectures. Later scripts add to the files of earlier ones.
for s in vcsel dipoles dipoles2 grating wide free slab solar; do bun gen-$s.ts; done
bun gen-tpl.ts; bun gen-tpl2.ts fem; bun gen-tpl3.ts; bun gen-solar2.ts meta; bun gen-fix.ts; bun gen-fix2.ts; bun gen-fix3.ts; bun gen-cone.ts
# The lectures about papers
bun gen-p1.ts; bun gen-p3.ts; bun gen-p4.ts; bun gen-p6.ts; bun gen-p7.ts; bun gen-p8.ts
for i in 1 2 3 4 5 6; do bun gen-p9.ts $i; done; bun gen-p9.ts
bun gen-p10.ts
for i in 1 2 3 4; do bun gen-p11.ts $i; done; bun gen-p11.ts
for i in 1 2 3 4 5 6 7; do bun gen-p12.ts $i; done; bun gen-p12.ts
bun gen-p13.ts; bun gen-p14.ts
for i in 1 2 3 4 5 6; do bun gen-p15.ts $i; done; bun gen-p15.ts
bun gen-p16.ts
bun gen-p2.ts normal 5 7.5 10 12.5 15 17.5 20; bun gen-p2.ts normal 22.5 25 27.5 30 32 33 34; bun gen-p2.ts normal 35 36 38 38.5 39 40 41; bun gen-p2.ts normal 42.5 45 47.5 50 52.5 55 60
bun gen-p5.ts air 15 616.85 2.5 7 4.6; bun gen-p5.ts air 32.5 695.8 2.5 6 4.3; bun gen-p5.ts air 47.5 754.9 2.5 6 3.5
bun gen-p5.ts wide 10 614.35 5 6 4.85; bun gen-p5.ts wide 20 662.85 5 1 4.85; bun gen-p5.ts wide 30 709.65 2 2 4.5; bun gen-p5.ts wide 40 752.73 5 1 4; bun gen-p5.ts wide 45 772.32 5 2 3.7
# The lectures about the methods
for p in metal rods sweep fdtd sine round even beam 'discs normal' 'discs li' 'discs laurent'; do bun m-gen.ts $p; done
for p in fields fdfd fdtd; do bun m-gen2.ts $p; done
bun m-ex.ts; bun m-scat.ts; bun m-li24.ts; bun gen-even2.ts
python3 build.py
