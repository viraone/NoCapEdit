#!/bin/bash
# Builds the site from a clean copy of a git ref and copies it to the VPS.
# Usage: scripts/deploy-vps.sh [--dry-run] [<ref>]
#
# Never touches the working tree or current branch: it builds in a detached worktree under /tmp.
# Settings overridable by environment: VPS_HOST (default root@66.42.75.7), VPS_PATH (default /srv/nocapedit/site).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

VPS_HOST="${VPS_HOST:-root@66.42.75.7}"
VPS_PATH="${VPS_PATH:-/srv/nocapedit/site}"

usage() {
  echo "Usage: scripts/deploy-vps.sh [--dry-run] [<ref>]" >&2
}

# 1. Parse arguments: --dry-run sets DRY=1; any other argument is the ref (default origin/main).
DRY=0
REF=""
for arg in "$@"; do
  if [ "$arg" = "--dry-run" ]; then
    DRY=1
  elif [ "${arg#-}" != "$arg" ]; then
    usage
    exit 2
  elif [ -n "$REF" ]; then
    usage
    exit 2
  else
    REF="$arg"
  fi
done
[ -n "$REF" ] || REF="origin/main"

# 2. Fetch and resolve the ref to a short SHA.
echo "==> Fetching origin and resolving $REF"
git fetch --quiet origin
SHA="$(git rev-parse --short=7 "${REF}^{commit}" 2>/dev/null)" || { echo "unknown ref: $REF" >&2; exit 1; }

# 3. Build in a clean detached worktree, never in the working tree.
WORK="$(mktemp -d "${TMPDIR:-/tmp}/nocap-edit-deploy.XXXXXX")"
cleanup() {
  cd "$ROOT"
  git worktree remove --force "$WORK/src" 2>/dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT
git worktree add --quiet --detach "$WORK/src" "$SHA"

# 4. Install and build inside the worktree (subshell so the trap still works).
echo "==> Building $SHA in a clean copy"
(
  cd "$WORK/src"
  npm ci --no-audit --no-fund --silent
  npm run -s build
)

# 5. Check the build.
echo "==> Checking the build"
[ -f "$WORK/src/out/index.html" ] || { echo "build check failed: out/index.html is missing" >&2; exit 1; }
[ -f "$WORK/src/out/m/index.html" ] || { echo "build check failed: out/m/index.html is missing" >&2; exit 1; }
grep -q "$SHA" "$WORK/src/out/m/index.html" || { echo "build check failed: $SHA is not in out/m/index.html" >&2; exit 1; }

# 6. Copy with rsync.
echo "==> Copying to $VPS_HOST:$VPS_PATH"
if [ "$DRY" = "1" ]; then
  rsync -azn --delete-after --delay-updates --stats -e "ssh -o BatchMode=yes" "$WORK/src/out/" "$VPS_HOST:$VPS_PATH/"
  echo "Dry run: nothing was changed on the server."
  exit 0
fi
rsync -az --delete-after --delay-updates -e "ssh -o BatchMode=yes" "$WORK/src/out/" "$VPS_HOST:$VPS_PATH/"

# 7. Verify on the server.
echo "==> Checking the server"
ssh -o BatchMode=yes "$VPS_HOST" grep -q "$SHA" "$VPS_PATH/m/index.html" || { echo "deploy check failed: $SHA is not in $VPS_PATH/m/index.html on $VPS_HOST" >&2; exit 1; }
echo "Deployed $SHA to $VPS_HOST:$VPS_PATH"
