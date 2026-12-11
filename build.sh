#!/bin/bash
set -e
cd "$(dirname "$0")"
OUT=${OUT:-pine18.html}
IMG=src/img
OPT=src/img-opt

# 图片优先用 src/img-opt 里的 WebP（tools/optimize-images.sh 生成），没有就退回原图。
# pick 输出 "路径|mime"，内联时 mime 跟着文件走，不会写错。
pick() {
  local f="$1" b w
  b=$(basename "$f"); w="$OPT/${b%.*}.webp"
  if [ -f "$w" ]; then echo "$w|image/webp"
  elif [ "${f##*.}" = "png" ]; then echo "$f|image/png"
  else echo "$f|image/jpeg"; fi
}
inline() {
  local r; r=$(pick "$1")
  printf 'url(data:%s;base64,%s)' "${r##*|}" "$(base64 < "${r%%|*}" | tr -d '\n')"
}

{
  echo '<!DOCTYPE html>'
  echo '<html lang="zh-CN">'
  echo '<head>'
  echo '<meta charset="utf-8">'
  echo '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">'
  echo '<meta name="theme-color" content="#e9e6df">'
  echo '<meta property="og:title" content="菠萝18 · 反网络暴力互动体验">'
  echo '<meta name="twitter:title" content="菠萝18 · 反网络暴力互动体验">'
  echo '<meta property="og:description" content="一个关于网络暴力的互动叙事体验。">'
  echo '<title>菠萝18 · 反网络暴力互动体验</title>'
  echo '<style>'
  cat src/style.css
  for f in "$IMG"/scene-*.jpg; do
    k=$(basename "$f" .jpg); k=${k#scene-}
    printf '.scene[data-k="%s"]{background-image:%s}\n' "$k" "$(inline "$f")"
  done
  printf '#title{background-image:%s}\n' "$(inline "$IMG/cover.jpg")"
  printf '.ill .ph{background-image:%s}\n' "$(inline "$IMG/canteen.jpg")"
  for f in "$IMG"/ev-*.jpg; do
    k=$(basename "$f" .jpg); k=${k#ev-}
    # 视频封面用的是 vid-f1/f2/f3 三帧，这张底图没有任何地方引用，不内联
    if [ "$k" = "videocover" ]; then continue; fi
    printf '.ill .ev-%s{background-image:%s}\n' "$k" "$(inline "$f")"
  done
  for f in "$IMG"/ic-*.png; do
    k=$(basename "$f" .png); k=${k#ic-}
    printf '.ico.ic-%s{background-image:%s}\n' "$k" "$(inline "$f")"
  done
  printf '#rec.breathe{background-image:%s}\n' "$(inline "$IMG/ill-breathe.jpg")"
  printf '#rec.evidence{background-image:%s}\n' "$(inline "$IMG/evidence-preserve.jpg")"
  for f in "$IMG"/vid-*.jpg; do
    k=$(basename "$f" .jpg); k=${k#vid-}
    printf '.vp .fr-%s{background-image:%s}\n' "$k" "$(inline "$f")"
  done
  for f in "$IMG"/day*.jpg; do
    k=$(basename "$f" .jpg); k=${k#day}
    printf '#daycard[data-day="%s"]{background-image:%s}\n' "$k" "$(inline "$f")"
  done
  echo '</style>'
  echo '</head>'
  echo '<body>'
  cat src/body.html
  echo '<script>'
  node tools/inline-media.js
  cat src/core.js src/art.js src/data.js src/scenes.js src/apps.js src/story_a.js src/story_b.js
  echo '</script>'
  echo '</body>'
  echo '</html>'
} > "$OUT"
echo "built $OUT ($(wc -c < "$OUT") bytes)"
