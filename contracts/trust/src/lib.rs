//! Orbit Trust: a small web of trust on Soroban.
//! Seeds are trusted. Anyone else is trusted once 2 trusted accounts vouch for them.
//! Each account can hold only 3 active vouches, so a bot ring that never reaches a seed stays untrusted.
#![no_std]
use soroban_sdk::{
    contract, contractevent, contracterror, contractimpl, contracttype, panic_with_error, Address, Env, Map, Vec,
};

pub const MAX_VOUCHES: u32 = 3;
pub const THRESHOLD: u32 = 2;

#[contracttype]
#[derive(Clone)]
enum Key {
    Admin,
    Seeds,   // Vec<Address>
    Got,     // Map<Address, Vec<Address>>: vouchee -> who vouches for it
    Given,   // Map<Address, Vec<Address>>: voucher -> who it vouches for
    Trusted, // Map<Address, u32>: trusted address -> hops from a seed
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    SelfVouch = 1,
    LimitReached = 2,
    AlreadyVouched = 3,
    NotVouched = 4,
}

/// Events, so indexers and UIs can follow the web of trust live.
#[contractevent]
pub struct Vouched {
    #[topic]
    pub from: Address,
    pub to: Address,
}

#[contractevent]
pub struct Unvouched {
    #[topic]
    pub from: Address,
    pub to: Address,
}

#[contractevent]
pub struct Trusted {
    #[topic]
    pub addr: Address,
}

#[contractevent]
pub struct Untrusted {
    #[topic]
    pub addr: Address,
}

#[contract]
pub struct OrbitTrust;

#[contractimpl]
impl OrbitTrust {
    /// The admin manages seeds and is the first seed, so the web has a root from the start.
    pub fn __constructor(env: Env, admin: Address) {
        let s = env.storage().instance();
        s.set(&Key::Admin, &admin);
        s.set(&Key::Seeds, &Vec::from_array(&env, [admin]));
        recompute(&env);
    }

    pub fn vouch(env: Env, from: Address, to: Address) {
        from.require_auth();
        if from == to {
            panic_with_error!(&env, Error::SelfVouch);
        }
        let mut given = map(&env, Key::Given);
        let mine = given.get(from.clone()).unwrap_or(Vec::new(&env));
        if mine.contains(&to) {
            panic_with_error!(&env, Error::AlreadyVouched);
        }
        if mine.len() >= MAX_VOUCHES {
            panic_with_error!(&env, Error::LimitReached);
        }
        let mut got = map(&env, Key::Got);
        given.set(from.clone(), push(mine, to.clone()));
        got.set(to.clone(), push(got.get(to.clone()).unwrap_or(Vec::new(&env)), from.clone()));
        save(&env, given, got);
        Vouched { from, to }.publish(&env);
    }

    pub fn unvouch(env: Env, from: Address, to: Address) {
        from.require_auth();
        let mut given = map(&env, Key::Given);
        let mut got = map(&env, Key::Got);
        let mine = given.get(from.clone()).unwrap_or(Vec::new(&env));
        if !mine.contains(&to) {
            panic_with_error!(&env, Error::NotVouched);
        }
        given.set(from.clone(), without(mine, &to));
        got.set(to.clone(), without(got.get(to.clone()).unwrap_or(Vec::new(&env)), &from));
        save(&env, given, got);
        Unvouched { from, to }.publish(&env);
    }

    pub fn add_seed(env: Env, addr: Address) {
        admin(&env).require_auth();
        let mut seeds = seeds(&env);
        if !seeds.contains(&addr) {
            seeds.push_back(addr);
            env.storage().instance().set(&Key::Seeds, &seeds);
            recompute(&env);
        }
    }

    pub fn remove_seed(env: Env, addr: Address) {
        admin(&env).require_auth();
        let seeds = without(seeds(&env), &addr);
        env.storage().instance().set(&Key::Seeds, &seeds);
        recompute(&env);
    }

    /// For other contracts: is this account a seed or vouched for by enough trusted accounts?
    pub fn is_trusted(env: Env, addr: Address) -> bool {
        map::<u32>(&env, Key::Trusted).contains_key(addr)
    }

    /// Distance from the nearest seed (0 = seed), or -1 when not trusted.
    pub fn hops(env: Env, addr: Address) -> i32 {
        map::<u32>(&env, Key::Trusted).get(addr).map(|h| h as i32).unwrap_or(-1)
    }

    pub fn vouchers(env: Env, addr: Address) -> Vec<Address> {
        map(&env, Key::Got).get(addr).unwrap_or(Vec::new(&env))
    }

    pub fn vouched_for(env: Env, addr: Address) -> Vec<Address> {
        map(&env, Key::Given).get(addr).unwrap_or(Vec::new(&env))
    }

    pub fn seeds(env: Env) -> Vec<Address> {
        seeds(&env)
    }

    pub fn trusted(env: Env) -> Map<Address, u32> {
        map(&env, Key::Trusted)
    }
}

fn admin(env: &Env) -> Address {
    env.storage().instance().get(&Key::Admin).unwrap()
}

fn seeds(env: &Env) -> Vec<Address> {
    env.storage().instance().get(&Key::Seeds).unwrap_or(Vec::new(env))
}

fn map<V: soroban_sdk::TryFromVal<Env, soroban_sdk::Val> + soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(
    env: &Env,
    k: Key,
) -> Map<Address, V> {
    env.storage().instance().get(&k).unwrap_or(Map::new(env))
}

fn push(mut v: Vec<Address>, a: Address) -> Vec<Address> {
    v.push_back(a);
    v
}

fn without(v: Vec<Address>, a: &Address) -> Vec<Address> {
    let mut out = Vec::new(v.env());
    for x in v.iter() {
        if &x != a {
            out.push_back(x);
        }
    }
    out
}

fn save(env: &Env, given: Map<Address, Vec<Address>>, got: Map<Address, Vec<Address>>) {
    let s = env.storage().instance();
    s.set(&Key::Given, &given);
    s.set(&Key::Got, &got);
    recompute(env);
}

/// Rebuild the trusted set from the seeds, one hop at a time, and emit an event for every status change.
// shortcut: whole graph in instance storage with a full recompute per change; fine for a few hundred accounts, move to per-account entries + incremental updates before real scale.
fn recompute(env: &Env) {
    let got: Map<Address, Vec<Address>> = map(env, Key::Got);
    let before: Map<Address, u32> = map(env, Key::Trusted);
    let mut t: Map<Address, u32> = Map::new(env);
    for s in seeds(env).iter() {
        t.set(s, 0);
    }
    let mut hop = 1u32;
    loop {
        let mut add = Vec::new(env);
        for (k, vs) in got.iter() {
            if t.contains_key(k.clone()) {
                continue;
            }
            let n = vs.iter().filter(|a| t.get(a.clone()).map_or(false, |h| h < hop)).count() as u32;
            if n >= THRESHOLD {
                add.push_back(k);
            }
        }
        if add.is_empty() {
            break;
        }
        for k in add.iter() {
            t.set(k, hop);
        }
        hop += 1;
    }
    for (k, _) in t.iter() {
        if !before.contains_key(k.clone()) {
            Trusted { addr: k }.publish(env);
        }
    }
    for (k, _) in before.iter() {
        if !t.contains_key(k.clone()) {
            Untrusted { addr: k }.publish(env);
        }
    }
    let s = env.storage().instance();
    s.set(&Key::Trusted, &t);
    s.extend_ttl(100_000, 500_000);
}

#[cfg(test)]
mod test;
