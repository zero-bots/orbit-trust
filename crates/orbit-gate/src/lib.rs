//! Let only trusted accounts into a Soroban function:
//!
//! ```ignore
//! pub fn claim(env: Env, who: Address) {
//!     who.require_auth();
//!     orbit_gate::require_trusted(&env, &trust_contract, &who, 2); // at most 2 hops from a seed
//!     // your code
//! }
//! ```
#![no_std]
use soroban_sdk::{contractclient, contracterror, panic_with_error, Address, Env};

#[contractclient(name = "OrbitTrustClient")]
pub trait OrbitTrust {
    /// 0 for a seed, n for an account trusted at n hops, -1 when not trusted.
    fn hops(env: Env, addr: Address) -> i32;
}

/// Numbered high so they don't collide with your own contract's errors.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum GateError {
    NotTrusted = 7001,
    TooFar = 7002,
}

/// The account's distance from a seed, or why it can't come in.
pub fn check(env: &Env, trust: &Address, who: &Address, max_hops: u32) -> Result<u32, GateError> {
    let hops = u32::try_from(OrbitTrustClient::new(env, trust).hops(who)).map_err(|_| GateError::NotTrusted)?;
    if hops > max_hops { Err(GateError::TooFar) } else { Ok(hops) }
}

/// Same as `check`, but stops the whole transaction when the answer is no. Call `who.require_auth()` first: this proves
/// that an account is trusted, not that the caller owns it.
pub fn require_trusted(env: &Env, trust: &Address, who: &Address, max_hops: u32) -> u32 {
    check(env, trust, who, max_hops).unwrap_or_else(|e| panic_with_error!(env, e))
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{contract, contractimpl, testutils::Address as _};
    mod orbit {
        soroban_sdk::contractimport!(file = "../../target/wasm32v1-none/release/orbit_trust.wasm");
    }

    #[contract]
    struct Club;
    #[contractimpl]
    impl Club {
        pub fn enter(env: Env, trust: Address, who: Address, max_hops: u32) -> u32 {
            who.require_auth();
            require_trusted(&env, &trust, &who, max_hops)
        }
    }

    #[test]
    fn only_trusted_accounts_come_in() {
        let env = Env::default();
        env.mock_all_auths();
        let [a, b, member, stranger] = core::array::from_fn(|_| Address::generate(&env));
        let trust = env.register(orbit::WASM, (a.clone(),));
        let web = orbit::Client::new(&env, &trust);
        web.add_seed(&b);
        web.vouch(&a, &member);
        web.vouch(&b, &member);
        let club = ClubClient::new(&env, &env.register(Club, ()));
        assert_eq!(club.enter(&trust, &a, &0), 0);
        assert_eq!(club.enter(&trust, &member, &1), 1);
        assert_eq!(club.try_enter(&trust, &member, &0), Err(Ok(GateError::TooFar.into())));
        assert_eq!(club.try_enter(&trust, &stranger, &4), Err(Ok(GateError::NotTrusted.into())));
    }
}
