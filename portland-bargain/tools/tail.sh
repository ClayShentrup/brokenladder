#!/bin/bash
# reuse unchanged pieces 0, a and the first 1750 frames of b (0-333.333 s); render the rest; join
cd "$(dirname "$0")/.."; R=$PWD; DUR=$1
for s in "x 333.3333333333 393.3333333333" "y 393.3333333333 453.3333333333" "z 453.3333333333 $DUR"; do set -- $s; rm -rf out/w/$1; mkdir -p out/w/$1
  OUTDIR=$R/out/w/$1 node tools/render.cjs --from $2 --to $3 --out p.mp4 > out/w/$1/log 2>&1 & done; wait
cp out/w/x/captions.srt out/captions.srt; echo DONE
