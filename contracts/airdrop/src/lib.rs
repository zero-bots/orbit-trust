//! Trusted-only airdrop: each account that Orbit Trust marks as trusted can claim once.
#![no_std]
use soroban_sdk::{contract, contractevent, contractclient, contracterror, contractimpl, contracttype, panic_with_error, token, Address, Env};

#[contractclient(name = "TrustClient")]
pub trait Trust {
    fn is_trusted(env: Env, addr: Address) -> bool;
}

#[contracttype]
enum Key {
    Trust,
    Token,
    Amount,
    Claimed(Address),
    Count,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotTrusted = 1,
    AlreadyClaimed = 2,
}

#[contractevent]
pub struct Claimed {
    #[topic]
    pub who: Address,
    pub amount: i128,
}

#[contract]
pub struct TrustedAirdrop;

#[contractimpl]
impl TrustedAirdrop {
    /// Fund this contract with `token` after deploying it; every trusted account can then claim `amount` once.
    pub fn __constructor(env: Env, trust: Address, token: Address, amount: i128) {
        assert!(amount > 0, "amount must be positive");
        let s = env.storage().instance();
        s.set(&Key::Trust, &trust);
        s.set(&Key::Token, &token);
        s.set(&Key::Amount, &amount);
    }

    pub fn claim(env: Env, who: Address) -> i128 {
        who.require_auth();
        let s = env.storage().instance();
        let trust: Address = s.get(&Key::Trust).unwrap();
        if !TrustClient::new(&env, &trust).is_trusted(&who) {
            panic_with_error!(&env, Error::NotTrusted);
        }
        let k = Key::Claimed(who.clone());
        if env.storage().persistent().has(&k) {
            panic_with_error!(&env, Error::AlreadyClaimed);
        }
        env.storage().persistent().set(&k, &true);
        let amount: i128 = s.get(&Key::Amount).unwrap();
        let token: Address = s.get(&Key::Token).unwrap();
        token::Client::new(&env, &token).transfer(&env.current_contract_address(), &who, &amount);
        s.set(&Key::Count, &(Self::claims(env.clone()) + 1));
        Claimed { who, amount }.publish(&env);
        amount
    }

    pub fn has_claimed(env: Env, who: Address) -> bool {
        env.storage().persistent().has(&Key::Claimed(who))
    }

    pub fn claims(env: Env) -> u32 {
        env.storage().instance().get(&Key::Count).unwrap_or(0)
    }
}

#[cfg(test)]
mod test {
    extern crate std;
    use super::*;
    // The real Orbit Trust contract, built first with `stellar contract build --package orbit-trust`.
    mod orbit {
        soroban_sdk::contractimport!(file = "../../target/wasm32v1-none/release/orbit_trust.wasm");
    }
    use soroban_sdk::{testutils::Address as _, token::StellarAssetClient};

    #[test]
    fn only_trusted_claim_once() {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let trust_id = env.register(orbit::WASM, (admin.clone(),));
        let trust = orbit::Client::new(&env, &trust_id);
        let sac = env.register_stellar_asset_contract_v2(admin.clone());
        let drop_id = env.register(TrustedAirdrop, (trust_id.clone(), sac.address(), 100i128));
        StellarAssetClient::new(&env, &sac.address()).mint(&drop_id, &1_000);
        let drop = TrustedAirdropClient::new(&env, &drop_id);
        let tok = token::Client::new(&env, &sac.address());

        let seed2 = Address::generate(&env);
        let human = Address::generate(&env);
        let bot = Address::generate(&env);
        trust.add_seed(&seed2);
        trust.vouch(&admin, &human);
        trust.vouch(&seed2, &human);

        assert_eq!(drop.claim(&human), 100);
        assert_eq!(tok.balance(&human), 100);
        assert_eq!(drop.try_claim(&human), Err(Ok(Error::AlreadyClaimed.into())));
        assert_eq!(drop.try_claim(&bot), Err(Ok(Error::NotTrusted.into())));
        assert_eq!(drop.claims(), 1);
        assert_eq!(tok.balance(&drop_id), 900);
    }
}
