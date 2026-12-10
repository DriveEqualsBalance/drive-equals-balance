#!/usr/bin/env bash
# Local v1 exit-criteria flow against a running real server (not the stub).
#
#   cd backend && go run . 2>&1 | tee /tmp/deb-api.log      # in one terminal
#   API_LOG=/tmp/deb-api.log backend/scripts/exit-flow.sh   # in another
#
# Reads verify codes and reset links from the [dev-mail] lines in API_LOG. Takes about 40 s,
# because it waits out the sign-in delays (1+2+4+8+16 s) on the way to the lock.
set -euo pipefail

API=${API:-http://localhost:8080}
ORIGIN=${ORIGIN:-http://localhost:3000}
LOG=${API_LOG:?set API_LOG to the file that holds the server output}
EMAIL="rider-$(date +%s)-$RANDOM@example.com"
PW1="a perfectly fine passphrase"
PW2="another perfectly fine passphrase"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
JAR1=$TMP/a JAR2=$TMP/b JAR3=$TMP/c

pass=0
check() { # check <label> <want-status> <got-status> [body]
  if [[ "$2" == "$3" ]]; then pass=$((pass+1)); printf 'ok    %-58s %s\n' "$1" "$3"
  else printf 'FAIL  %-58s got %s want %s %s\n' "$1" "$3" "$2" "${4:-}"; exit 1; fi
}
req() { # req <method> <path> <jar> [json]  -> sets STATUS, BODY, HDRS
  local args=(-s -o "$TMP/body" -D "$TMP/hdrs" -w '%{http_code}' -X "$1" -b "$3" -c "$3")
  [[ "$1" != GET ]] && args+=(-H "Origin: $ORIGIN")
  [[ $# -ge 4 ]] && args+=(-H 'Content-Type: application/json' --data "$4")
  STATUS=$(curl "${args[@]}" "$API$2"); BODY=$(cat "$TMP/body"); HDRS=$(cat "$TMP/hdrs")
}
hdr_has() { printf '%s\n' "$HDRS" | grep -qi "$1"; }
body_has() { printf '%s\n' "$BODY" | grep -q "$1"; }
retry_after() { printf '%s\n' "$HDRS" | grep -i '^retry-after:' | tr -dc '0-9'; }
mailfield() { # mailfield <kind> <code|link>
  sleep 0.2
  grep "\[dev-mail\] to=$EMAIL kind=$1" "$LOG" | tail -1 | sed -n "s/.* $2=\([^ ]*\).*/\1/p"
}

touch "$JAR1" "$JAR2" "$JAR3"
req GET /api/health "$JAR1";                                    check "health" 200 "$STATUS"
req POST /api/auth/sign-up "$JAR1" "{\"email\":\"$EMAIL\",\"password\":\"$PW1\"}"; check "sign-up" 202 "$STATUS"
req POST /api/auth/sign-in "$JAR1" "{\"email\":\"$EMAIL\",\"password\":\"$PW1\"}"; check "sign-in before verifying -> email_not_verified" 403 "$STATUS"
CODE=$(mailfield verify_code code); [[ "$CODE" =~ ^[0-9]{6}$ ]] || { echo "no code in $LOG"; exit 1; }
req POST /api/auth/verify-email "$JAR1" "{\"email\":\"$EMAIL\",\"code\":\"$CODE\"}"; check "verify-email with the console code ($CODE)" 200 "$STATUS"
hdr_has 'set-cookie: deb_signed_in=1'; check "nav hint cookie set" 0 $?
req GET /api/me "$JAR1";                                        check "me (signed in)" 200 "$STATUS"
body_has '"tiers":\["member"\]';                      check "member tier granted" 0 $?
req GET /api/content "$JAR1";                                   check "catalogue" 200 "$STATUS"
req GET /api/content/roundabouts-101 "$JAR1";                   check "open an article" 200 "$STATUS"
req GET /api/content/advanced-cornering "$JAR1";                check "premium article -> forbidden" 403 "$STATUS" "$BODY"
req PUT /api/progress/roundabouts-101 "$JAR1" '{"completed":true}'; check "mark progress" 200 "$STATUS"
req POST /api/auth/sign-in "$JAR2" "{\"email\":\"$EMAIL\",\"password\":\"$PW1\"}"; check "second session (another browser)" 200 "$STATUS"
req POST /api/auth/sign-out "$JAR1" '{}';                       check "sign-out" 204 "$STATUS"
hdr_has 'set-cookie: deb_signed_in=[;]';              check "nav hint cookie cleared" 0 $?
req GET /api/content "$JAR1";                                   check "signed-out browser -> 401" 401 "$STATUS"
req POST /api/auth/password/forgot "$JAR1" "{\"email\":\"$EMAIL\"}"; check "forgot password" 202 "$STATUS"
LINK=$(mailfield reset_link link); TOKEN=${LINK#*#token=}
[[ "$LINK" == "$ORIGIN/reset-password/#token="* ]];             check "reset link from the console uses PUBLIC_ORIGIN" 0 $?
req POST /api/auth/password/reset "$JAR3" "{\"token\":\"$TOKEN\",\"password\":\"$PW2\"}"; check "reset password" 200 "$STATUS"
req GET /api/content "$JAR2";                                   check "old session in the other browser is gone" 401 "$STATUS"
req GET /api/content "$JAR3";                                   check "new session from the reset works" 200 "$STATUS"
req POST /api/auth/password/reset "$JAR1" "{\"token\":\"$TOKEN\",\"password\":\"$PW2\"}"; check "reset token is single use" 400 "$STATUS"

fails=0
while (( fails < 10 )); do
  req POST /api/auth/sign-in "$JAR1" "{\"email\":\"$EMAIL\",\"password\":\"wrong password number $fails\"}"
  if [[ "$STATUS" == 429 ]]; then
    secs=$(retry_after)
    echo "      throttled: waiting ${secs}s"
    sleep "$secs"
    continue
  fi
  fails=$((fails+1)); check "bad password #$fails" 401 "$STATUS"
done
req POST /api/auth/sign-in "$JAR1" "{\"email\":\"$EMAIL\",\"password\":\"$PW2\"}"; check "locked: even the right password -> rate_limited" 429 "$STATUS"
RA=$(retry_after); (( RA > 800 && RA <= 900 )); check "lock lasts ~15 minutes (Retry-After ${RA}s)" 0 $?
grep -q "to=$EMAIL kind=account_locked" "$LOG";                 check "lock email printed" 0 $?
req POST /api/auth/password/forgot "$JAR1" "{\"email\":\"$EMAIL\"}"; check "forgot still works while locked" 202 "$STATUS"
LINK=$(mailfield reset_link link)
req POST /api/auth/password/reset "$JAR1" "{\"token\":\"${LINK#*#token=}\",\"password\":\"$PW1\"}"; check "reset while locked" 200 "$STATUS"
req GET /api/content "$JAR1";                                   check "signed in again after the reset" 200 "$STATUS"
echo "all $pass checks passed"
