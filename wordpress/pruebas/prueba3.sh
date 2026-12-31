#!/bin/sh
# Prueba de la v0.3 (ajustes) con un Codection SIMULADO 1.5.2. Sin red ni TPV.
# Uso: sh prueba3.sh   (desde wordpress/pruebas, tras npm ci)
set -e
D=$(mktemp -d); A=$(cd "$(dirname "$0")" && pwd)
(cd "$A/codection-simulado" && zip -qr "$D/redsys-link-generator.zip" redsys-link-generator)
(cd "$A/.." && zip -qr "$D/ire3.zip" iberica-rambla-enlaces)
cp "$A/blueprint3.json" "$A/prueba3.php" "$A/prueba2-ajustes.php" "$A/prueba-caducado.php" "$D/"
NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npx wp-playground-cli run-blueprint \
  --blueprint="$D/blueprint3.json" --blueprint-may-read-adjacent-files --mount="$D:/lab" >/dev/null 2>&1
grep -v '^<\|^ ' "$D/resultado-3.txt"; echo ----; cat "$D/resultado-2.txt"; echo ----; cat "$D/resultado-caducado.txt"
