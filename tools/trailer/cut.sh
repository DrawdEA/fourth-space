#!/bin/sh
# cut.sh FRAMES_DIR MUSIC OUT.mp4 [FPS] : join the shots in story order, lay the music under them, fade in and out
set -e
d=$1; music=$2; out=$3; fps=${4:-60}; list=$d/list.txt; : > $list; n=0
for s in s1 s2 s3 s4a s4b s4c s4d s5 s6 s7 s8 s9; do for f in $d/$s/f*.jpg; do echo "file '$f'" >> $list; n=$((n+1)); done; done
dur=$(echo "scale=4; $n / $fps" | bc); fo=$(echo "scale=4; $dur - 1.3" | bc); ao=$(echo "scale=4; $dur - 3.2" | bc)
echo "$n frames, $dur s"
ffmpeg -hide_banner -loglevel error -y -r $fps -f concat -safe 0 -i $list -ss 0.118 -i $music \
  -filter_complex "[0:v]fade=t=in:st=0:d=0.7,fade=t=out:st=$fo:d=1.3,scale=1920:1080:out_color_matrix=bt709:out_range=tv,format=yuv420p[v];[1:a]atrim=0:$dur,asetpts=PTS-STARTPTS,loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.01,afade=t=out:st=$ao:d=3.2,aresample=48000[a]" \
  -map "[v]" -map "[a]" -r $fps -c:v libx264 -preset slow -crf 17 -profile:v high -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 192k -movflags +faststart -t $dur $out
ffprobe -hide_banner -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate -of compact $out
