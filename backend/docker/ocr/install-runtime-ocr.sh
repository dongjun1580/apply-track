#!/bin/sh
# Runtime-stage native libraries, inventory, and CLI presence checks.
# Does not download models or user captures.

set -eu

OCR_SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
# shellcheck disable=SC1091
. "$OCR_SCRIPT_DIR/common.sh"

ocr_load_manifest
ocr_require_var OCR_PREFIX
ocr_require_var OCR_BIN
ocr_require_var TESSDATA_DIR

export DEBIAN_FRONTEND=noninteractive

apt-get update
command -v apt-cache >/dev/null 2>&1 || ocr_die "apt-cache is required to resolve Leptonica runtime packages"

# Resolve the apt Leptonica runtime package from libleptonica-dev Depends.
# Do not hard-code an unverified soname/package version for Ubuntu 26.04.
apt-get install --no-install-recommends -y ca-certificates curl

LEPT_DEV_DEPENDS=$(apt-cache depends --no-recommends --no-suggests \
    --no-conflicts --no-breaks --no-replaces --no-enhances libleptonica-dev \
    | awk '/Depends:/{print $2}')
LEPT_RUNTIME_PKG=""
for pkg in $LEPT_DEV_DEPENDS; do
    case "$pkg" in
        libleptonica-dev|*-dev) ;;
        liblept*|libleptonica*)
            LEPT_RUNTIME_PKG="$pkg"
            break
            ;;
    esac
done
[ -n "$LEPT_RUNTIME_PKG" ] || ocr_die "could not resolve apt Leptonica runtime package from libleptonica-dev Depends: $LEPT_DEV_DEPENDS"

# PNG/JPEG support comes from apt Leptonica Depends. libgomp1 is the OpenMP runtime.
# libstdc++6 is the C++ runtime for the source-built CLI. Extra transitive packages
# required by apt Leptonica are accepted and recorded in the inventory.
apt-get install --no-install-recommends -y \
    curl \
    "$LEPT_RUNTIME_PKG" \
    libgomp1 \
    libstdc++6

if [ -d "$OCR_PREFIX/lib" ]; then
    echo "$OCR_PREFIX/lib" > /etc/ld.so.conf.d/applytrack-ocr.conf
    ldconfig
fi

[ -x "$OCR_BIN" ] || ocr_die "runtime CLI missing: $OCR_BIN"
[ -f "$TESSDATA_DIR/kor.traineddata" ] || ocr_die "runtime kor.traineddata missing"
[ -f "$TESSDATA_DIR/eng.traineddata" ] || ocr_die "runtime eng.traineddata missing"
[ -f "$OCR_PREFIX/share/licenses/tesseract-LICENSE" ] || ocr_die "runtime engine LICENSE missing"
[ -f "$OCR_PREFIX/share/licenses/tessdata_fast-LICENSE" ] || ocr_die "runtime model LICENSE missing"

MISSING=$(ldd "$OCR_BIN" | awk '/not found/{print}' || true)
if [ -n "$MISSING" ]; then
    echo "$MISSING" >&2
    ocr_die "runtime shared libraries missing; root must inspect ldd and apt packages"
fi

LEPT_SO=$(ldd "$OCR_BIN" | awk '/liblept/{print $3; exit}')
[ -n "$LEPT_SO" ] && [ -f "$LEPT_SO" ] || ocr_die "tesseract is not linked to Leptonica"
LEPT_MISSING=$(ldd "$LEPT_SO" | awk '/not found/{print}' || true)
if [ -n "$LEPT_MISSING" ]; then
    echo "$LEPT_MISSING" >&2
    ocr_die "Leptonica shared libraries missing; root must inspect ldd and apt packages"
fi
ldd "$LEPT_SO" | grep -E 'libpng' >/dev/null || ocr_die "Leptonica is not linked to libpng"
ldd "$LEPT_SO" | grep -E 'libjpeg' >/dev/null || ocr_die "Leptonica is not linked to libjpeg"

mkdir -p "$OCR_PREFIX/share/inventory"
INVENTORY="$OCR_PREFIX/share/inventory/ocr-runtime-inventory.txt"
{
    echo "generated_at_build=1"
    echo "note=package versions below are whatever apt installed in this image build; they were not predeclared"
    echo "ocr_bin=$OCR_BIN"
    echo "tessdata_dir=$TESSDATA_DIR"
    echo "omp_thread_limit=${OMP_THREAD_LIMIT-}"
    echo
    echo "== tesseract --version =="
    TESSDATA_PREFIX="$TESSDATA_DIR" "$OCR_BIN" --version
    echo
    echo "== tesseract --list-langs =="
    TESSDATA_PREFIX="$TESSDATA_DIR" "$OCR_BIN" --list-langs
    echo
    echo "== ldd $OCR_BIN =="
    ldd "$OCR_BIN"
    echo
    echo "== ldd $LEPT_SO =="
    ldd "$LEPT_SO"
    echo
    echo "== resolved leptonica runtime package =="
    echo "$LEPT_RUNTIME_PKG"
    echo
    echo "== dpkg OCR-related packages =="
    dpkg-query -W -f='${Package}\t${Version}\n' \
        curl "$LEPT_RUNTIME_PKG" libgomp1 libstdc++6 \
        2>/dev/null || true
    echo
    echo "== dpkg packages matching lept/png/jpeg/tiff/webp/gomp/tesseract =="
    dpkg-query -W -f='${Package}\t${Version}\n' | grep -E 'lept|png|jpeg|tiff|webp|openjp|gomp|tesseract|archive|gif' || true
} > "$INVENTORY"

TESSDATA_PREFIX="$TESSDATA_DIR" "$OCR_BIN" --version | grep -F 'tesseract' >/dev/null \
    || ocr_die "tesseract --version did not report tesseract"
TESSDATA_PREFIX="$TESSDATA_DIR" "$OCR_BIN" --list-langs | grep -Fx 'kor' >/dev/null \
    || ocr_die "kor language data not listed"
TESSDATA_PREFIX="$TESSDATA_DIR" "$OCR_BIN" --list-langs | grep -Fx 'eng' >/dev/null \
    || ocr_die "eng language data not listed"

apt-get clean
rm -rf /var/lib/apt/lists/*

echo "ocr-runtime: installed libraries and wrote $INVENTORY"
