extern crate std;
use super::*;
// The real Orbit Trust contract, built first with `stellar contract build --package orbit-trust`.
mod orbit {
    soroban_sdk::contractimport!(file = "../../target/wasm32v1-none/release/orbit_trust.wasm");
}
use soroban_sdk::{testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke}, token::StellarAssetClient, IntoVal};

struct World<'a> {
    env: Env,
    trust: orbit::Client<'a>,
    wallet: AgentWalletClient<'a>,
    token: token::Client<'a>,
    seeds: [Address; 2],
    owner: Address,
    agent: Address,
}

const RULES: Rules = Rules { max_hops: 2, per_payment: 50, per_day: 100, first_payment: 10 };

/// Two seeds and a wallet holding 1,000 that follows RULES.
fn world<'a>() -> World<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_798_243_200);
    let seeds = [Address::generate(&env), Address::generate(&env)];
    let trust_id = env.register(orbit::WASM, (seeds[0].clone(),));
    let trust = orbit::Client::new(&env, &trust_id);
    trust.add_seed(&seeds[1]);
    let sac = env.register_stellar_asset_contract_v2(seeds[0].clone());
    let (owner, agent) = (Address::generate(&env), Address::generate(&env));
    let id = env.register(AgentWallet, (owner.clone(), agent.clone(), sac.address(), trust_id, RULES));
    StellarAssetClient::new(&env, &sac.address()).mint(&id, &1_000);
    let (wallet, token) = (AgentWalletClient::new(&env, &id), token::Client::new(&env, &sac.address()));
    World { env, trust, wallet, token, seeds, owner, agent }
}

impl World<'_> {
    fn someone(&self) -> Address {
        Address::generate(&self.env)
    }
    fn shop(&self) -> Address {
        let x = self.someone();
        self.seeds.iter().for_each(|s| self.trust.vouch(s, &x));
        x
    }
    fn refused(&self, to: &Address, amount: i128, e: Error) {
        let before = self.token.balance(&self.wallet.address);
        assert_eq!(self.wallet.why(to, &amount), e as u32);
        assert_eq!(self.wallet.try_pay(to, &amount), Err(Ok(e.into())));
        assert_eq!(self.token.balance(&self.wallet.address), before);
    }
}

#[test]
fn pays_the_trusted_and_refuses_strangers() {
    let w = world();
    let (shop, stranger) = (w.shop(), w.someone());
    assert_eq!(w.wallet.why(&shop, &10), 0);
    w.wallet.pay(&shop, &10);
    assert_eq!((w.token.balance(&shop), w.wallet.spent_today()), (10, 10));
    w.refused(&stranger, 1, Error::NotTrusted);
    // the shop loses one of its two vouches and is refused from then on
    w.trust.unvouch(&w.seeds[0], &shop);
    w.refused(&shop, 1, Error::NotTrusted);
}

#[test]
fn limits_first_payment_each_payment_and_each_day() {
    let w = world();
    let shop = w.shop();
    w.refused(&shop, 11, Error::OverFirst);
    w.wallet.pay(&shop, &10);
    w.refused(&shop, 51, Error::OverPayment);
    w.wallet.pay(&shop, &50);
    w.refused(&shop, 41, Error::OverDay);
    w.wallet.pay(&shop, &40);
    w.refused(&shop, 1, Error::OverDay);
    // a new UTC day starts with a full allowance
    w.env.ledger().with_mut(|l| l.timestamp += DAY);
    assert_eq!(w.wallet.spent_today(), 0);
    w.wallet.pay(&shop, &50);
    for bad in [0, -5, i128::MIN] {
        w.refused(&shop, bad, Error::BadAmount);
    }
    w.refused(&shop, i128::MAX, Error::OverDay);
}

#[test]
fn respects_the_distance_the_owner_chose() {
    let w = world();
    let shop = w.shop();
    w.wallet.set_rules(&Rules { max_hops: 0, ..RULES });
    w.refused(&shop, 1, Error::TooFar);
    w.wallet.set_rules(&RULES);
    w.wallet.pay(&shop, &1);
}

#[test]
fn owner_can_approve_one_payment_to_a_stranger() {
    let w = world();
    let stranger = w.someone();
    w.wallet.approve(&stranger, &60);
    w.refused(&stranger, 61, Error::NotTrusted);
    w.wallet.pay(&stranger, &60);
    w.refused(&stranger, 1, Error::NotTrusted);
    // an approval never lifts the daily limit
    w.wallet.approve(&stranger, &500);
    w.refused(&stranger, 41, Error::OverDay);
}

#[test]
fn pause_stops_payments_but_not_the_owner() {
    let w = world();
    let shop = w.shop();
    w.wallet.pause(&true);
    w.refused(&shop, 1, Error::Paused);
    w.wallet.withdraw(&1_000);
    assert_eq!((w.token.balance(&w.owner), w.token.balance(&w.wallet.address)), (1_000, 0));
    w.wallet.pause(&false);
    assert_eq!(w.wallet.why(&shop, &1), 0);
}

#[test]
fn only_the_right_key_can_act() {
    let w = world();
    let shop = w.shop();
    let id = w.wallet.address.clone();
    // signed by `who`, for exactly this call
    let signed = |who: &Address, f: &'static str, args: soroban_sdk::Vec<soroban_sdk::Val>| {
        w.env.mock_auths(&[MockAuth { address: who, invoke: &MockAuthInvoke { contract: &id, fn_name: f, args, sub_invokes: &[] } }]);
    };
    signed(&w.owner, "pay", (shop.clone(), 1i128).into_val(&w.env));
    assert!(w.wallet.try_pay(&shop, &1).is_err());
    signed(&w.agent, "pay", (shop.clone(), 1i128).into_val(&w.env));
    assert!(w.wallet.try_pay(&shop, &1).is_ok());
    signed(&w.agent, "withdraw", (1i128,).into_val(&w.env));
    assert!(w.wallet.try_withdraw(&1).is_err());
    signed(&w.agent, "pause", (false,).into_val(&w.env));
    assert!(w.wallet.try_pause(&false).is_err());
    signed(&w.agent, "approve", (shop.clone(), 1i128).into_val(&w.env));
    assert!(w.wallet.try_approve(&shop, &1).is_err());
    signed(&w.agent, "set_agent", (shop.clone(),).into_val(&w.env));
    assert!(w.wallet.try_set_agent(&shop).is_err());
    signed(&w.agent, "set_rules", (RULES,).into_val(&w.env));
    assert!(w.wallet.try_set_rules(&RULES).is_err());
}

/// 2,000 random moves: whatever happens, no day spends over the limit and no stranger without approval is paid.
#[test]
fn random_moves_never_break_the_rules() {
    let w = world();
    StellarAssetClient::new(&w.env, &w.token.address).mint(&w.wallet.address, &1_000_000);
    w.env.cost_estimate().budget().reset_unlimited();
    let people: std::vec::Vec<Address> = (0..5).map(|i| if i < 2 { w.shop() } else { w.someone() }).collect();
    let (mut seed, mut spent, mut approved, mut paused) = (7u64, 0i128, [0i128; 5], false);
    let mut next = |n: u64| {
        seed ^= seed << 13;
        seed ^= seed >> 7;
        seed ^= seed << 17;
        seed % n
    };
    for _ in 0..2_000 {
        let (i, amount) = (next(5) as usize, next(70) as i128 - 3);
        match next(20) {
            0 => {
                w.env.ledger().with_mut(|l| l.timestamp += DAY);
                spent = 0;
            }
            1 => {
                paused = next(3) == 0;
                w.wallet.pause(&paused);
            }
            2 if amount > 0 => {
                w.wallet.approve(&people[i], &amount);
                approved[i] = amount;
            }
            _ => {
                let before = w.token.balance(&people[i]);
                if w.wallet.try_pay(&people[i], &amount).is_ok() {
                    assert!(!paused && amount > 0 && (i < 2 && amount <= 50 || amount <= approved[i]));
                    spent += amount;
                    approved[i] = 0;
                    assert_eq!(w.token.balance(&people[i]), before + amount);
                } else {
                    assert_eq!(w.token.balance(&people[i]), before);
                }
                assert!(spent <= 100 && w.wallet.spent_today() == spent);
            }
        }
    }
}
