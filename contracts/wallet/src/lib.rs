//! Agent Wallet: money an AI agent can spend, but only inside its owner's rules.
//! The owner puts tokens in and sets the rules. The agent can pay a payee that Orbit Trust knows, up to a limit per
//! payment, per day and for the first payment to someone new. Everything else is refused by the contract, whatever the
//! agent was told to do. The owner can approve one payment to a stranger, pause the wallet, or take the money back.
#![no_std]
use soroban_sdk::{contract, contractclient, contracterror, contractevent, contractimpl, contracttype, panic_with_error, token, Address, Env};

#[contractclient(name = "TrustClient")]
pub trait Trust {
    /// 0 for a seed, n for an account trusted at n hops, -1 when not trusted.
    fn hops(env: Env, addr: Address) -> i32;
}

const DAY: u64 = 86_400;
const TTL_THRESHOLD: u32 = 120_960; // ~7 days of 5 s ledgers
const TTL_EXTEND: u32 = 518_400; // ~30 days

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Rules {
    /// How far from a seed a payee may be.
    pub max_hops: u32,
    /// Most that one payment can move.
    pub per_payment: i128,
    /// Most that all payments of one UTC day can move.
    pub per_day: i128,
    /// Most that the first payment to a new payee can move.
    pub first_payment: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct State {
    pub owner: Address,
    pub agent: Address,
    pub token: Address,
    pub trust: Address,
    pub rules: Rules,
    pub paused: bool,
}

#[contracttype]
enum Key {
    State,
    /// (UTC day, amount already spent that day)
    Spent,
    /// This payee was paid before.
    Known(Address),
    /// Amount the owner allowed once for this payee, trusted or not.
    Approved(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The payee is not in the web of trust.
    NotTrusted = 1,
    /// The payee is trusted, but further from a seed than the rules allow.
    TooFar = 2,
    /// The amount must be positive.
    BadAmount = 3,
    /// The owner paused the wallet.
    Paused = 4,
    /// More than one payment may move.
    OverPayment = 5,
    /// More than is left for today.
    OverDay = 6,
    /// More than a first payment to a new payee may move.
    OverFirst = 7,
}

/// A payment the agent made. `hops` is the payee's distance at that moment, -1 when the owner approved a stranger.
#[contractevent]
pub struct Spent {
    #[topic]
    pub to: Address,
    pub amount: i128,
    pub hops: i32,
}

/// The owner changed something: the state after the change.
#[contractevent]
pub struct Changed {
    pub state: State,
}

#[contractevent]
pub struct Approved {
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contract]
pub struct AgentWallet;

#[contractimpl]
impl AgentWallet {
    pub fn __constructor(env: Env, owner: Address, agent: Address, token: Address, trust: Address, rules: Rules) {
        check_rules(&env, &rules);
        env.storage().instance().set(&Key::State, &State { owner, agent, token, trust, rules, paused: false });
    }

    /// The agent pays `amount` to `to`. Fails, and moves nothing, when any rule says no.
    pub fn pay(env: Env, to: Address, amount: i128) {
        let s = AgentWallet::state(env.clone());
        s.agent.require_auth();
        let hops = match judge(&env, &s, &to, amount) {
            Ok(h) => h,
            Err(e) => panic_with_error!(&env, e),
        };
        env.storage().instance().set(&Key::Spent, &(today(&env), AgentWallet::spent_today(env.clone()) + amount));
        env.storage().temporary().remove(&Key::Approved(to.clone()));
        let known = Key::Known(to.clone());
        env.storage().persistent().set(&known, &true);
        env.storage().persistent().extend_ttl(&known, TTL_THRESHOLD, TTL_EXTEND);
        env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        token::Client::new(&env, &s.token).transfer(&env.current_contract_address(), &to, &amount);
        Spent { to, amount, hops }.publish(&env);
    }

    /// Why `pay` would refuse this payment: an error number, or 0 when the rules allow it. Free to simulate.
    pub fn why(env: Env, to: Address, amount: i128) -> u32 {
        judge(&env, &AgentWallet::state(env.clone()), &to, amount).map_or_else(|e| e as u32, |_| 0)
    }

    /// Owner: allow one payment of up to `amount` to `to`, even to a stranger. It lasts about a day and is used up by the
    /// next payment to that payee. The daily limit still counts.
    pub fn approve(env: Env, to: Address, amount: i128) {
        AgentWallet::state(env.clone()).owner.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        let key = Key::Approved(to.clone());
        env.storage().temporary().set(&key, &amount);
        env.storage().temporary().extend_ttl(&key, 17_280, 17_280);
        Approved { to, amount }.publish(&env);
    }

    /// Owner: stop every payment, or start again.
    pub fn pause(env: Env, paused: bool) {
        change(&env, |s| s.paused = paused);
    }

    /// Owner: replace the rules.
    pub fn set_rules(env: Env, rules: Rules) {
        check_rules(&env, &rules);
        change(&env, |s| s.rules = rules);
    }

    /// Owner: hand the wallet to another agent key, for example when the old one leaked.
    pub fn set_agent(env: Env, agent: Address) {
        change(&env, |s| s.agent = agent);
    }

    /// Owner: take money back. Works while paused.
    pub fn withdraw(env: Env, amount: i128) {
        let s = AgentWallet::state(env.clone());
        s.owner.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        token::Client::new(&env, &s.token).transfer(&env.current_contract_address(), &s.owner, &amount);
    }

    pub fn state(env: Env) -> State {
        env.storage().instance().get(&Key::State).unwrap()
    }

    /// What the agent already spent this UTC day.
    pub fn spent_today(env: Env) -> i128 {
        match env.storage().instance().get::<_, (u64, i128)>(&Key::Spent) {
            Some((day, spent)) if day == today(&env) => spent,
            _ => 0,
        }
    }
}

fn today(env: &Env) -> u64 {
    env.ledger().timestamp() / DAY
}

fn check_rules(env: &Env, r: &Rules) {
    if r.per_payment <= 0 || r.per_day <= 0 || r.first_payment <= 0 {
        panic_with_error!(env, Error::BadAmount);
    }
}

fn change(env: &Env, f: impl FnOnce(&mut State)) {
    let mut state = AgentWallet::state(env.clone());
    state.owner.require_auth();
    f(&mut state);
    env.storage().instance().set(&Key::State, &state);
    env.storage().instance().extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
    Changed { state }.publish(env);
}

/// The payee's hops when every rule allows the payment.
fn judge(env: &Env, s: &State, to: &Address, amount: i128) -> Result<i32, Error> {
    if s.paused {
        return Err(Error::Paused);
    }
    if amount <= 0 {
        return Err(Error::BadAmount);
    }
    // written as a subtraction so a huge amount can't overflow the sum
    if amount > s.rules.per_day - AgentWallet::spent_today(env.clone()) {
        return Err(Error::OverDay);
    }
    let hops = TrustClient::new(env, &s.trust).hops(to);
    let approved: Option<i128> = env.storage().temporary().get(&Key::Approved(to.clone()));
    if approved.is_some_and(|max| amount <= max) {
        return Ok(hops);
    }
    if hops < 0 {
        return Err(Error::NotTrusted);
    }
    if hops as u32 > s.rules.max_hops {
        return Err(Error::TooFar);
    }
    if amount > s.rules.per_payment {
        return Err(Error::OverPayment);
    }
    if amount > s.rules.first_payment && !env.storage().persistent().has(&Key::Known(to.clone())) {
        return Err(Error::OverFirst);
    }
    Ok(hops)
}

#[cfg(test)]
mod test;
