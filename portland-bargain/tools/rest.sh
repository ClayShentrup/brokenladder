#!/bin/bash
# piece 0 (0-165 s) is unchanged by the last edits; render the rest and join
cd "$(dirname "$0")/.."; R=$PWD; DUR=$1
for s in "a 165 275" "b 275 385" "c 385 $DUR"; do set -- $s; rm -rf out/w/$1; mkdir -p out/w/$1
  OUTDIR=$R/out/w/$1 node tools/render.cjs --from $2 --to $3 --out p.mp4 > out/w/$1/log 2>&1 & done; wait
while pgrep -f -- "--from 0 --to 165" > /dev/null; do sleep 3; done
cp out/w/a/captions.srt out/captions.srt
for i in 0 a b c; do echo "file 'w/$i/p.mp4'"; done > out/list.txt
G=$(grep -o 'gain [-0-9.]*' out/w/a/log | cut -d' ' -f2)
ffmpeg -v error -y -f concat -safe 0 -i out/list.txt -i out/w/a/mix.wav -map 0:v -map 1:a -c:v copy -af "volume=${G}dB,alimiter=limit=0.79:attack=5:release=60:level=disabled" -ar 48000 -c:a aac -b:a 192k -movflags +faststart out/portland-bargain.mp4
for i in 0 a b c; do ffprobe -v error -select_streams v -count_packets -show_entries stream=nb_read_packets -of csv=p=0 out/w/$i/p.mp4; done
ffprobe -v error -show_entries stream=codec_type,start_time,duration,nb_frames -of csv=p=0 out/portland-bargain.mp4; echo DONE
