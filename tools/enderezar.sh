#!/bin/sh
# Endereza una foto con la misma función de la página: sh tools/enderezar.sh entrada.jpg salida.jpg "[[x,y],[x,y],[x,y],[x,y]]" [razon] [max]
# Esquinas en puntos de la foto: arriba izquierda, arriba derecha, abajo derecha, abajo izquierda.
node "$(dirname "$0")/enderezar.cjs" "$@"
