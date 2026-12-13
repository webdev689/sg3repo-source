#!/usr/bin/env bash
# Installs Google's flatc, the FlatBuffers compiler the messages are made with, at the one pinned version, and refuses
# the download unless its checksum matches. `cargo xtask schema` runs it on its first use on a machine and reads the
# version from here; the flatbuffers crate and the page's npm runtime are pinned to the same version.
# shortcut: Linux x86-64 only (CI and cloud sessions); add the Mac and Windows zips and their checksums for those.
# Usage: bash tools/install-flatc.sh <folder>
set -euo pipefail
VERSION=25.9.23
SHA256=d66be9ad0ae21a6388683552191c84f6728b46436dd5a49dc693ef679987c2df
target=${1:?the folder to install flatc into}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# GitHub's release downloads fail now and then for a moment; the checksum below still refuses anything else.
curl -sSLf --retry 4 --retry-all-errors --retry-delay 3 -o "$work/flatc.zip" \
  "https://github.com/google/flatbuffers/releases/download/v$VERSION/Linux.flatc.binary.clang++-18.zip"
echo "$SHA256  $work/flatc.zip" | sha256sum -c --quiet -
mkdir -p "$target"
unzip -q -o "$work/flatc.zip" flatc -d "$target"
chmod +x "$target/flatc"
