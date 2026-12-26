#!/usr/bin/env bash
# One-command judge demo: build, run the tests, read the live deployed contract, then run a fresh end-to-end
# scenario on Stellar testnet with brand-new throwaway demo accounts (funded by Friendbot, no real money).
#   bash scripts/demo.sh            # everything
#   OFFLINE=1 bash scripts/demo.sh  # build + tests only (local fallback: the tests run the contracts in the Soroban test env)
# Needs: Rust + wasm32v1-none target, Stellar CLI v30+ (`stellar`, or set STELLAR=/path/to/stellar).
# Demo keys live in .demo/ (git-ignored), so your own ~/.config/stellar is never touched.
set -uo pipefail
cd "$(dirname "$0")/.."
S=${STELLAR:-stellar}; N="--network testnet"
export XDG_CONFIG_HOME="$PWD/.demo" # isolate demo identities and aliases from the user's stellar config
FAILS=0
hdr()  { printf '\n\033[1m== %s ==\033[0m\n' "$1"; }
ok()   { printf '  \033[32mPASS\033[0m %s\n' "$1"; }
bad()  { printf '  \033[31mFAIL\033[0m %s\n' "$1"; FAILS=$((FAILS + 1)); }
expect() { [ "$2" = "$3" ] && ok "$1 (= $3)" || bad "$1: got '$2', expected '$3'"; } # expect <label> <got> <want>

hdr "1/5 Tools"
command -v "$S" >/dev/null || { echo "Stellar CLI not found. Install: https://developers.stellar.org/docs/tools/cli"; exit 1; }
command -v cargo >/dev/null || { echo "Rust not found. Install: https://rustup.rs then: rustup target add wasm32v1-none"; exit 1; }
"$S" --version | head -1; cargo --version

hdr "2/5 Build the five contracts"
"$S" contract build >/dev/null 2>&1 && ok "stellar contract build (trust, pay, wallet, airdrop, poll)" || { bad "build failed, run: stellar contract build"; exit 1; }

hdr "3/5 Unit + attack tests (cargo test)"
T=$(cargo test 2>&1); echo "$T" | grep -E '^test result' | sed 's/^/  /'
P=$(echo "$T" | grep -oE '[0-9]+ passed' | awk '{s+=$1} END {print s+0}')
echo "$T" | grep -qE '[1-9][0-9]* failed|error(\[|:)' && bad "cargo test" || ok "cargo test: $P tests passed"
if [ -d agent ] && command -v node >/dev/null; then
  [ -d agent/node_modules ] || (cd agent && npm install --no-fund --no-audit >/dev/null 2>&1)
  A=$(cd agent && node --test --test-reporter=tap 2>&1); echo "$A" | grep -E '^# (pass|fail)' | sed 's/^/  agent /'
  echo "$A" | grep -q '^# fail 0' && ok "agent spend-policy tests" || bad "agent spend-policy tests"
fi

if [ "${OFFLINE:-}" = 1 ]; then hdr "Done (offline)"; [ $FAILS = 0 ] && echo "All checks passed." || echo "$FAILS check(s) failed."; exit $((FAILS > 0)); fi

hdr "4/5 Live read of the deployed contract (deployments/testnet.md)"
TRUST=CCY7JV5V5U2NMKUJXHS3CZBHCGKH2F4PFJ4V7C2DBBA3SKJUT47GUTR2
BOB=GDRFIIZPDR7ZXFIPPSBG3BAVBFOLAGKBZHLHQZ5EE5NCJVIVMQQTLBQF; BOT1=GAHUBMMGAN5YOL6MBHZ7XZ3X3GW6PHKB2NWHALZIA2XQOGJUV45JHVAC
fund() { "$S" keys address "$1" >/dev/null 2>&1 || "$S" keys generate "$1" $N --fund >/dev/null 2>&1; "$S" keys address "$1" >/dev/null 2>&1; }
if ! fund demo-reader; then
  echo "  Friendbot / testnet RPC unreachable. The tests above are the local fallback; rerun when online."; exit $((FAILS > 0))
fi
view() { "$S" contract invoke --id "$1" --source demo-reader $N -- "${@:2}" 2>/dev/null; }
echo "  contract https://stellar.expert/explorer/testnet/contract/$TRUST"
echo "  trusted accounts: $(view $TRUST trusted_count) of $(view $TRUST members)"
expect "demo account bob (scripted scenario) hops" "$(view $TRUST hops --addr $BOB)" 1
expect "demo bot1 (bot ring) hops" "$(view $TRUST hops --addr $BOT1)" -1

hdr "5/5 Fresh end-to-end run on testnet (new contracts, new demo accounts)"
echo "  Creating demo accounts with Friendbot (labelled demo-*, testnet only)…"
for k in admin alice bob bot1 bot2; do fund demo-$k || { bad "fund demo-$k"; exit 1; }; done
ad() { "$S" keys address demo-$1; }
LOG=$(mktemp)
# tx <label> <source> <contract> <fn> args… : prints PASS with the tx link, or the contract error
tx() {
  local label=$1 src=$2 c=$3; shift 3
  local res link; res=$("$S" contract invoke --id "$c" --source "demo-$src" $N --send=yes -- "$@" 2>&1)
  link=$(echo "$res" | grep -o 'https://stellar.expert[^ ]*tx/[0-9a-f]*' | tail -1)
  [ -n "$link" ] && echo "ok $link" || echo "err $(echo "$res" | grep -oE 'Error\(Contract, #[0-9]+\)' | head -1)"
}
must()   { local r; r=$(tx "$@"); [ "${r%% *}" = ok ] && ok "$1 → ${r#ok }" || bad "$1 → ${r#err }"; echo "$1 ${r#* }" >> "$LOG"; }
refuse() { local want=$1; shift; local r; r=$(tx "$@"); [ "$r" = "err $want" ] && ok "$1 → rejected $want" || bad "$1 → expected $want, got: $r"; }
dep() { "$S" contract deploy --wasm "target/wasm32v1-none/release/$1.wasm" --source demo-admin $N "${@:2}" 2>/dev/null | tail -1; }

T2=$(dep orbit_trust -- --admin $(ad admin)); [ -n "$T2" ] && ok "deployed a fresh Orbit Trust: https://stellar.expert/explorer/testnet/contract/$T2" || { bad "deploy trust"; exit 1; }
XLM=$("$S" contract id asset --asset native $N)
AIR=$(dep orbit_airdrop -- --admin $(ad admin) --trust $T2 --token $XLM --amount 10000000 --end $(( $(date +%s) + 86400 )))
[ -n "$AIR" ] && ok "deployed a fresh trusted-only airdrop: https://stellar.expert/explorer/testnet/contract/$AIR" || { bad "deploy airdrop"; exit 1; }

PAY=$(dep orbit_pay -- --trust $T2)
[ -n "$PAY" ] && ok "deployed a fresh Trust Pay: https://stellar.expert/explorer/testnet/contract/$PAY" || { bad "deploy pay"; exit 1; }

must "admin adds demo-alice as a seed" admin $T2 add_seed --addr $(ad alice)
must "admin vouches for demo-bob" admin $T2 vouch --from $(ad admin) --to $(ad bob)
expect "demo-bob hops after 1 trusted voucher (needs 2)" "$(view $T2 hops --addr $(ad bob))" -1
must "demo-alice vouches for demo-bob" alice $T2 vouch --from $(ad alice) --to $(ad bob)
expect "demo-bob hops after 2 trusted vouchers" "$(view $T2 hops --addr $(ad bob))" 1
must "demo-bot1 vouches for demo-bot2 (bot ring)" bot1 $T2 vouch --from $(ad bot1) --to $(ad bot2)
must "demo-bot2 vouches for demo-bot1 (bot ring)" bot2 $T2 vouch --from $(ad bot2) --to $(ad bot1)
expect "demo-bot1 hops (ring never reaches a seed)" "$(view $T2 hops --addr $(ad bot1))" -1
refuse "Error(Contract, #1)" "demo-bob tries to vouch for himself" bob $T2 vouch --from $(ad bob) --to $(ad bob)
must "admin funds the airdrop with 5 test XLM" admin $XLM transfer --from $(ad admin) --to $AIR --amount 50000000
must "demo-bob claims 1 test XLM" bob $AIR claim --who $(ad bob)
refuse "Error(Contract, #2)" "demo-bob claims twice" bob $AIR claim --who $(ad bob)
refuse "Error(Contract, #1)" "demo-bot1 tries to claim" bot1 $AIR claim --who $(ad bot1)

pay() { echo "--from $(ad admin) --token $XLM --amount 10000000 --max_hops $2 --to $(ad $1)"; }
must "Trust Pay sends 1 test XLM to demo-bob (1 hop, limit 1)" admin $PAY pay $(pay bob 1)
refuse "Error(Contract, #2)" "Trust Pay to demo-bob with a seeds-only limit" admin $PAY pay $(pay bob 0)
refuse "Error(Contract, #1)" "Trust Pay to demo-bot1" admin $PAY pay $(pay bot1 4)
refuse "Error(Contract, #1)" "Trust Pay batch with one bot in it" admin $PAY pay_many --from $(ad admin) --token $XLM --max_hops 4 --payments "[{\"to\":\"$(ad bob)\",\"amount\":\"10000000\"},{\"to\":\"$(ad bot1)\",\"amount\":\"10000000\"}]"

WAL=$(dep orbit_wallet -- --owner $(ad admin) --agent $(ad alice) --token $XLM --trust $T2 --rules '{"max_hops":1,"per_payment":"30000000","per_day":"40000000","first_payment":"10000000"}')
[ -n "$WAL" ] && ok "deployed a fresh Agent Wallet (owner demo-admin, agent demo-alice): https://stellar.expert/explorer/testnet/contract/$WAL" || { bad "deploy wallet"; exit 1; }
must "owner puts 10 test XLM in the Agent Wallet" admin $XLM transfer --from $(ad admin) --to $WAL --amount 100000000
refuse "Error(Contract, #7)" "agent pays 3 the first time (limit 1)" alice $WAL pay --to $(ad bob) --amount 30000000
must "agent pays demo-bob 1 test XLM" alice $WAL pay --to $(ad bob) --amount 10000000
refuse "Error(Contract, #1)" "agent pays demo-bot1" alice $WAL pay --to $(ad bot1) --amount 10000000
must "agent pays demo-bob 3 more, now known" alice $WAL pay --to $(ad bob) --amount 30000000
refuse "Error(Contract, #6)" "agent goes over the daily limit" alice $WAL pay --to $(ad bob) --amount 10000000
must "owner pauses the wallet" admin $WAL pause --paused true
refuse "Error(Contract, #4)" "agent pays while paused" alice $WAL pay --to $(ad bob) --amount 1

if [ -d agent ] && command -v node >/dev/null; then
  echo "  Agent spend policy: pay only payees trusted by this fresh contract"
  R=$(cd agent && node run.ts --contract $T2 --payee $(ad bob) --payee $(ad bot1) 2>&1); echo "$R" | sed 's/^/    /'
  echo "$R" | grep -q "^PAID    $(ad bob)" && ok "agent paid trusted demo-bob" || bad "agent should pay demo-bob"
  echo "$R" | grep -q "^REFUSED $(ad bot1)" && ok "agent refused untrusted demo-bot1" || bad "agent should refuse demo-bot1"
  echo "$R" | grep -oE '^PAID .*(https://[^ ]*)' | sed -E 's/^PAID +.*→ /agent pays demo-bob /' >> "$LOG"
fi

hdr "Result"
echo "  Transactions of this run:"; sed 's/^/   - /' "$LOG"; rm -f "$LOG"
[ $FAILS = 0 ] && echo "  All checks passed." || echo "  $FAILS check(s) failed."
exit $((FAILS > 0))
