//! Trust Pay: a token transfer that only goes through when Orbit Trust knows the payee.
//! The payer picks how far from a seed a payee may be (`max_hops`). If the payee is too far or not trusted, the whole
//! transaction fails and no money moves. The contract has no admin, never holds funds and keeps no balances.
#![no_std]
use soroban_sdk::{contract, contractclient, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token, Address, Env, Vec};

#[contractclient(name = "TrustClient")]
pub trait Trust {
    /// 0 for a seed, n for an account trusted at n hops, -1 when not trusted.
    fn hops(env: Env, addr: Address) -> i32;
}

/// Most payees in one `pay_many`, so a batch stays well inside the network's per-transaction limits.
pub const MAX_BATCH: u32 = 20;

const TTL_THRESHOLD: u32 = 120_960; // ~7 days of 5 s ledgers
const TTL_EXTEND: u32 = 518_400; // ~30 days

#[contracttype]
enum Key {
    Trust,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The payee is not in the web of trust.
    NotTrusted = 1,
    /// The payee is trusted, but further from a seed than the payer allows.
    TooFar = 2,
    /// The amount must be positive.
    BadAmount = 3,
    /// `pay_many` needs 1 to MAX_BATCH payees.
    BadBatch = 4,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Payment {
    pub to: Address,
    pub amount: i128,
}

/// A payment that passed the check, with the payee's distance at that moment.
#[contractevent]
pub struct Paid {
    #[topic]
    pub from: Address,
    #[topic]
    pub to: Address,
    pub token: Address,
    pub amount: i128,
    pub hops: u32,
}

#[contract]
pub struct TrustPay;

#[contractimpl]
impl TrustPay {
    /// `trust` is the Orbit Trust contract to ask. It can't be changed later.
    pub fn __constructor(env: Env, trust: Address) {
        env.storage().instance().set(&Key::Trust, &trust);
    }

    /// Send `amount` of `token` to `to`, only if `to` is at most `max_hops` from a seed. Returns the payee's hops.
    pub fn pay(env: Env, from: Address, to: Address, token: Address, amount: i128, max_hops: u32) -> u32 {
        from.require_auth();
        let hops = send(&env, &from, &to, &token, amount, max_hops);
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        hops
    }

    /// Pay several payees in one transaction. If one payee fails the check, nobody is paid.
    pub fn pay_many(env: Env, from: Address, token: Address, payments: Vec<Payment>, max_hops: u32) {
        from.require_auth();
        if payments.is_empty() || payments.len() > MAX_BATCH {
            panic_with_error!(&env, Error::BadBatch);
        }
        for p in payments.iter() {
            send(&env, &from, &p.to, &token, p.amount, max_hops);
        }
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
    }

    /// Would `pay` accept this payee? Free to simulate before signing.
    pub fn allowed(env: Env, to: Address, max_hops: u32) -> bool {
        matches!(u32::try_from(hops(&env, &to)), Ok(h) if h <= max_hops)
    }

    /// The Orbit Trust contract this one asks.
    pub fn trust(env: Env) -> Address {
        env.storage().instance().get(&Key::Trust).unwrap()
    }
}

fn hops(env: &Env, to: &Address) -> i32 {
    TrustClient::new(env, &TrustPay::trust(env.clone())).hops(to)
}

fn send(env: &Env, from: &Address, to: &Address, token: &Address, amount: i128, max_hops: u32) -> u32 {
    if amount <= 0 {
        panic_with_error!(env, Error::BadAmount);
    }
    let Ok(hops) = u32::try_from(hops(env, to)) else { panic_with_error!(env, Error::NotTrusted) };
    if hops > max_hops {
        panic_with_error!(env, Error::TooFar);
    }
    token::Client::new(env, token).transfer(from, to, &amount);
    Paid { from: from.clone(), to: to.clone(), token: token.clone(), amount, hops }.publish(env);
    hops
}

#[cfg(test)]
mod test;
