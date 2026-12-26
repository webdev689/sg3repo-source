#!/usr/bin/env bash
# Runs a command up to three times, ten seconds apart, and ends as its last try did: one call Cloudflare fails to
# answer is no reason to stop a deploy. Only for what may be done twice, such as putting a version or a file up.
#
#     bash tools/deploy/retry.sh npx wrangler deploy --config server/art/wrangler.jsonc | tee deploy.log
for try in 1 2 3; do
  "$@" && exit 0
  code=$?
  [ "$try" = 3 ] && exit "$code"
  echo "::warning::Try $try of 3 failed with exit code $code; the next is in ten seconds." >&2
  sleep 10
done
