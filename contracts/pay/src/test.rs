extern crate std;
use super::*;
// The real Orbit Trust contract, built first with `stellar contract build --package orbit-trust`.
mod orbit {
    soroban_sdk::contractimport!(file = "../../target/wasm32v1-none/release/orbit_trust.wasm");
}
use soroban_sdk::{testutils::Address as _, token::StellarAssetClient, vec};

struct World<'a> {
    env: Env,
    trust: orbit::Client<'a>,
    pay: TrustPayClient<'a>,
    token: token::Client<'a>,
    seeds: [Address; 2],
    agent: Address,
}

/// Two seeds, a funded agent that nobody vouched for, and Trust Pay pointed at the real trust contract.
fn world<'a>() -> World<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let seeds = [Address::generate(&env), Address::generate(&env)];
    let trust_id = env.register(orbit::WASM, (seeds[0].clone(),));
    let trust = orbit::Client::new(&env, &trust_id);
    trust.add_seed(&seeds[1]);
    let sac = env.register_stellar_asset_contract_v2(seeds[0].clone());
    let agent = Address::generate(&env);
    StellarAssetClient::new(&env, &sac.address()).mint(&agent, &1_000);
    let pay_id = env.register(TrustPay, (trust_id,));
    let (pay, token) = (TrustPayClient::new(&env, &pay_id), token::Client::new(&env, &sac.address()));
    World { env, trust, pay, token, seeds, agent }
}

impl World<'_> {
    fn someone(&self) -> Address {
        Address::generate(&self.env)
    }
    fn vouched_by(&self, a: &Address, b: &Address) -> Address {
        let x = self.someone();
        self.trust.vouch(a, &x);
        self.trust.vouch(b, &x);
        x
    }
}

#[test]
fn pays_a_trusted_payee_and_refuses_a_stranger() {
    let w = world();
    let shop = w.vouched_by(&w.seeds[0], &w.seeds[1]);
    let stranger = w.someone();
    assert_eq!(w.pay.pay(&w.agent, &shop, &w.token.address, &100, &4), 1);
    assert_eq!(w.token.balance(&shop), 100);
    assert_eq!(w.pay.try_pay(&w.agent, &stranger, &w.token.address, &100, &4), Err(Ok(Error::NotTrusted.into())));
    assert_eq!((w.token.balance(&stranger), w.token.balance(&w.agent)), (0, 900));
    assert!(w.pay.allowed(&shop, &4) && !w.pay.allowed(&stranger, &4));
}

#[test]
fn payer_chooses_how_far_trust_reaches() {
    let w = world();
    let near = w.vouched_by(&w.seeds[0], &w.seeds[1]);
    let far = w.vouched_by(&w.seeds[0], &near);
    assert_eq!(w.trust.hops(&far), 2);
    assert_eq!(w.pay.try_pay(&w.agent, &far, &w.token.address, &10, &1), Err(Ok(Error::TooFar.into())));
    assert_eq!(w.pay.pay(&w.agent, &far, &w.token.address, &10, &2), 2);
    // max_hops 0 means seeds only
    assert_eq!(w.pay.try_pay(&w.agent, &near, &w.token.address, &10, &0), Err(Ok(Error::TooFar.into())));
    assert_eq!(w.pay.pay(&w.agent, &w.seeds[0], &w.token.address, &10, &0), 0);
}

#[test]
fn a_bot_ring_never_gets_paid() {
    let w = world();
    let bots: std::vec::Vec<Address> = (0..4).map(|_| w.someone()).collect();
    for a in &bots {
        for b in &bots {
            if a != b {
                w.trust.vouch(a, b);
            }
        }
    }
    for b in &bots {
        assert_eq!(w.pay.try_pay(&w.agent, b, &w.token.address, &1, &4), Err(Ok(Error::NotTrusted.into())));
    }
    assert_eq!(w.token.balance(&w.agent), 1_000);
}

#[test]
fn taking_back_a_vouch_stops_the_next_payment() {
    let w = world();
    let shop = w.vouched_by(&w.seeds[0], &w.seeds[1]);
    w.pay.pay(&w.agent, &shop, &w.token.address, &100, &4);
    w.trust.unvouch(&w.seeds[1], &shop);
    assert_eq!(w.pay.try_pay(&w.agent, &shop, &w.token.address, &100, &4), Err(Ok(Error::NotTrusted.into())));
    assert_eq!(w.token.balance(&shop), 100);
}

#[test]
fn a_batch_pays_everyone_or_nobody() {
    let w = world();
    let a = w.vouched_by(&w.seeds[0], &w.seeds[1]);
    let b = w.vouched_by(&w.seeds[0], &w.seeds[1]);
    let p = |to: &Address, amount| Payment { to: to.clone(), amount };
    let bad = vec![&w.env, p(&a, 50), p(&w.someone(), 50), p(&b, 50)];
    assert_eq!(w.pay.try_pay_many(&w.agent, &w.token.address, &bad, &4), Err(Ok(Error::NotTrusted.into())));
    assert_eq!((w.token.balance(&a), w.token.balance(&b), w.token.balance(&w.agent)), (0, 0, 1_000));
    w.pay.pay_many(&w.agent, &w.token.address, &vec![&w.env, p(&a, 50), p(&b, 70)], &4);
    assert_eq!((w.token.balance(&a), w.token.balance(&b), w.token.balance(&w.agent)), (50, 70, 880));
}

#[test]
fn bad_input_and_missing_signature_are_refused() {
    let w = world();
    let shop = w.vouched_by(&w.seeds[0], &w.seeds[1]);
    for amount in [0, -5] {
        assert_eq!(w.pay.try_pay(&w.agent, &shop, &w.token.address, &amount, &4), Err(Ok(Error::BadAmount.into())));
    }
    assert_eq!(w.pay.try_pay_many(&w.agent, &w.token.address, &Vec::new(&w.env), &4), Err(Ok(Error::BadBatch.into())));
    let mut many = Vec::new(&w.env);
    for _ in 0..=MAX_BATCH {
        many.push_back(Payment { to: shop.clone(), amount: 1 });
    }
    assert_eq!(w.pay.try_pay_many(&w.agent, &w.token.address, &many, &4), Err(Ok(Error::BadBatch.into())));
    // an overdraft fails inside the token, nothing moves
    assert!(w.pay.try_pay(&w.agent, &shop, &w.token.address, &5_000, &4).is_err());
    // without the payer's signature nothing moves
    w.env.set_auths(&[]);
    assert!(w.pay.try_pay(&w.agent, &shop, &w.token.address, &10, &4).is_err());
    assert_eq!((w.token.balance(&shop), w.token.balance(&w.agent)), (0, 1_000));
}

#[test]
fn a_full_batch_works() {
    let w = world();
    let shop = w.vouched_by(&w.seeds[0], &w.seeds[1]);
    let mut many = Vec::new(&w.env);
    for _ in 0..MAX_BATCH {
        many.push_back(Payment { to: shop.clone(), amount: 1 });
    }
    w.pay.pay_many(&w.agent, &w.token.address, &many, &1);
    assert_eq!(w.token.balance(&shop), MAX_BATCH as i128);
}
