#!/usr/bin/env bash
# Runs a small, real scenario on Stellar testnet and writes every tx link to deployments/testnet-demo.md.
# Needs: stellar CLI, the orbit-admin key (deployer) and the contract aliases from the deploy step.
set -u
S=${STELLAR:-stellar}; N="--network testnet"; OUT=deployments/testnet-demo.md
mkdir -p deployments; : > "$OUT.tmp"
log() { echo "$1" | tee -a "$OUT.tmp"; }
run() { # run <label> <source> <contract> <fn> args...
  local label=$1 src=$2 c=$3; shift 3
  local res; res=$($S contract invoke --id "$c" --source "$src" $N --send=yes -- "$@" 2>&1)
  local tx; tx=$(echo "$res" | grep -o 'https://stellar.expert[^ ]*tx/[0-9a-f]*' | tail -1)
  if [ -n "$tx" ]; then log "- ✅ $label → [tx]($tx)"; else log "- ⛔ $label → rejected: \`$(echo "$res" | grep -oE 'Error\(Contract, #[0-9]+\)' | head -1)\`"; fi
}
for k in alice bob carol bot1 bot2 bot3; do $S keys address $k >/dev/null 2>&1 || $S keys generate $k $N --fund >/dev/null 2>&1; done
A() { $S keys address "$1"; }
log "## Scenario run on testnet ($(date -u +%F' '%H:%M) UTC)"
log ""
log "Accounts: alice $(A alice), bob $(A bob), carol $(A carol), bots $(A bot1) $(A bot2) $(A bot3)"
log ""
run "admin adds alice as a seed" orbit-admin orbit-trust add_seed --addr $(A alice)
run "admin vouches for bob" orbit-admin orbit-trust vouch --from $(A orbit-admin) --to $(A bob)
run "alice vouches for bob (2nd trusted voucher → bob trusted, 1 hop)" alice orbit-trust vouch --from $(A alice) --to $(A bob)
run "admin vouches for carol" orbit-admin orbit-trust vouch --from $(A orbit-admin) --to $(A carol)
run "bob vouches for carol (→ carol trusted, 2 hops)" bob orbit-trust vouch --from $(A bob) --to $(A carol)
for i in 1 2 3; do for j in 1 2 3; do [ $i = $j ] || run "bot$i vouches for bot$j (bot ring)" bot$i orbit-trust vouch --from $(A bot$i) --to $(A bot$j); done; done
run "bob tries to vouch for himself" bob orbit-trust vouch --from $(A bob) --to $(A bob)
run "admin funds the airdrop with 50 test XLM" orbit-admin $($S contract id asset --asset native $N) transfer --from $(A orbit-admin) --to $($S contract alias show orbit-airdrop $N) --amount 500000000
run "bob claims 1 XLM from the trusted-only airdrop" bob orbit-airdrop claim --who $(A bob)
run "bob tries to claim twice" bob orbit-airdrop claim --who $(A bob)
run "bot1 tries to claim" bot1 orbit-airdrop claim --who $(A bot1)
run "bob votes Yes" bob orbit-poll vote --who $(A bob) --option 0
run "carol votes Yes" carol orbit-poll vote --who $(A carol) --option 0
run "bot2 tries to vote" bot2 orbit-poll vote --who $(A bot2) --option 1
log ""
log "Read-only checks after the run:"
for k in orbit-admin alice bob carol bot1 bot2 bot3; do log "- $k: hops = $($S contract invoke --id orbit-trust $N --source orbit-admin -- hops --addr $(A $k) 2>/dev/null)"; done
log "- poll results: $($S contract invoke --id orbit-poll $N --source orbit-admin -- results 2>/dev/null)"
log "- airdrop claims: $($S contract invoke --id orbit-airdrop $N --source orbit-admin -- claims 2>/dev/null)"
mv "$OUT.tmp" "$OUT"
