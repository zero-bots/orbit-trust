extern crate std;
use super::*;
use soroban_sdk::{testutils::Address as _, Env};

fn setup() -> (Env, OrbitTrustClient<'static>, Address) {
    let env = Env::default();
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    let admin = Address::generate(&env);
    let id = env.register(OrbitTrust, (admin.clone(),));
    let c = OrbitTrustClient::new(&env, &id);
    (env, c, admin)
}

fn people(env: &Env, n: usize) -> std::vec::Vec<Address> {
    (0..n).map(|_| Address::generate(env)).collect()
}

#[test]
fn admin_is_first_seed() {
    let (_, c, admin) = setup();
    assert!(c.is_trusted(&admin));
    assert_eq!(c.hops(&admin), 0);
}

#[test]
fn two_trusted_vouchers_make_you_trusted() {
    let (env, c, admin) = setup();
    let p = people(&env, 3);
    c.add_seed(&p[0]);
    c.vouch(&admin, &p[1]);
    assert!(!c.is_trusted(&p[1]), "one voucher is not enough");
    c.vouch(&p[0], &p[1]);
    assert!(c.is_trusted(&p[1]));
    assert_eq!(c.hops(&p[1]), 1);
    // p2 vouched by admin + p1 (hop 1) -> hop 2
    c.vouch(&admin, &p[2]);
    c.vouch(&p[1], &p[2]);
    assert_eq!(c.hops(&p[2]), 2);
}

#[test]
fn bot_ring_never_reaches_a_seed() {
    let (env, c, _) = setup();
    let bots = people(&env, 4);
    // every bot vouches for the next 3 bots: a dense ring with no seed
    for i in 0..4 {
        for j in 1..4 {
            c.vouch(&bots[i], &bots[(i + j) % 4]);
        }
    }
    for b in &bots {
        assert!(!c.is_trusted(b));
        assert_eq!(c.hops(b), -1);
    }
}

#[test]
fn farm_of_30_bots_with_one_trusted_friend_stays_out() {
    let (env, c, admin) = setup();
    let insider = people(&env, 2);
    c.add_seed(&insider[0]);
    c.vouch(&admin, &insider[1]);
    c.vouch(&insider[0], &insider[1]);
    assert!(c.is_trusted(&insider[1]));
    let farm = people(&env, 30);
    // the one trusted insider spends all 3 vouches on bots
    for b in farm.iter().take(3) {
        c.vouch(&insider[1], b);
    }
    // bots vouch for each other as much as they can
    for i in 0..30 {
        for j in 1..4 {
            c.vouch(&farm[i], &farm[(i + j) % 30]);
        }
    }
    let trusted = farm.iter().filter(|b| c.is_trusted(b)).count();
    assert_eq!(trusted, 0, "one trusted voucher is never enough");
}

#[test]
fn removing_a_seed_cascades() {
    let (env, c, admin) = setup();
    let p = people(&env, 3);
    c.add_seed(&p[0]);
    c.vouch(&admin, &p[1]);
    c.vouch(&p[0], &p[1]);
    c.vouch(&admin, &p[2]);
    c.vouch(&p[1], &p[2]);
    assert!(c.is_trusted(&p[2]));
    c.remove_seed(&p[0]);
    assert!(!c.is_trusted(&p[0]));
    assert!(!c.is_trusted(&p[1]), "lost its second trusted voucher");
    assert!(!c.is_trusted(&p[2]), "its voucher p1 is no longer trusted");
}

#[test]
fn unvouch_takes_trust_away() {
    let (env, c, admin) = setup();
    let p = people(&env, 2);
    c.add_seed(&p[0]);
    c.vouch(&admin, &p[1]);
    c.vouch(&p[0], &p[1]);
    assert!(c.is_trusted(&p[1]));
    c.unvouch(&p[0], &p[1]);
    assert!(!c.is_trusted(&p[1]));
    assert_eq!(c.vouchers(&p[1]).len(), 1);
}

#[test]
fn limits_and_bad_input() {
    let (env, c, admin) = setup();
    let p = people(&env, 4);
    assert_eq!(c.try_vouch(&admin, &admin), Err(Ok(Error::SelfVouch.into())));
    for x in p.iter().take(3) {
        c.vouch(&admin, x);
    }
    assert_eq!(c.try_vouch(&admin, &p[3]), Err(Ok(Error::LimitReached.into())));
    assert_eq!(c.try_vouch(&admin, &p[0]), Err(Ok(Error::AlreadyVouched.into())));
    assert_eq!(c.try_unvouch(&p[0], &p[1]), Err(Ok(Error::NotVouched.into())));
    // freeing a slot lets you vouch again
    c.unvouch(&admin, &p[0]);
    c.vouch(&admin, &p[3]);
    assert_eq!(c.vouched_for(&admin).len(), 3);
}

#[test]
#[should_panic]
fn only_admin_adds_seeds() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let id = env.register(OrbitTrust, (admin,));
    let c = OrbitTrustClient::new(&env, &id);
    c.add_seed(&Address::generate(&env)); // no auth mocked
}

#[test]
#[should_panic]
fn cannot_vouch_for_someone_else() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let id = env.register(OrbitTrust, (admin.clone(),));
    let c = OrbitTrustClient::new(&env, &id);
    c.vouch(&admin, &Address::generate(&env)); // admin did not sign
}
