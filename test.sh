#!/data/data/com.termux/files/usr/bin/bash
# DSAI super-api smoke test (Termux or any bash).
# Setup once:  pkg install curl jq
# Usage:
#   export SUPABASE_URL="https://<project-ref>.supabase.co"
#   export SUPABASE_ANON_KEY="<anon / publishable key>"
#   export TEST_EMAIL="you@example.com"   TEST_PASSWORD="..."   # a REAL user (Auth → Users)
#   bash test.sh [image.jpg] [audio.webm|mp3|m4a|wav]
set -u
: "${SUPABASE_URL:?set SUPABASE_URL}" "${SUPABASE_ANON_KEY:?set SUPABASE_ANON_KEY}" "${TEST_EMAIL:?set TEST_EMAIL}" "${TEST_PASSWORD:?set TEST_PASSWORD}"
API="$SUPABASE_URL/functions/v1/smart-handler"
IMG="${1:-}"; AUD="${2:-}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

echo "== 0) health (no user token needed beyond gateway) =="
curl -s "$API" -H "Authorization: Bearer $SUPABASE_ANON_KEY" | jq .

echo "== 1) login → user access token =="
TOKEN=$(curl -s "$SUPABASE_URL/auth/v1/token?grant_type=password" \
  -H "apikey: $SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
  -d "$(jq -n --arg e "$TEST_EMAIL" --arg p "$TEST_PASSWORD" '{email:$e,password:$p}')" | jq -r '.access_token // empty')
[ -z "$TOKEN" ] && { echo "login failed — check email/password and that the user exists"; exit 1; }
echo "ok (token length ${#TOKEN})"

call() { # call <json-file>
  curl -s -X POST "$API" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d @"$1" | jq .
}
mk() { jq -n "$@"; } # helper alias

echo "== 2) me (plan + remaining quota) =="
mk '{action:"me"}' > "$TMP/p.json"; call "$TMP/p.json"

echo "== 3) chat =="
mk '{action:"chat",messages:[{role:"user",content:"ব্যাংকে এনআইডি হারিয়ে গেলে প্রথমে কী করব? সংক্ষেপে বলুন।"}]}' > "$TMP/p.json"; call "$TMP/p.json"

echo "== 4) explain (simplify) =="
mk '{action:"explain",mode:"simplify",text:"আপনার ঋণ হিসাবে মাসিক কিস্তি বকেয়া থাকায় আগামী ১৫ দিনের মধ্যে বকেয়া পরিশোধ না করলে ব্যাংক বিধি মোতাবেক আইনানুগ ব্যবস্থা গ্রহণ করতে বাধ্য হবে।"}' > "$TMP/p.json"; call "$TMP/p.json"

echo "== 5) draft =="
mk '{action:"draft",kind:"leave",tone:"polite",details:"আমি রহিম উদ্দিন, অফিস সহকারী। মায়ের অসুস্থতার কারণে ৩ দিনের ছুটি দরকার।",recipient:"ব্যবস্থাপক"}' > "$TMP/p.json"; call "$TMP/p.json"

if [ -n "$IMG" ] && [ -f "$IMG" ]; then
  # NOTE: never pass base64 on the command line (-d "$B64") — images >128KB hit the OS arg limit. Use files.
  base64 -w 0 "$IMG" > "$TMP/img.b64"
  echo "== 6) ocr =="
  jq -n --rawfile b "$TMP/img.b64" '{action:"ocr",image_base64:$b}' > "$TMP/p.json"; call "$TMP/p.json"
  echo "== 7) doc_scan (receipt, save=true) =="
  jq -n --rawfile b "$TMP/img.b64" '{action:"doc_scan",kind:"receipt",save:true,image_base64:$b}' > "$TMP/p.json"; call "$TMP/p.json"
  echo "== 8) expense_report =="
  mk '{action:"expense_report",days:30}' > "$TMP/p.json"; call "$TMP/p.json"
else
  echo "(skip 6-8: pass an image path as the first argument)"
fi

if [ -n "$AUD" ] && [ -f "$AUD" ]; then
  case "${AUD##*.}" in webm) M=audio/webm;; ogg) M=audio/ogg;; mp3) M=audio/mpeg;; m4a|mp4) M=audio/mp4;; wav) M=audio/wav;; flac) M=audio/flac;; *) M=audio/webm;; esac
  base64 -w 0 "$AUD" > "$TMP/aud.b64"
  echo "== 9) transcribe (bn) =="
  jq -n --rawfile b "$TMP/aud.b64" --arg m "$M" '{action:"transcribe",audio_base64:$b,mime:$m,language:"bn",then:"clean"}' > "$TMP/p.json"; call "$TMP/p.json"
else
  echo "(skip 9: pass an audio file as the second argument)"
fi

echo "== 10) me again (usage should have increased) =="
mk '{action:"me"}' > "$TMP/p.json"; call "$TMP/p.json"
