#!/usr/bin/env bash
# Turns the frames recorded by e2e/docs-films.spec.ts into the README's animations (docs/media/*.webp). Needs ffmpeg with libwebp.
set -euo pipefail
cd "$(dirname "$0")/.."
F=node_modules/.cache/films OUT=docs/media
mkdir -p "$OUT"
webp=(-c:v libwebp_anim -quality 80 -compression_level 5 -loop 0 -an)

# film <name> <first frame> <frames>: 30 fps recordings played at 20 fps, 480 px wide
film() { ffmpeg -v error -y -framerate 30 -start_number "$2" -i "$F/$1/%04d.jpg" -frames:v $(( $3 * 2 / 3 )) -vf "fps=20,scale=480:-1:flags=lanczos" "${webp[@]}" "$OUT/$1.webp"; }
film attract 100 140 &
film quiz 0 191 &
film match 0 254 &

# the eight places side by side, each on its own loop (45 frames at 15 fps)
inputs=() ; grid=""
for i in 0 1 2 3 4 5 6 7; do inputs+=(-framerate 15 -start_number $(( i * 45 )) -i "$F/places/%04d.jpg"); grid+="[$i:v]trim=end_frame=45,setpts=PTS-STARTPTS,scale=280:-2:flags=lanczos[c$i];"; done
ffmpeg -v error -y "${inputs[@]}" -filter_complex "${grid}[c0][c1][c2][c3][c4][c5][c6][c7]xstack=inputs=8:layout=0_0|w0_0|w0+w1_0|w0+w1+w2_0|0_h0|w0_h0|w0+w1_h0|w0+w1+w2_h0:shortest=1" "${webp[@]}" "$OUT/places.webp" &
wait
ls -la "$OUT"
