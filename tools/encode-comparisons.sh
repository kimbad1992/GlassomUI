#!/usr/bin/env bash
# The three example pages are recorded in tools/record.mjs. Labels sit outside the app.
set -euo pipefail
cd "${1:?Pass the record.mjs output directory}"
# Require every frame before creating any public file.
check_frames() {
  local scene="$1" frames="$2" i
  for (( i=0; i<frames; ++i ));do
    printf -v name '%s-frames/%04d.jpg' "$scene" "$i"
    [[ -s "$name" ]] || { echo "Missing $name" >&2; exit 1; }
  done
}
for n in pane pill disk;do check_frames "$n" 300;done
for n in prism dew tactile;do check_frames "$n" 250;done
check_frames catalog 312
run=(ffmpeg -hide_banner -loglevel error -nostdin -n -filter_threads 2 -filter_complex_threads 3)
input=(-threads 2 -framerate 25)
film=(-an -c:v libx264 -threads 4 -pix_fmt yuv420p -color_range tv -colorspace bt470bg -crf 15 -movflags +faststart)
# Convert full-range screenshots before overlay. A pixel format alone can
# leave JPEG levels unconverted in an H.264 stream played as limited range.
levels='in_range=pc:out_range=tv:out_color_matrix=bt601,format=yuv420p'
frame="scale=iw:ih:${levels}"
pane="scale=600:570:flags=lanczos:${levels}"
loop=(-an -c:v libwebp_anim -quality 84 -compression_level 5 -loop 0)
"${run[@]}" "${input[@]}" -loop 1 -i styles-frame.png \
  "${input[@]}" -i prism-frames/%04d.jpg "${input[@]}" -i dew-frames/%04d.jpg "${input[@]}" -i tactile-frames/%04d.jpg \
  -filter_complex "[0:v]$frame[h];[1:v]$frame[p];[2:v]$frame[d];[3:v]$frame[t];[h][p]overlay=30:106:shortest=1[a];[a][d]overlay=660:106:shortest=1[b];[b][t]overlay=1290:106:shortest=1[out]" \
  -map '[out]' -frames:v 250 "${film[@]}" GlassomUI-Styles.mp4
"${run[@]}" "${input[@]}" -loop 1 -t 6 -i split-on.png "${input[@]}" -loop 1 -t 6 -i split-off.png \
  "${input[@]}" -i pane-frames/%04d.jpg "${input[@]}" -i pill-frames/%04d.jpg "${input[@]}" -i disk-frames/%04d.jpg \
  -filter_complex "[0:v][1:v]concat=n=2:v=1:a=0,$frame[h];[2:v]$pane[p];[3:v]$pane[q];[4:v]$pane[r];[h][p]overlay=30:96:shortest=1[l];[l][q]overlay=660:96:shortest=1[m];[m][r]overlay=1290:96:shortest=1[out]" \
  -map '[out]' -frames:v 300 "${film[@]}" GlassomUI-Prism.mp4
"${run[@]}" "${input[@]}" -i catalog-frames/%04d.jpg -vf "$frame" "${film[@]}" GlassomUI-Catalog.mp4
# The README crops are the original controls and their labels, sampled at 25 fps.
"${run[@]}" -threads 2 -i GlassomUI-Styles.mp4 -t 5 \
  -filter_complex '[0:v]split=2[a][b];[a]crop=1920:106:0:0[top];[b]crop=1920:384:0:370[body];[top][body]vstack,scale=1120:-2:flags=lanczos,format=yuv420p[out]' \
  -map '[out]' "${loop[@]}" glass-styles.webp
"${run[@]}" -threads 2 -i GlassomUI-Prism.mp4 -t 6 -vf 'scale=960:-2:flags=lanczos,format=yuv420p' "${loop[@]}" shapes.webp
for name in styles styles-forest styles-sheet; do
  "${run[@]}" -i "$name.png" -frames:v 1 -c:v libwebp -quality 94 -compression_level 6 "$name.webp"
done
# Keep the original 1440×926 Catalog previews at their existing resolution.
for name in catalog catalog-dew catalog-tactile catalog-sheet; do
  "${run[@]}" -i "$name.png" -vf 'scale=1440:-2:flags=lanczos' -frames:v 1 \
    -c:v libwebp -quality 94 -compression_level 6 "$name.webp"
done
