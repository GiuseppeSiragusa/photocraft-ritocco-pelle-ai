#!/bin/sh
# Ritocco pelle AI per PhotoCraft: installazione su macOS e Linux.
#   curl -fsSL https://raw.githubusercontent.com/GiuseppeSiragusa/photocraft-ritocco-pelle-ai/main/install.sh | sh
# Per rimuoverlo aggiungi in fondo:  -s -- --disinstalla
set -eu
REPO=GiuseppeSiragusa/photocraft-ritocco-pelle-ai
ferma() { echo "ERRORE: $1" >&2; exit 1; }
principale() {
  case "$(uname -s)" in Darwin) so=darwin; dati="$HOME/Library/Application Support/BN Intelligente" ;; Linux) so=linux; dati="${XDG_DATA_HOME:-$HOME/.local/share}/bn-intelligente" ;; *) ferma "sistema non previsto: $(uname -s)" ;; esac
  for c in curl tar; do command -v "$c" >/dev/null || ferma "serve il comando $c"; done
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  qui=$(dirname "$0")
  if [ -f "$qui/install.sh" ] && [ -f "$qui/plugin/installa.mjs" ]; then src=$qui; else
    echo "Scarico Ritocco pelle AI..."; mkdir "$tmp/src"; curl -fsSL "https://github.com/$REPO/archive/refs/heads/main.tar.gz" -o "$tmp/src.tgz"; tar -xzf "$tmp/src.tgz" -C "$tmp/src" --strip-components=1; src="$tmp/src"; fi
  va_bene() { [ -x "$1" ] && "$1" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>20||a===20&&b>=11?0:1)' 2>/dev/null; }
  nodo=$(command -v node || true); [ -z "${PELLE_NODE_PROPRIO:-}" ] || nodo=
  va_bene "$nodo" || nodo="$dati/node/node"
  if ! va_bene "$nodo"; then
    case "$(uname -m)" in x86_64|amd64) arch=x64 ;; arm64|aarch64) arch=arm64 ;; *) ferma "installa Node.js 20.11 o successivo e riprova" ;; esac
    echo "Scarico Node.js da nodejs.org (solo per questo programma)..."
    url=https://nodejs.org/dist/latest-v24.x; curl -fsSL "$url/SHASUMS256.txt" -o "$tmp/somme"
    file=$(awk '{print $2}' "$tmp/somme" | grep -E "^node-v[0-9.]+-$so-$arch\.tar\.gz$") || ferma "Node.js non disponibile per questo sistema"
    curl -fsSL "$url/$file" -o "$tmp/$file"; grep " $file\$" "$tmp/somme" > "$tmp/somma"
    (cd "$tmp" && if command -v sha256sum >/dev/null; then sha256sum -c somma; else shasum -a 256 -c somma; fi) >/dev/null || ferma "il file di Node.js scaricato non è integro"
    mkdir "$tmp/node"; tar -xzf "$tmp/$file" -C "$tmp/node" --strip-components=1; mkdir -p "$dati/node"; cp "$tmp/node/bin/node" "$dati/node/node"
    va_bene "$nodo" || ferma "Node.js non parte su questo sistema: installa Node.js 20.11 o successivo e riprova"
  fi
  PELLE_NODE="$nodo" "$nodo" "$src/plugin/installa.mjs" "$@" </dev/null
  case " $* " in *" --disinstalla "*) ls "$dati"/*/installazione.json >/dev/null 2>&1 || rm -rf "$dati/node" ;; esac # altri plug-in possono usarlo
}
principale "$@"
