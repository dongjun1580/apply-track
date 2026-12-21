#!/bin/sh
# Builder-stage OCR compile. Uses apt Leptonica; does not build Leptonica from source.

set -eu

OCR_SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
# shellcheck disable=SC1091
. "$OCR_SCRIPT_DIR/common.sh"

ocr_load_manifest
ocr_require_var TESSERACT_COMMIT
ocr_require_var OCR_PREFIX
ocr_require_var TESSDATA_DIR

WORKDIR_OCR=${OCR_BUILD_DIR:-/tmp/applytrack-ocr-build}
DOWNLOAD_DIR="$WORKDIR_OCR/downloads"
SRC_PARENT="$WORKDIR_OCR/src"
CMAKE_BUILD_DIR="$WORKDIR_OCR/cmake"

export DEBIAN_FRONTEND=noninteractive

apt-get update
# Package versions are intentionally unpinned: Ubuntu 26.04 resolute names/versions
# were not queried in this implementation session. Root must record actual versions
# from the built image inventory.
apt-get install --no-install-recommends -y \
    ca-certificates \
    curl \
    cmake \
    g++ \
    make \
    pkg-config \
    libleptonica-dev \
    libpng-dev \
    libjpeg-dev \
    zlib1g-dev

"$OCR_SCRIPT_DIR/fetch-verified.sh" "$DOWNLOAD_DIR"

mkdir -p "$SRC_PARENT" "$CMAKE_BUILD_DIR" "$OCR_PREFIX" "$TESSDATA_DIR" \
    "$OCR_PREFIX/share/licenses" "$OCR_PREFIX/share/inventory"

# Extract only after SHA-256 verification.
tar -xzf "$DOWNLOAD_DIR/tesseract-src.tar.gz" -C "$SRC_PARENT"
SRC_DIR="$SRC_PARENT/tesseract-$TESSERACT_COMMIT"
if [ ! -d "$SRC_DIR" ]; then
    SRC_DIR=$(find "$SRC_PARENT" -mindepth 1 -maxdepth 1 -type d | head -n 1)
fi
[ -n "$SRC_DIR" ] && [ -d "$SRC_DIR" ] || ocr_die "extracted source directory missing under $SRC_PARENT"
[ -f "$SRC_DIR/CMakeLists.txt" ] || ocr_die "CMakeLists.txt missing in pinned source"

# Training tools stay off. CURL is disabled so the runtime CLI cannot download models.
# DISABLE_ARCHIVE/OPENMP option names are expected from Tesseract 5.x CMake; if the
# pinned tree rejects an option, the build must fail for root debug rather than guess.
cmake -S "$SRC_DIR" -B "$CMAKE_BUILD_DIR" \
    -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_INSTALL_PREFIX="$OCR_PREFIX" \
    -DCMAKE_INSTALL_RPATH="$OCR_PREFIX/lib" \
    -DCMAKE_BUILD_WITH_INSTALL_RPATH=ON \
    -DBUILD_TRAINING_TOOLS=OFF \
    -DBUILD_TESTS=OFF \
    -DDISABLE_CURL=ON \
    -DDISABLE_ARCHIVE=ON

cmake --build "$CMAKE_BUILD_DIR" --parallel 2
cmake --install "$CMAKE_BUILD_DIR"

# Runtime needs CLI/shared objects/data, not development headers or static archives.
rm -rf "$OCR_PREFIX/include" "$OCR_PREFIX/lib/cmake" "$OCR_PREFIX/lib/pkgconfig"
find "$OCR_PREFIX/lib" -type f -name '*.a' -delete

[ -x "$OCR_PREFIX/bin/tesseract" ] || ocr_die "installed CLI missing: $OCR_PREFIX/bin/tesseract"

cp "$DOWNLOAD_DIR/kor.traineddata" "$TESSDATA_DIR/kor.traineddata"
cp "$DOWNLOAD_DIR/eng.traineddata" "$TESSDATA_DIR/eng.traineddata"
cp "$DOWNLOAD_DIR/tesseract-LICENSE" "$OCR_PREFIX/share/licenses/tesseract-LICENSE"
cp "$DOWNLOAD_DIR/tessdata-LICENSE" "$OCR_PREFIX/share/licenses/tessdata_fast-LICENSE"

# Installed cmake configs may land next to tessdata; keep only kor/eng traineddata.
find "$TESSDATA_DIR" -maxdepth 1 -type f -name '*.traineddata' \
    ! -name 'kor.traineddata' ! -name 'eng.traineddata' -delete

[ -f "$TESSDATA_DIR/kor.traineddata" ] || ocr_die "kor.traineddata not installed"
[ -f "$TESSDATA_DIR/eng.traineddata" ] || ocr_die "eng.traineddata not installed"
[ -f "$OCR_PREFIX/share/licenses/tesseract-LICENSE" ] || ocr_die "engine LICENSE missing"
[ -f "$OCR_PREFIX/share/licenses/tessdata_fast-LICENSE" ] || ocr_die "model LICENSE missing"

# Drop builder leftovers that must not be copied as runtime inputs.
rm -rf "$WORKDIR_OCR"
apt-get clean
rm -rf /var/lib/apt/lists/*

echo "ocr-build: builder install complete at $OCR_PREFIX"
