#!/bin/bash
# 把 src/img 的原图压成 WebP 放进 src/img-opt/，build.sh 会优先使用它们。
# 原图不动：想回到原图，删掉 src/img-opt 再跑 build.sh 即可。
# 质量可用环境变量覆盖：Q=82（插画） QI=90（图标）
set -e
cd "$(dirname "$0")/.."
SRC=src/img
OUT=src/img-opt
Q=${Q:-82}
QI=${QI:-90}
command -v cwebp >/dev/null || { echo "需要 cwebp（brew install webp）"; exit 1; }
mkdir -p "$OUT"
rm -f "$OUT"/*.webp

before=0; after=0
for f in "$SRC"/*.jpg; do
  [ -e "$f" ] || continue
  b=$(basename "$f" .jpg)
  # -sharp_yuv：线条和色块边缘更干净，插画这类平涂图收益明显
  cwebp -quiet -q "$Q" -m 6 -sharp_yuv "$f" -o "$OUT/$b.webp"
done
for f in "$SRC"/*.png; do
  [ -e "$f" ] || continue
  b=$(basename "$f" .png)
  # 图标带透明圆角：-exact 保留透明区下的 RGB，避免边缘发黑
  cwebp -quiet -q "$QI" -alpha_q 100 -exact -m 6 "$f" -o "$OUT/$b.webp"
done

printf '%-26s %10s %10s %8s\n' 文件 原图 压缩后 比例
for f in "$OUT"/*.webp; do
  b=$(basename "$f" .webp)
  o="$SRC/$b.jpg"; [ -f "$o" ] || o="$SRC/$b.png"
  s1=$(wc -c < "$o"); s2=$(wc -c < "$f")
  before=$((before + s1)); after=$((after + s2))
  printf '%-26s %10s %10s %7s%%\n' "$b" "$s1" "$s2" "$((s2 * 100 / s1))"
done
echo "----"
printf '%-26s %10s %10s %7s%%\n' 合计 "$before" "$after" "$((after * 100 / before))"
