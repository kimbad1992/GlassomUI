#!/usr/bin/env bash
# Assemble a fresh set of branch previews separately from the unscaled recordings.
# Arguments: FRAME_ROOT EMPTY_OUTPUT [ANDROID_CAPTURE_DIR]
set -euo pipefail
frames="${1:?Pass the frame root}"
output="${2:?Pass a fresh output directory}"
media="$output/media"
skill="$output/skills/glassomui/references/images"
mkdir -p "$output"
mkdir "$media"
mkdir -p "$skill" "$media/films"
run=(ffmpeg -hide_banner -loglevel error -nostdin -n -filter_threads 2 -threads 2)
still() {
  "${run[@]}" -i "$frames/$1.png" -frames:v 1 -c:v libwebp -quality 93 -compression_level 6 "$2.webp"
}
for name in desktop grid home showcase slider today; do
  still "photos/$name" "$skill/$name"
done
still forms/prism "$skill/prism"
still studies/modules "$skill/tactile"
still studies/scroll "$skill/tactile-scroll"
still studies/gallery "$skill/tactile-gallery"
cp "$frames/compare/styles.webp" "$skill/"
for name in alpine-light skyline-light; do still "compare/$name" "$media/$name"; done
for name in forest-dark forest-light slider-idle; do still "photos/$name" "$media/$name"; done
for name in city mountain forest; do still "gallery-photos/$name-393" "$media/photo-$name"; done
still gallery-photos/city-1440 "$media/photo-city-desktop"
still studies/home "$media/home"
still studies/web "$media/web"
cp "$frames/compare"/{catalog,catalog-dew,catalog-tactile,catalog-sheet,styles-forest,styles-sheet,glass-styles,shapes}.webp "$media/"
cp "$frames/gallery/city.webp" "$frames/scenery"/{skyline,slider}.webp "$media/"
cp "$frames/studies"/{tactile-gallery,tactile-scroll,tactile-wave,home-lab,yeoul}.webp "$media/"
if [[ -n "${3:-}" ]]; then
  for style in prism dew tactile; do
    "${run[@]}" -i "$3/$style-android.png" -vf 'scale=640:-2:flags=lanczos' -frames:v 1 \
      -c:v libwebp -quality 91 -compression_level 6 "$media/android-$style.webp"
  done
fi
# Keep the original aspect ratio and frame cadence. Only the branch copies are scaled.
film() {
  "${run[@]}" -i "$frames/$1/$2.mp4" -vf "scale=$3:-2:flags=lanczos,format=yuv420p" \
    -an -c:v libx264 -threads 4 -preset slow -crf 20 -color_range tv -colorspace bt470bg \
    -movflags +faststart "$media/films/$2.mp4"
}
film studies GlassomUI-Tactile 1120
film studies GlassomUI-Home 768
film studies GlassomUI-Web 1024
film compare GlassomUI-Styles 1200
film compare GlassomUI-Prism 1280
film compare GlassomUI-Catalog 1008
film scenery GlassomUI 1024
film gallery STILL 960
