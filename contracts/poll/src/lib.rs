//! Human poll: one vote per account that Orbit Trust marks as trusted, until the end time. Results stay readable.
#![no_std]
use soroban_sdk::{contract, contractevent, contractclient, contracterror, contractimpl, contracttype, panic_with_error, Address, Env, String, Vec};

#[contractclient(name = "TrustClient")]
pub trait Trust {
    fn is_trusted(env: Env, addr: Address) -> bool;
}

#[contracttype]
enum Key {
    Trust,
    End,
    Question,
    Options,
    Tally,
    Voted(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotTrusted = 1,
    AlreadyVoted = 2,
    BadOption = 3,
    Closed = 4,
}

#[contractevent]
pub struct Voted {
    #[topic]
    pub who: Address,
    pub option: u32,
}

const TTL_THRESHOLD: u32 = 120_960; // ~7 days
const TTL_EXTEND: u32 = 518_400; // ~30 days

#[contract]
pub struct HumanPoll;

#[contractimpl]
impl HumanPoll {
    /// Voting closes at `end` (a ledger timestamp in seconds).
    pub fn __constructor(env: Env, trust: Address, question: String, options: Vec<String>, end: u64) {
        assert!(options.len() >= 2, "need at least 2 options");
        let s = env.storage().instance();
        s.set(&Key::End, &end);
        s.set(&Key::Trust, &trust);
        s.set(&Key::Question, &question);
        let mut tally = Vec::new(&env);
        for _ in options.iter() {
            tally.push_back(0u32);
        }
        s.set(&Key::Options, &options);
        s.set(&Key::Tally, &tally);
    }

    pub fn vote(env: Env, who: Address, option: u32) {
        who.require_auth();
        if Self::closed(env.clone()) {
            panic_with_error!(&env, Error::Closed);
        }
        let s = env.storage().instance();
        let mut tally: Vec<u32> = s.get(&Key::Tally).unwrap();
        if option >= tally.len() {
            panic_with_error!(&env, Error::BadOption);
        }
        let trust: Address = s.get(&Key::Trust).unwrap();
        if !TrustClient::new(&env, &trust).is_trusted(&who) {
            panic_with_error!(&env, Error::NotTrusted);
        }
        let k = Key::Voted(who.clone());
        if env.storage().persistent().has(&k) {
            panic_with_error!(&env, Error::AlreadyVoted);
        }
        env.storage().persistent().set(&k, &option);
        env.storage().persistent().extend_ttl(&k, TTL_THRESHOLD, TTL_EXTEND);
        tally.set(option, tally.get(option).unwrap() + 1);
        s.set(&Key::Tally, &tally);
        s.extend_ttl(TTL_THRESHOLD, TTL_EXTEND);
        Voted { who, option }.publish(&env);
    }

    pub fn question(env: Env) -> String {
        env.storage().instance().get(&Key::Question).unwrap()
    }

    pub fn options(env: Env) -> Vec<String> {
        env.storage().instance().get(&Key::Options).unwrap()
    }

    pub fn results(env: Env) -> Vec<u32> {
        env.storage().instance().get(&Key::Tally).unwrap()
    }

    pub fn end(env: Env) -> u64 {
        env.storage().instance().get(&Key::End).unwrap()
    }

    pub fn closed(env: Env) -> bool {
        env.ledger().timestamp() >= Self::end(env.clone())
    }

    pub fn has_voted(env: Env, who: Address) -> bool {
        env.storage().persistent().has(&Key::Voted(who))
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
        vec,
    };

    #[test]
    fn one_vote_per_trusted_human() {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let trust_id = env.register(orbit::WASM, (admin.clone(),));
        let trust = orbit::Client::new(&env, &trust_id);
        let opts = vec![&env, String::from_str(&env, "Yes"), String::from_str(&env, "No")];
        let poll_id = env.register(HumanPoll, (trust_id.clone(), String::from_str(&env, "Ship it?"), opts, 1_000u64));
        let poll = HumanPollClient::new(&env, &poll_id);

        let bot = Address::generate(&env);
        poll.vote(&admin, &0);
        assert_eq!(poll.try_vote(&admin, &1), Err(Ok(Error::AlreadyVoted.into())));
        assert_eq!(poll.try_vote(&bot, &1), Err(Ok(Error::NotTrusted.into())));
        assert_eq!(poll.try_vote(&admin, &5), Err(Ok(Error::BadOption.into())));
        assert_eq!(poll.results(), vec![&env, 1u32, 0u32]);

        // a newly trusted human can vote until the end, not after; results stay readable
        let seed2 = Address::generate(&env);
        let human = Address::generate(&env);
        trust.add_seed(&seed2);
        trust.vouch(&admin, &human);
        trust.vouch(&seed2, &human);
        env.ledger().set_timestamp(999);
        poll.vote(&human, &1);
        env.ledger().set_timestamp(1_000);
        assert!(poll.closed());
        assert_eq!(poll.try_vote(&seed2, &0), Err(Ok(Error::Closed.into())));
        assert_eq!(poll.results(), vec![&env, 1u32, 1u32]);
    }
}
