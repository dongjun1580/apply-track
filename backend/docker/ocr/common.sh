#!/bin/sh
# Shared helpers for the OCR image build. POSIX sh only.

set -eu

OCR_SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
OCR_MANIFEST="${OCR_MANIFEST:-$OCR_SCRIPT_DIR/artifacts.manifest}"

ocr_die() {
    echo "ocr-build: $*" >&2
    exit 1
}

ocr_load_manifest() {
    [ -f "$OCR_MANIFEST" ] || ocr_die "manifest not found: $OCR_MANIFEST"
    # shellcheck disable=SC1090
    . "$OCR_MANIFEST"
}

ocr_require_var() {
    eval "value=\${$1-}"
    [ -n "$value" ] || ocr_die "manifest missing $1"
}

ocr_require_sha256() {
    name=$1
    eval "value=\${$name-}"
    [ -n "$value" ] || ocr_die "manifest missing $name"
    echo "$value" | grep -Eq '^[0-9a-f]{64}$' \
        || ocr_die "$name is not a verified SHA-256 digest (got '$value'). Download the pinned artifact, compute SHA-256, and record it before extract/build."
}

ocr_verify_sha256() {
    file=$1
    expected=$2
    label=$3
    [ -f "$file" ] || ocr_die "missing download for $label: $file"
    actual=$(sha256sum "$file" | awk '{print $1}')
    [ "$actual" = "$expected" ] || ocr_die "$label SHA-256 mismatch: expected $expected got $actual"
}

ocr_verify_size() {
    file=$1
    expected=$2
    label=$3
    [ -f "$file" ] || ocr_die "missing download for $label: $file"
    actual=$(wc -c < "$file" | tr -d ' ')
    [ "$actual" = "$expected" ] || ocr_die "$label size mismatch: expected $expected got $actual"
}

ocr_download() {
    url=$1
    dest=$2
    curl --fail --location --silent --show-error \
        --proto '=https' --tlsv1.2 \
        --retry 3 --retry-delay 2 \
        --output "$dest" \
        "$url" \
        || ocr_die "download failed: $url"
}
