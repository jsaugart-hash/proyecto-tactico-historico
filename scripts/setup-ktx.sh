#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

version=4.4.2
case "$(uname -s)/$(uname -m)" in
  Linux/x86_64)
    arch=x86_64
    digest=a8781bad05f9624edbf910b7f258cd0a4ba7d3e63b49ecc0a0ab440bf6a0a245
    ;;
  Linux/aarch64)
    arch=arm64
    digest=60382e7b842177b8048bd58ccdc770383f8ef65b94452a25d3afdb55f2405c5a
    ;;
  *)
    echo 'La instalación de KTX para este proyecto requiere Codex Cloud en Linux x86_64 o arm64.' >&2
    exit 1
    ;;
esac

tools="$PWD/.cloud/tools"
package="KTX-Software-$version-Linux-$arch"
if [[ ! -x "$tools/$package/bin/toktx" ]]; then
  mkdir -p "$tools"
  archive="$tools/$package.tar.bz2"
  if [[ ! -f "$archive" ]]; then
    temporary="$(mktemp -d "$tools/.ktx.XXXXXX")"
    trap 'rm -rf "$temporary"' EXIT
    curl -fsSL --retry 2 -o "$temporary/$package.tar.bz2" \
      "https://github.com/KhronosGroup/KTX-Software/releases/download/v$version/$package.tar.bz2"
    printf '%s  %s\n' "$digest" "$temporary/$package.tar.bz2" | sha256sum --check --status
    mv "$temporary/$package.tar.bz2" "$archive"
  fi
  printf '%s  %s\n' "$digest" "$archive" | sha256sum --check --status
  tar -xjf "$archive" -C "$tools"
fi
"$tools/$package/bin/toktx" --version >&2
printf '%s\n' "$tools/$package/bin"
