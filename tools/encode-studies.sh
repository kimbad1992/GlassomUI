#!/usr/bin/env bash
# Encode only the page pixels recorded by record-studies.mjs. No overlays or audio.
set -euo pipefail
cd "${1:?Pass the record-studies.mjs output directory}"
check_frames() {
  local scene="$1" frames="$2" i path
  for (( i=0; i<frames; ++i )); do
    printf -v path '%s-frames/%04d.jpg' "$scene" "$i"
    [[ -s "$path" ]] || { echo "Missing $path" >&2; exit 1; }
  done
  [[ -s "$scene.json" && -s "$scene.png" ]] || { echo "Incomplete recording: $scene" >&2; exit 1; }
}
check_frames modules 150
check_frames gallery 150
check_frames scroll 200
check_frames web 250
check_frames home 125

run=(ffmpeg -hide_banner -loglevel error -nostdin -n -filter_threads 2 -filter_complex_threads 3)
input=(-threads 2 -framerate 25)
film=(-an -c:v libx264 -threads 4 -pix_fmt yuv420p -color_range tv -colorspace bt470bg -crf 16 -movflags +faststart)
frame='scale=iw:ih:in_range=pc:out_range=tv:out_color_matrix=bt601,format=yuv420p'
"${run[@]}" "${input[@]}" -i modules-frames/%04d.jpg "${input[@]}" -i gallery-frames/%04d.jpg \
  "${input[@]}" -i scroll-frames/%04d.jpg \
  -filter_complex "[0:v][1:v][2:v]concat=n=3:v=1:a=0,$frame[out]" -map '[out]' "${film[@]}" GlassomUI-Tactile.mp4
"${run[@]}" "${input[@]}" -i web-frames/%04d.jpg -vf "$frame" "${film[@]}" GlassomUI-Web.mp4
"${run[@]}" "${input[@]}" -i home-frames/%04d.jpg -vf "$frame" "${film[@]}" GlassomUI-Home.mp4

# README loops are smaller than the downloadable 25 fps films.
preview() {
  "${run[@]}" "${input[@]}" -i "$1-frames/%04d.jpg" \
    -vf "fps=$3,scale=$4:-2:flags=lanczos:in_range=pc:out_range=tv,format=yuv420p" \
    -an -c:v libwebp_anim -quality "$5" -compression_level 5 -loop 0 "$2.webp"
}
preview modules tactile-wave 25 832 83
preview gallery tactile-gallery 15 704 74
preview scroll tactile-scroll 12.5 640 73
preview web yeoul 12.5 704 78
preview home home-lab 12.5 576 78
