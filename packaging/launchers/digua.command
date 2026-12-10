#!/bin/sh
cd "$(dirname "$0")" || exit 1
DIGUA_LAUNCHER=1
export DIGUA_LAUNCHER
exec ./digua serve
