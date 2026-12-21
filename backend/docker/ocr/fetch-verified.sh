#!/bin/sh
# Download pinned OCR artifacts and verify SHA-256 before any extract/build.

set -eu

OCR_SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
# shellcheck disable=SC1091
. "$OCR_SCRIPT_DIR/common.sh"

ocr_load_manifest
command -v curl >/dev/null 2>&1 || ocr_die "curl is required to download pinned artifacts"
command -v sha256sum >/dev/null 2>&1 || ocr_die "sha256sum is required to verify pinned artifacts"

ocr_require_var TESSERACT_SOURCE_URL
ocr_require_var TESSERACT_LICENSE_URL
ocr_require_var KOR_TRAINEDDATA_URL
ocr_require_var ENG_TRAINEDDATA_URL
ocr_require_var TESSDATA_LICENSE_URL
ocr_require_sha256 TESSERACT_SOURCE_SHA256
ocr_require_sha256 TESSERACT_LICENSE_SHA256
ocr_require_sha256 KOR_TRAINEDDATA_SHA256
ocr_require_sha256 ENG_TRAINEDDATA_SHA256
ocr_require_sha256 TESSDATA_LICENSE_SHA256
ocr_require_var KOR_TRAINEDDATA_SIZE
ocr_require_var ENG_TRAINEDDATA_SIZE

DEST_DIR=${1:-}
[ -n "$DEST_DIR" ] || ocr_die "usage: fetch-verified.sh <download-dir>"
mkdir -p "$DEST_DIR"

ocr_download "$TESSERACT_SOURCE_URL" "$DEST_DIR/tesseract-src.tar.gz"
ocr_verify_sha256 "$DEST_DIR/tesseract-src.tar.gz" "$TESSERACT_SOURCE_SHA256" "tesseract source"

ocr_download "$TESSERACT_LICENSE_URL" "$DEST_DIR/tesseract-LICENSE"
ocr_verify_sha256 "$DEST_DIR/tesseract-LICENSE" "$TESSERACT_LICENSE_SHA256" "tesseract LICENSE"

ocr_download "$KOR_TRAINEDDATA_URL" "$DEST_DIR/kor.traineddata"
ocr_verify_sha256 "$DEST_DIR/kor.traineddata" "$KOR_TRAINEDDATA_SHA256" "kor.traineddata"
ocr_verify_size "$DEST_DIR/kor.traineddata" "$KOR_TRAINEDDATA_SIZE" "kor.traineddata"

ocr_download "$ENG_TRAINEDDATA_URL" "$DEST_DIR/eng.traineddata"
ocr_verify_sha256 "$DEST_DIR/eng.traineddata" "$ENG_TRAINEDDATA_SHA256" "eng.traineddata"
ocr_verify_size "$DEST_DIR/eng.traineddata" "$ENG_TRAINEDDATA_SIZE" "eng.traineddata"

ocr_download "$TESSDATA_LICENSE_URL" "$DEST_DIR/tessdata-LICENSE"
ocr_verify_sha256 "$DEST_DIR/tessdata-LICENSE" "$TESSDATA_LICENSE_SHA256" "tessdata_fast LICENSE"

echo "ocr-build: verified pinned source, licenses, kor.traineddata, eng.traineddata"
