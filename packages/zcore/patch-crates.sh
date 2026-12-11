#!/usr/bin/env bash
# Unpacks every crate patches/ holds a <crate>-<version>.patch for into
# patched/, from crates.io, checked against patches/SHA256SUMS, and applies the
# patch. Cargo.toml's [patch.crates-io] points into patched/, so every cargo
# command fails until this has run.
set -euo pipefail
cd "$(dirname "$0")"

for patch in patches/*.patch; do
    crate=$(basename "$patch" .patch)
    # Strip the version suffix, prerelease-safe: the name never ends in
    # -X.Y.Z(-suffix), and a name-internal digit segment (bls12-381) survives
    # because only a full version shape anchored at the end is stripped.
    crate_name=$(printf '%s' "$crate" | sed -E 's/-[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$//')
    dir=patched/$crate
    # Skip the following patching process if this patch has already been applied.
    # .applied.patch is copied last: a changed patch or a run that failed partway redoes the crate.
    cmp -s "$patch" "$dir/.applied.patch" && continue

    rm -rf "$dir"
    mkdir -p patched
    tmp=$(mktemp -d)
    curl -sSfL -o "$tmp/$crate.crate" "https://static.crates.io/crates/$crate_name/$crate.crate"
    # Check that the downloaded crate has the checksum listed in patches/SHA256SUMS.
    grep " $crate.crate\$" patches/SHA256SUMS | (cd "$tmp" && shasum -a 256 -c - >/dev/null)
    tar -xzf "$tmp/$crate.crate" -C patched
    rm -rf "$tmp"
    patch -s -p1 -d "$dir" < "$patch"
    # Record that the patch has been applied, so the next run skips this crate.
    cp "$patch" "$dir/.applied.patch"
done
