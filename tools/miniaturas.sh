#!/bin/sh
# Miniaturas de 480 puntos para las listas (macOS: sips). Solo hace las que faltan.
cd "$(dirname "$0")/../fuentes/fotos" && mkdir -p mini
for f in foto-*.jpg foto-*.png; do [ -f "$f" ] || continue; o="mini/${f%.*}.jpg"; [ -f "$o" ] || sips -s format jpeg -s formatOptions 78 -Z 480 "$f" --out "$o" >/dev/null; done
ls mini | wc -l
