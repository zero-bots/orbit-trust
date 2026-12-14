//! Trusted-only airdrop: each account that Orbit Trust marks as trusted can claim once, until the end time.
//! After the end (or an early `close`), the admin withdraws whatever is left.
#![no_std]
use soroban_sdk::{contract, contractevent, contractclient, contracterror, contractimpl, contracttype, panic_with_error, token, Address, Env};

#[contractclient(name = "TrustClient")]
pub trait Trust {
    fn is_trusted(env: Env, addr: Address) -> bool;
}

#[contracttype]
enum Key {
    Admin,
    End,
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
    Ended = 3,
    NotEnded = 4,
}

#[contractevent]
pub struct Claimed {
    #[topic]
    pub who: Address,
    pub amount: i128,
}

#[contractevent]
pub struct Withdrawn {
    #[topic]
    pub to: Address,
    pub amount: i128,
}

const TTL_THRESHOLD: u32 = 120_960; // ~7 days
const TTL_EXTEND: u32 = 518_400; // ~30 days

#[contract]
pub struct TrustedAirdrop;

#[contractimpl]
impl TrustedAirdrop {
    /// Fund this contract with `token` after deploying it; every trusted account can then claim `amount` once,
    /// until `end` (a ledger timestamp in seconds).
    pub fn __constructor(env: Env, admin: Address, trust: Address, token: Address, amount: i128, end: u64) {
        assert!(amount > 0, "amount must be positive");
        let s = env.storage().instance();
        s.set(&Key::Admin, &admin);
        s.set(&Key::End, &end);
        s.set(&Key::Trust, &trust);
        s.set(&Key::Token, &token);
        s.set(&Key::Amount, &amount);
    }

    pub fn claim(env: Env, who: Address) -> i128 {
        who.require_auth();
        if Self::ended(env.clone()) {
            panic_with_error!(&env, Error::Ended);
        }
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
        env.storage().persistent().extend_ttl(&k, TTL_THRESHOLD, TTL_EXTEND);
        let amount: i128 = s.get(&Key::Amount).unwrap();
        let token: Address = s.get(&Key::Token).unwrap();
        token::Client::new(&env, &token).transfer(&env.current_contract_address(), &who, &amount);
        s.set(&Key::Count, &(Self::claims(env.clone()) + 1));
        s.extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        Claimed { who, amount }.publish(&env);
        amount
    }

    /// Admin: end the airdrop now (for example if bots got trusted and start draining it).
    pub fn close(env: Env) {
        let s = env.storage().instance();
        s.get::<_, Address>(&Key::Admin).unwrap().require_auth();
        let now = env.ledger().timestamp();
        if now < Self::end(env.clone()) {
            s.set(&Key::End, &now);
        }
    }

    /// Admin: after the end, send everything left to `to`. Returns the amount.
    pub fn withdraw(env: Env, to: Address) -> i128 {
        let s = env.storage().instance();
        s.get::<_, Address>(&Key::Admin).unwrap().require_auth();
        if !Self::ended(env.clone()) {
            panic_with_error!(&env, Error::NotEnded);
        }
        let token = token::Client::new(&env, &s.get::<_, Address>(&Key::Token).unwrap());
        let amount = token.balance(&env.current_contract_address());
        if amount > 0 {
            token.transfer(&env.current_contract_address(), &to, &amount);
        }
        Withdrawn { to, amount }.publish(&env);
        amount
    }

    pub fn end(env: Env) -> u64 {
        env.storage().instance().get(&Key::End).unwrap()
    }

    pub fn ended(env: Env) -> bool {
        env.ledger().timestamp() >= Self::end(env.clone())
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
    use soroban_sdk::{
        testutils::{Address as _, Ledger},
        token::StellarAssetClient,
    };

    const END: u64 = 1_000_000;

    #[test]
    fn only_trusted_claim_once() {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let trust_id = env.register(orbit::WASM, (admin.clone(),));
        let trust = orbit::Client::new(&env, &trust_id);
        let sac = env.register_stellar_asset_contract_v2(admin.clone());
        let drop_id = env.register(TrustedAirdrop, (admin.clone(), trust_id.clone(), sac.address(), 100i128, END));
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

        // after the end: no more claims, the admin takes the rest back
        let late = Address::generate(&env);
        trust.vouch(&admin, &late);
        trust.vouch(&seed2, &late);
        assert_eq!(drop.try_withdraw(&admin), Err(Ok(Error::NotEnded.into())));
        env.ledger().set_timestamp(END);
        assert_eq!(drop.try_claim(&late), Err(Ok(Error::Ended.into())));
        assert_eq!(drop.withdraw(&admin), 900);
        assert_eq!(tok.balance(&admin), 900);
        assert_eq!(tok.balance(&drop_id), 0);
        assert!(drop.has_claimed(&human) && !drop.has_claimed(&late));
    }

    #[test]
    fn admin_can_close_early_and_only_admin_withdraws() {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let trust_id = env.register(orbit::WASM, (admin.clone(),));
        let sac = env.register_stellar_asset_contract_v2(admin.clone());
        let drop_id = env.register(TrustedAirdrop, (admin.clone(), trust_id, sac.address(), 100i128, END));
        StellarAssetClient::new(&env, &sac.address()).mint(&drop_id, &500);
        let drop = TrustedAirdropClient::new(&env, &drop_id);
        env.ledger().set_timestamp(10);
        assert!(!drop.ended());
        drop.close();
        assert!(drop.ended());
        assert_eq!(drop.end(), 10);
        assert_eq!(drop.try_claim(&admin), Err(Ok(Error::Ended.into())));
        let to = Address::generate(&env);
        assert_eq!(drop.withdraw(&to), 500);
        assert_eq!(drop.withdraw(&to), 0, "nothing left");
        // without the admin's signature, withdraw fails
        env.set_auths(&[]);
        assert!(drop.try_withdraw(&to).is_err());
    }
}
