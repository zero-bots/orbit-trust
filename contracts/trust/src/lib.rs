//! Orbit Trust: a small web of trust on Soroban.
//! Seeds are trusted. Anyone else is trusted once 2 trusted accounts vouch for them, at most MAX_HOPS from a seed.
//! Each account can hold only 3 active vouches, so a bot ring that never reaches a seed stays untrusted.
//!
//! Storage: every account has its own persistent entries (vouchers in, vouches out, hops), so `is_trusted`
//! reads one entry however big the graph grows. A change only re-evaluates the accounts it can reach.
#![no_std]
use soroban_sdk::{
    contract, contractevent, contracterror, contractimpl, contracttype, panic_with_error, Address, Env, Vec,
};

/// Active vouches one account can give.
pub const MAX_VOUCHES: u32 = 3;
/// Trusted vouchers needed to become trusted.
pub const THRESHOLD: u32 = 2;
/// Furthest an account can be from a seed and still be trusted. Bounds how far colluders can lift a farm.
pub const MAX_HOPS: u32 = 4;
/// Most vouchers one account can receive (bounds entry size and the work of one update).
pub const MAX_VOUCHERS: u32 = 32;
/// Most seeds the admin can set.
pub const MAX_SEEDS: u32 = 50;
/// Largest page the `page` view returns.
pub const MAX_PAGE: u32 = 25;

// Persistent entries live about 30 days after their last write; any later write or `stellar contract extend` renews them.
// An archived entry is restored (not lost) by the next transaction that touches it, or with `stellar contract restore`.
const TTL_THRESHOLD: u32 = 120_960; // ~7 days of 5 s ledgers
const TTL_EXTEND: u32 = 518_400; // ~30 days

#[contracttype]
#[derive(Clone)]
enum Key {
    // instance (small and fixed-size)
    Admin,
    Seeds,    // Vec<Address>, at most MAX_SEEDS
    Members,  // u32: size of the member index
    TrustedN, // u32: number of trusted accounts
    // persistent, one entry per account
    Got(Address),   // Vec<Address>: who vouches for this account (at most MAX_VOUCHERS)
    Given(Address), // Vec<Address>: who this account vouches for (at most MAX_VOUCHES)
    Hops(Address),  // u32: hops from a seed; present only while trusted
    Idx(Address),   // u32: position in the member index
    Member(u32),    // Address
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    SelfVouch = 1,
    LimitReached = 2,
    AlreadyVouched = 3,
    NotVouched = 4,
    /// The vouchee already has MAX_VOUCHERS vouchers and none can be evicted for this voucher.
    VouchersFull = 5,
    TooManySeeds = 6,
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
    pub hops: u32,
}

#[contractevent]
pub struct Untrusted {
    #[topic]
    pub addr: Address,
}

#[contractevent]
pub struct AdminChanged {
    pub old: Address,
    pub new: Address,
}

#[contract]
pub struct OrbitTrust;

#[contractimpl]
impl OrbitTrust {
    /// The admin manages seeds and is the first seed, so the web has a root from the start.
    pub fn __constructor(env: Env, admin: Address) {
        let s = env.storage().instance();
        s.set(&Key::Admin, &admin);
        s.set(&Key::Seeds, &Vec::from_array(&env, [admin.clone()]));
        member(&env, &admin);
        update(&env, admin);
    }

    pub fn vouch(env: Env, from: Address, to: Address) {
        from.require_auth();
        if from == to {
            panic_with_error!(&env, Error::SelfVouch);
        }
        let mut mine = list(&env, Key::Given(from.clone()));
        if mine.contains(&to) {
            panic_with_error!(&env, Error::AlreadyVouched);
        }
        if mine.len() >= MAX_VOUCHES {
            panic_with_error!(&env, Error::LimitReached);
        }
        let mut got = list(&env, Key::Got(to.clone()));
        if got.len() >= MAX_VOUCHERS {
            // Anti-griefing: bots can't fill someone's list to lock real people out. A trusted voucher evicts an
            // untrusted one (which changes nothing about `to`'s trust); an untrusted voucher is refused.
            let victim = if hops(&env, &from).is_some() { got.iter().find(|v| hops(&env, v).is_none()) } else { None };
            let Some(v) = victim else { panic_with_error!(&env, Error::VouchersFull) };
            got = without(got, &v);
            save(&env, Key::Given(v.clone()), without(list(&env, Key::Given(v.clone())), &to));
            Unvouched { from: v, to: to.clone() }.publish(&env);
        }
        mine.push_back(to.clone());
        got.push_back(from.clone());
        save(&env, Key::Given(from.clone()), mine);
        save(&env, Key::Got(to.clone()), got);
        member(&env, &from);
        member(&env, &to);
        Vouched { from, to: to.clone() }.publish(&env);
        update(&env, to);
    }

    pub fn unvouch(env: Env, from: Address, to: Address) {
        from.require_auth();
        let mine = list(&env, Key::Given(from.clone()));
        if !mine.contains(&to) {
            panic_with_error!(&env, Error::NotVouched);
        }
        save(&env, Key::Given(from.clone()), without(mine, &to));
        save(&env, Key::Got(to.clone()), without(list(&env, Key::Got(to.clone())), &from));
        Unvouched { from, to: to.clone() }.publish(&env);
        update(&env, to);
    }

    pub fn add_seed(env: Env, addr: Address) {
        admin(&env).require_auth();
        let mut seeds = seeds(&env);
        if !seeds.contains(&addr) {
            if seeds.len() >= MAX_SEEDS {
                panic_with_error!(&env, Error::TooManySeeds);
            }
            seeds.push_back(addr.clone());
            env.storage().instance().set(&Key::Seeds, &seeds);
            member(&env, &addr);
            update(&env, addr);
        }
    }

    pub fn remove_seed(env: Env, addr: Address) {
        admin(&env).require_auth();
        env.storage().instance().set(&Key::Seeds, &without(seeds(&env), &addr));
        update(&env, addr);
    }

    /// Hand the admin role to `new`. Both sign, so a typo can't lock the contract.
    pub fn set_admin(env: Env, new: Address) {
        let old = admin(&env);
        old.require_auth();
        new.require_auth();
        env.storage().instance().set(&Key::Admin, &new);
        AdminChanged { old, new }.publish(&env);
    }

    /// For other contracts: is this account a seed or vouched for by enough trusted accounts? One storage read.
    pub fn is_trusted(env: Env, addr: Address) -> bool {
        env.storage().persistent().has(&Key::Hops(addr))
    }

    /// Distance from the nearest seed (0 = seed), or -1 when not trusted.
    pub fn hops(env: Env, addr: Address) -> i32 {
        hops(&env, &addr).map(|h| h as i32).unwrap_or(-1)
    }

    pub fn vouchers(env: Env, addr: Address) -> Vec<Address> {
        list(&env, Key::Got(addr))
    }

    pub fn vouched_for(env: Env, addr: Address) -> Vec<Address> {
        list(&env, Key::Given(addr))
    }

    pub fn seeds(env: Env) -> Vec<Address> {
        seeds(&env)
    }

    pub fn admin(env: Env) -> Address {
        admin(&env)
    }

    /// Size of the member index: every account that vouched, was vouched for or was made a seed.
    pub fn members(env: Env) -> u32 {
        env.storage().instance().get(&Key::Members).unwrap_or(0)
    }

    pub fn trusted_count(env: Env) -> u32 {
        env.storage().instance().get(&Key::TrustedN).unwrap_or(0)
    }

    /// Members `start..start+limit` (limit capped at MAX_PAGE) as (address, hops or -1, vouchers), for UIs.
    pub fn page(env: Env, start: u32, limit: u32) -> Vec<(Address, i32, Vec<Address>)> {
        let end = Self::members(env.clone()).min(start.saturating_add(limit.min(MAX_PAGE)));
        let mut out = Vec::new(&env);
        for i in start..end {
            let a: Address = env.storage().persistent().get(&Key::Member(i)).unwrap();
            out.push_back((a.clone(), Self::hops(env.clone(), a.clone()), list(&env, Key::Got(a))));
        }
        out
    }
}

fn admin(env: &Env) -> Address {
    env.storage().instance().get(&Key::Admin).unwrap()
}

fn seeds(env: &Env) -> Vec<Address> {
    env.storage().instance().get(&Key::Seeds).unwrap_or(Vec::new(env))
}

fn hops(env: &Env, a: &Address) -> Option<u32> {
    env.storage().persistent().get(&Key::Hops(a.clone()))
}

fn list(env: &Env, k: Key) -> Vec<Address> {
    env.storage().persistent().get(&k).unwrap_or(Vec::new(env))
}

/// Write a list, or delete the entry when it is empty so vouch/unvouch cycles leave no garbage.
fn save(env: &Env, k: Key, v: Vec<Address>) {
    let p = env.storage().persistent();
    if v.is_empty() {
        p.remove(&k);
    } else {
        p.set(&k, &v);
        p.extend_ttl(&k, TTL_THRESHOLD, TTL_EXTEND);
    }
}

fn member(env: &Env, a: &Address) {
    let p = env.storage().persistent();
    let k = Key::Idx(a.clone());
    if !p.has(&k) {
        let n: u32 = env.storage().instance().get(&Key::Members).unwrap_or(0);
        p.set(&k, &n);
        p.set(&Key::Member(n), a);
        p.extend_ttl(&k, TTL_THRESHOLD, TTL_EXTEND);
        p.extend_ttl(&Key::Member(n), TTL_THRESHOLD, TTL_EXTEND);
        env.storage().instance().set(&Key::Members, &(n + 1));
    }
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

/// What `a`'s hops should be, given its vouchers' current hops: 0 for a seed, else 1 + the second-smallest
/// hops among its trusted vouchers (THRESHOLD = 2), if that is within MAX_HOPS; otherwise untrusted.
fn calc(env: &Env, seeds: &Vec<Address>, a: &Address) -> Option<u32> {
    if seeds.contains(a) {
        return Some(0);
    }
    let (mut m1, mut m2) = (u32::MAX, u32::MAX);
    for v in list(env, Key::Got(a.clone())).iter() {
        if let Some(h) = hops(env, &v) {
            if h < m1 {
                m2 = m1;
                m1 = h;
            } else if h < m2 {
                m2 = h;
            }
        }
    }
    if m2 < MAX_HOPS { Some(m2 + 1) } else { None }
}

/// Re-evaluate `start`, then everyone it vouches for whose inputs changed, and so on (a worklist).
/// Correct: the equations in `calc` have exactly one solution (by induction on hops it equals the hop-by-hop
/// BFS from the seeds), and an account is queued whenever one of its vouchers changes, so an empty worklist
/// means every account satisfies them. Terminates: values live in 0..=MAX_HOPS or "untrusted"; after a removal,
/// accounts in a cycle that lost their root climb one hop per round until they pass MAX_HOPS and drop out.
/// Bounded: an account whose result differs must have a voucher whose result differs at fewer hops, so the changed
/// accounts form chains of at most MAX_HOPS steps out of `start`; with 3 vouches each that is at most 3+9+27+81.
fn update(env: &Env, start: Address) {
    let seeds = seeds(env);
    let p = env.storage().persistent();
    let mut trusted_n: u32 = env.storage().instance().get(&Key::TrustedN).unwrap_or(0);
    let mut queue = Vec::from_array(env, [start]);
    let mut i = 0;
    while i < queue.len() {
        let a = queue.get(i).unwrap();
        i += 1;
        let old = hops(env, &a);
        let new = calc(env, &seeds, &a);
        if old == new {
            continue;
        }
        let k = Key::Hops(a.clone());
        match new {
            Some(h) => {
                p.set(&k, &h);
                p.extend_ttl(&k, TTL_THRESHOLD, TTL_EXTEND);
                if old.is_none() {
                    trusted_n += 1;
                    Trusted { addr: a.clone(), hops: h }.publish(env);
                }
            }
            None => {
                p.remove(&k);
                trusted_n -= 1;
                Untrusted { addr: a.clone() }.publish(env);
            }
        }
        for b in list(env, Key::Given(a)).iter() {
            queue.push_back(b);
        }
    }
    let s = env.storage().instance();
    s.set(&Key::TrustedN, &trusted_n);
    s.extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
}

#[cfg(test)]
mod test;
