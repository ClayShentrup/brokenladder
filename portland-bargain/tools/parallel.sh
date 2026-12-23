#!/bin/bash
# full render: 3 pieces at once (each with its own out dir), then join and mux the mix
cd "$(dirname "$0")/.."; R=$PWD
DUR=$(OUTDIR=$R/out node tools/render.cjs --stills 0 2>/dev/null | grep -o 'duration [0-9.]*' | cut -d' ' -f2)
rm -rf out/w; for i in 0 1 2; do mkdir -p out/w/$i
  OUTDIR=$R/out/w/$i node tools/render.cjs --from $((i*120)) --to $([ $i = 2 ] && echo $DUR || echo $(((i+1)*120))) --out p.mp4 > out/w/$i/log 2>&1 & done; wait
cp out/w/0/captions.srt out/captions.srt
for i in 0 1 2; do echo "file 'w/$i/p.mp4'"; done > out/list.txt
G=$(grep -o 'gain [-0-9.]*' out/w/0/log | cut -d' ' -f2)
ffmpeg -v error -y -f concat -safe 0 -i out/list.txt -i out/w/0/mix.wav -map 0:v -map 1:a -c:v copy -af "volume=${G}dB,alimiter=limit=0.79:attack=5:release=60:level=disabled" -ar 48000 -c:a aac -b:a 192k -movflags +faststart out/portland-bargain.mp4
ffprobe -v error -show_entries stream=codec_type,duration,nb_frames -of csv=p=0 out/portland-bargain.mp4; echo DONE
