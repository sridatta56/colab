#!/usr/bin/env bash
# End-to-end API smoke test against a running dev server (test payment gateway).
# Usage: BASE=http://localhost:3000 ./scripts/smoke.sh
set -euo pipefail
BASE="${BASE:-http://localhost:3000}/api/v1"
J='content-type: application/json'
SUF=$(( RANDOM % 9000 + 1000 ))
OWNER="98765${SUF}0"; STUDENT="91234${SUF}0"

login() { # phone -> token
  local code
  code=$(curl -sf -X POST "$BASE/auth/otp" -H "$J" -d "{\"phone\":\"$1\"}" | jq -r .devCode)
  curl -sf -X POST "$BASE/auth/verify" -H "$J" -d "{\"phone\":\"$1\",\"code\":\"$code\"}" | jq -r .token
}
call() { # method path token [body]
  curl -s -X "$1" "$BASE$2" -H "$J" -H "authorization: Bearer $3" ${4:+-d "$4"}
}

OT=$(login "$OWNER"); ST=$(login "$STUDENT")
call PATCH /me "$OT" '{"name":"Owner Sir"}' >/dev/null
call PATCH /me "$ST" '{"name":"Riya"}' >/dev/null

INST=$(call POST /institutes "$OT" '{"name":"Smoke Academy"}')
IID=$(jq -r .id <<<"$INST"); CODE=$(jq -r .joinCode <<<"$INST")
echo "institute $IID code $CODE"

# Pay the monthly platform fee (₹1,180)
SUB=$(call POST "/institutes/$IID/subscription/checkout" "$OT")
echo "subscription amount: $(jq .amountPaise <<<"$SUB") paise"
call POST "/payments/$(jq -r .paymentId <<<"$SUB")/verify" "$OT" '{}' | jq -c .

# Commission added on top for students
call PATCH "/institutes/$IID" "$OT" '{"commissionMode":"ADD_TO_STUDENT"}' >/dev/null
CID=$(call POST "/institutes/$IID/courses" "$OT" '{"title":"Physics","pricePaise":1000000,"published":true}' | jq -r .id)
MID=$(call POST "/courses/$CID/modules" "$OT" '{"title":"Kinematics"}' | jq -r .id)
call POST "/modules/$MID/lessons" "$OT" '{"title":"Intro","type":"VIDEO","url":"https://www.youtube.com/watch?v=dQw4w9WgXcQ","isPreview":true}' >/dev/null
LID=$(call POST "/modules/$MID/lessons" "$OT" '{"title":"Lesson 2","type":"TEXT","content":"Secret notes"}' | jq -r .id)

call POST /institutes/join "$ST" "{\"code\":\"$CODE\"}" | jq -c .
echo "locked lesson before purchase has content? $(call GET "/courses/$CID" "$ST" | jq '.modules[0].lessons[1] | has("content")')"
echo "quote: $(call POST "/courses/$CID/quote" "$ST" '{}' | jq -c '{studentPaysPaise,institutePayoutPaise,platformRevenuePaise}')"
CO=$(call POST "/courses/$CID/checkout" "$ST" '{}')
call POST "/payments/$(jq -r .paymentId <<<"$CO")/verify" "$ST" '{}' | jq -c .
call POST "/lessons/$LID/progress" "$ST" '{"completed":true}' >/dev/null
call GET "/courses/$CID" "$ST" | jq -c '{enrolled,progressPercent,content:.modules[0].lessons[1].content}'

# Batch + live class
BID=$(call POST "/institutes/$IID/batches" "$OT" "{\"name\":\"Morning\",\"courseId\":\"$CID\"}" | jq -r .id)
NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ)
LC=$(call POST "/batches/$BID/live-classes" "$OT" "{\"title\":\"Doubt class\",\"startsAt\":\"$NOW\",\"durationMin\":60}" | jq -r .id)
call GET "/institutes/$IID/live-classes" "$ST" | jq -c '.[0] | {title,status}'
call POST "/live-classes/$LC/join" "$ST" | jq -c .

# Test
TID=$(call POST "/institutes/$IID/tests" "$OT" "{\"title\":\"Unit test\",\"durationMin\":10,\"courseId\":\"$CID\"}" | jq -r .id)
Q1=$(call POST "/tests/$TID/questions" "$OT" '{"text":"2+2?","options":["3","4","5"],"correctIndex":1}' | jq -r .id)
Q2=$(call POST "/tests/$TID/questions" "$OT" '{"text":"g on earth?","options":["9.8","1.6"],"correctIndex":0}' | jq -r .id)
call PATCH "/tests/$TID" "$OT" '{"published":true}' >/dev/null
AT=$(call POST "/tests/$TID/start" "$ST")
echo "start leaks correct answers? $(jq '.questions[0] | has("correctIndex")' <<<"$AT")"
AID=$(jq -r .attemptId <<<"$AT")
call POST "/attempts/$AID/submit" "$ST" "{\"answers\":{\"$Q1\":1,\"$Q2\":1}}" | jq -c '{score,totalMarks,correct,wrong,rank,outOf}'
call GET "/tests/$TID/leaderboard" "$ST" | jq -c .

# Access control: student cannot edit the course
echo "student edit course -> $(call PATCH "/courses/$CID" "$ST" '{"title":"hacked"}' | jq -r .error)"
call GET /payments "$ST" | jq -c '.[] | {invoiceNumber,amountPaise,commissionPaise,commissionGstPaise,institutePayoutPaise}'
