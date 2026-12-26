#!/usr/bin/env bash
set -eu
cd "$(dirname "$(readlink -f "$0")")"
export PATH="$HOME/.local/bin:$PATH"
mkdir -p .data
url=http://127.0.0.1:4173
ready(){ curl -fsS --max-time 2 "$url/" 2>/dev/null | grep -q '<title>Launchbase'; }
if ! ready; then
  [ -f dist/index.html ] || npm run build
  nohup node server.js >>.data/desktop.log 2>&1 </dev/null &
  for i in {1..50};do ready && break; sleep .3; done
fi
if ! ready; then notify-send Launchbase 'The local server could not start. Check .data/desktop.log.'; exit 1; fi
exec google-chrome --app="$url" --class=Launchbase --window-size=1340,900
