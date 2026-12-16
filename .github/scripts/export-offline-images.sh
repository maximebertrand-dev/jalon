#!/usr/bin/env bash
# Export the Jalon image of a release as one gzipped archive per architecture, for air-gapped installs.
# Usage: export-offline-images.sh <image> <version>   (writes jalon-image-<version>-<arch>.tar.gz)
set -euo pipefail

image=$1
version=$2

for arch in amd64 arm64; do
  out="jalon-image-$version-$arch.tar.gz"
  docker pull --platform "linux/$arch" "$image:$version"
  # The tag points to a multi-arch index: name the platform, or the daemon looks for content it never pulled.
  docker save --platform "linux/$arch" "$image:$version" | gzip -9 > "$out"
  docker rmi "$image:$version"

  # Never publish an archive that cannot be loaded: it must be a valid gzip holding an image manifest.
  gzip -t "$out"
  tar -tzf "$out" | grep -qx 'manifest.json' || { echo "::error::$out holds no image manifest"; exit 1; }
  echo "$out: $(du -h "$out" | cut -f1)"
done
