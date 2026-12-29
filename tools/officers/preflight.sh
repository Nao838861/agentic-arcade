#!/bin/sh
# Run from the repository root using the trusted main-branch copy.
# Check the exact tree to be published, including staged or committed changes.
set -eu
tree=$(git rev-parse --verify --end-of-options "${1:-HEAD}^{tree}")
here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
trap 'exit 1' INT TERM HUP
git ls-tree -r "$tree" -- sekigahara > "$tmp/modes"
if grep -qvE '^100(644|755) blob ' "$tmp/modes"; then
    echo "BLOCK unexpected entry under sekigahara" >&2
    exit 1
fi
git archive --format=tar "$tree" -- sekigahara > "$tmp/site.tar"
tar -xf "$tmp/site.tar" -C "$tmp"
python3 -I "$here/guard.py" "$tmp"
