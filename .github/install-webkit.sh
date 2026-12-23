#!/usr/bin/env bash
# Installs Playwright's WebKit for a CI job. It takes ~40 s, but now and then a mirror stalls and the step hangs until the
# job's time limit, without having run a single test: give each attempt 4 minutes and start again.
set -u
for attempt in 1 2 3; do
  timeout --kill-after=10 240 npx playwright install --with-deps webkit && exit 0
  echo "::warning::WebKit install, attempt $attempt failed or stalled"
  sudo pkill -9 -x apt-get || true   # a killed attempt must not leave the package lock behind
  sudo dpkg --configure -a || true
done
exit 1
