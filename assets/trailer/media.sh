#!/bin/sh
# Keeps the untracked media (clips, music, renders, login) in the main checkout's gitignored
# .local/trailer/ and links it in here, as scripts/link-dev-env.sh does for .env: a fresh worktree
# gets it with one call, removing a worktree loses nothing.
#
#   ./media.sh        TRAILER_MEDIA=… overrides the place
#
#   worktree                               main checkout
#   t1-silvester/clips -> symlink -------> .local/trailer/t1-silvester/clips
#
# A real folder here and none in the media place is moved there first; a real folder in both stops.
set -eu
cd "$(dirname "$0")"
# In a worktree --git-common-dir is the main checkout's .git, in the main checkout its own.
MAIN=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
MEDIA=${TRAILER_MEDIA:-$MAIN/.local/trailer}

for p in state.json \
  t1-silvester/clips t1-silvester/music t1-silvester/out t1-silvester/preview t1-silvester/shots \
  t2-start/clips t2-start/music t2-start/out t2-start/preview t2-start/shots \
  t2-start/archive/clips-v2 t2-start/archive/music t2-start/archive/out; do
  # A link to elsewhere (an older place) is pointed here.
  if [ -L "$p" ]; then
    [ "$(readlink "$p")" = "$MEDIA/$p" ] && continue
    rm "$p"
  fi

  if [ -e "$p" ]; then
    if [ -e "$MEDIA/$p" ]; then
      echo "$p: in the checkout and in $MEDIA, merge by hand" >&2
      exit 1
    fi
    mkdir -p "$(dirname "$MEDIA/$p")"
    mv "$p" "$MEDIA/$p"
    echo "moved $p"
  fi

  # A folder nobody has yet starts empty, so the tools can write into it; the login can't be made up.
  [ -e "$MEDIA/$p" ] || [ "$p" = state.json ] || mkdir -p "$MEDIA/$p"
  [ -e "$MEDIA/$p" ] || echo "$p: none in $MEDIA yet, log in first" >&2
  ln -s "$MEDIA/$p" "$p"
done
