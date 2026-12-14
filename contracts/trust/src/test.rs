extern crate std;
use super::*;
use soroban_sdk::{testutils::Address as _, Env, IntoVal};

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

/// admin + one more seed, so accounts can get their 2 trusted vouchers.
fn two_seeds(env: &Env, c: &OrbitTrustClient, admin: &Address) -> [Address; 2] {
    let s1 = Address::generate(env);
    c.add_seed(&s1);
    [admin.clone(), s1]
}

#[test]
fn admin_is_first_seed() {
    let (_, c, admin) = setup();
    assert!(c.is_trusted(&admin));
    assert_eq!(c.hops(&admin), 0);
    assert_eq!(c.trusted_count(), 1);
    assert_eq!(c.members(), 1);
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
    assert_eq!(c.trusted_count(), 4);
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
    assert_eq!(c.trusted_count(), 1);
}

#[test]
fn trusted_bot_ring_falls_when_its_seed_goes() {
    // 4 bots, each vouching for the other 3, lifted in by 2 seeds. When one seed is removed, the ring still
    // "supports" itself in a cycle; the incremental update climbs hop by hop to MAX_HOPS and drops them all.
    let (env, c, admin) = setup();
    let [_, s1] = two_seeds(&env, &c, &admin);
    let bots = people(&env, 4);
    for b in bots.iter().take(2) {
        c.vouch(&admin, b);
        c.vouch(&s1, b);
    }
    for i in 0..4 {
        for j in 1..4 {
            c.vouch(&bots[i], &bots[(i + j) % 4]);
        }
    }
    assert!(bots.iter().all(|b| c.is_trusted(b)));
    c.remove_seed(&s1);
    for b in &bots {
        assert_eq!(c.hops(b), -1, "a ring can't hold itself up");
    }
    assert_eq!(c.trusted_count(), 1);
}

#[test]
fn unvouch_takes_trust_away_and_cleans_up() {
    let (env, c, admin) = setup();
    let p = people(&env, 3);
    c.add_seed(&p[0]);
    c.vouch(&admin, &p[1]);
    c.vouch(&p[0], &p[1]);
    c.vouch(&admin, &p[2]);
    c.vouch(&p[1], &p[2]);
    assert!(c.is_trusted(&p[2]));
    c.unvouch(&p[0], &p[1]);
    assert!(!c.is_trusted(&p[1]));
    assert!(!c.is_trusted(&p[2]), "cascade: p2 relied on p1");
    assert_eq!(c.vouchers(&p[1]).len(), 1);
    // p0 no longer vouches for anyone: its entry is deleted, not left as an empty list
    let id = c.address.clone();
    env.as_contract(&id, || assert!(!env.storage().persistent().has(&Key::Given(p[0].clone()))));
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
fn seeds_are_capped() {
    let (env, c, _) = setup();
    for s in people(&env, (MAX_SEEDS - 1) as usize) {
        c.add_seed(&s);
    }
    assert_eq!(c.seeds().len(), MAX_SEEDS);
    assert_eq!(c.try_add_seed(&Address::generate(&env)), Err(Ok(Error::TooManySeeds.into())));
}

#[test]
fn two_colluding_humans_can_lift_only_a_bounded_farm() {
    // Two trusted accounts at 1 hop collude and recruit bots layer by layer, always pairing the two
    // lowest-hop accounts with free vouches. Without MAX_HOPS the farm would grow forever (x1.5 per layer).
    // With MAX_HOPS = 4: 3 bots at hop 2, 4 at hop 3, 6 at hop 4, then nothing.
    let (env, c, admin) = setup();
    let [_, s1] = two_seeds(&env, &c, &admin);
    let mut pool: std::vec::Vec<(Address, u32)> = std::vec::Vec::new(); // (account, free vouches)
    for h in people(&env, 2) {
        c.vouch(&admin, &h);
        c.vouch(&s1, &h);
        assert_eq!(c.hops(&h), 1);
        pool.push((h, MAX_VOUCHES));
    }
    let mut trusted_bots = 0;
    let mut wasted = 0;
    for _ in 0..60 {
        let mut free: std::vec::Vec<usize> = (0..pool.len()).filter(|&i| pool[i].1 > 0).collect();
        if free.len() < 2 {
            break;
        }
        free.sort_by_key(|&i| (c.hops(&pool[i].0), std::cmp::Reverse(pool[i].1)));
        let bot = Address::generate(&env);
        for &i in &free[..2] {
            c.vouch(&pool[i].0, &bot);
            pool[i].1 -= 1;
        }
        if c.is_trusted(&bot) {
            trusted_bots += 1;
            pool.push((bot, MAX_VOUCHES));
        } else {
            wasted += 1;
            assert_eq!(c.hops(&bot), -1, "hop {} is past MAX_HOPS", MAX_HOPS + 1);
        }
    }
    assert_eq!(trusted_bots, 13);
    assert!(wasted > 0, "recruits past MAX_HOPS stay out");
}

#[test]
fn bots_cant_fill_a_vouch_list_to_lock_people_out() {
    let (env, c, admin) = setup();
    let [_, s1] = two_seeds(&env, &c, &admin);
    let target = Address::generate(&env);
    c.vouch(&admin, &target);
    c.vouch(&s1, &target);
    let bots = people(&env, (MAX_VOUCHERS - 2) as usize);
    for b in &bots {
        c.vouch(b, &target);
    }
    assert_eq!(c.vouchers(&target).len(), MAX_VOUCHERS);
    // one more bot: refused
    let late_bot = Address::generate(&env);
    assert_eq!(c.try_vouch(&late_bot, &target), Err(Ok(Error::VouchersFull.into())));
    // a trusted human still gets in, evicting an untrusted bot from both sides
    let human = Address::generate(&env);
    c.vouch(&admin, &human);
    c.vouch(&s1, &human);
    c.vouch(&human, &target);
    let v = c.vouchers(&target);
    assert_eq!(v.len(), MAX_VOUCHERS);
    assert!(v.contains(&human));
    let evicted: std::vec::Vec<_> = bots.iter().filter(|b| !v.contains(*b)).collect();
    assert_eq!(evicted.len(), 1);
    assert_eq!(c.vouched_for(evicted[0]).len(), 0, "edge removed on the voucher side too");
    assert_eq!(c.hops(&target), 1);
}

#[test]
fn admin_rotation() {
    let (env, c, admin) = setup();
    let new = Address::generate(&env);
    c.set_admin(&new);
    assert_eq!(c.admin(), new);
    assert!(c.is_trusted(&admin), "the old admin stays a seed until removed");
    c.remove_seed(&admin);
    assert!(!c.is_trusted(&admin));
}

#[test]
fn page_lists_members_with_hops_and_vouchers() {
    let (env, c, admin) = setup();
    let [_, s1] = two_seeds(&env, &c, &admin);
    let p = people(&env, 30);
    c.vouch(&admin, &p[0]);
    c.vouch(&s1, &p[0]);
    for i in 1..30 {
        c.vouch(&p[i], &p[i - 1].clone()); // a chain of bots pointing back; p[0] keeps its 2 seeds
    }
    assert_eq!(c.members(), 32); // admin, s1, 30 people
    let first = c.page(&0, &100);
    assert_eq!(first.len(), MAX_PAGE, "limit is capped");
    assert_eq!(first.get(0).unwrap(), (admin.clone(), 0, Vec::new(&env)));
    let (a, h, v) = first.get(2).unwrap();
    assert_eq!((a, h, v.len()), (p[0].clone(), 1, 3));
    assert_eq!(c.page(&25, &25).len(), 7);
    assert_eq!(c.page(&40, &5).len(), 0);
}

#[test]
fn is_trusted_cost_stays_flat_as_the_graph_grows() {
    let (env, c, admin) = setup();
    let [_, s1] = two_seeds(&env, &c, &admin);
    let probe = Address::generate(&env);
    c.vouch(&admin, &probe);
    c.vouch(&s1, &probe);
    // Storage touched per call is what an on-chain fee and the network limits depend on. (The test host's CPU
    // count grows a little with the size of its in-memory store; on chain only the footprint is loaded.)
    let cost = || {
        assert!(c.is_trusted(&probe));
        let r = env.cost_estimate().resources();
        (r.disk_read_entries + r.memory_read_entries, r.write_entries, r.disk_read_bytes)
    };
    let small = cost();
    // grow to 300+ members: a trusted tree plus a bot farm
    let mut layer = std::vec::Vec::from([probe.clone(), admin.clone(), s1.clone()]);
    for _ in 0..100 {
        let x = Address::generate(&env);
        c.vouch(&layer[layer.len() - 1], &x);
        c.vouch(&layer[layer.len() - 2], &x);
        layer.push(x);
    }
    let farm = people(&env, 200);
    for i in 0..200 {
        for j in 1..4 {
            c.vouch(&farm[i], &farm[(i + j) % 200]);
        }
    }
    assert!(c.members() > 300);
    let big = cost();
    std::println!("is_trusted (entries read, written, disk bytes): {small:?} at 4 members, {big:?} at {}", c.members());
    assert_eq!(small, big, "is_trusted must not depend on graph size");
}

/// Reference: the hop-by-hop BFS from the seeds that the old full-recompute contract did, capped at MAX_HOPS.
fn reference(n: usize, seeds: &[bool], given: &[std::vec::Vec<usize>]) -> std::vec::Vec<i32> {
    let mut h = std::vec![-1i32; n];
    for i in 0..n {
        if seeds[i] {
            h[i] = 0;
        }
    }
    for hop in 1..=MAX_HOPS as i32 {
        let add: std::vec::Vec<usize> = (0..n)
            .filter(|&x| h[x] < 0 && (0..n).filter(|&v| given[v].contains(&x) && h[v] >= 0 && h[v] < hop).count() >= 2)
            .collect();
        for x in add {
            h[x] = hop;
        }
    }
    h
}

#[test]
fn random_graphs_match_the_reference_bfs() {
    // 1500 random vouch / unvouch / seed changes on 16 accounts; after each one the incremental result must equal
    // a full BFS recompute. Covers cycles, cascades, removals and re-additions.
    let (env, c, admin) = setup();
    let n = 16;
    let mut acc = people(&env, n - 1);
    acc.insert(0, admin);
    let mut seeds = std::vec![false; n];
    seeds[0] = true;
    let mut given: std::vec::Vec<std::vec::Vec<usize>> = std::vec![std::vec![]; n];
    let mut rng: u64 = 0x5eed_0f_0b17;
    let mut next = |m: usize| {
        rng = rng.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        ((rng >> 33) as usize) % m
    };
    for _ in 0..1500 {
        let (a, b, op) = (next(n), next(n), next(10));
        match op {
            0 => {
                c.add_seed(&acc[a]);
                seeds[a] = true;
            }
            1 if a != 0 => {
                c.remove_seed(&acc[a]);
                seeds[a] = false;
            }
            2..=4 => {
                if given[a].contains(&b) {
                    c.unvouch(&acc[a], &acc[b]);
                    given[a].retain(|&x| x != b);
                }
            }
            _ => {
                let ok = a != b && !given[a].contains(&b) && given[a].len() < MAX_VOUCHES as usize;
                assert_eq!(c.try_vouch(&acc[a], &acc[b]).is_ok(), ok);
                if ok {
                    given[a].push(b);
                }
            }
        }
        let want = reference(n, &seeds, &given);
        for i in 0..n {
            assert_eq!(c.hops(&acc[i]), want[i], "account {i} after op {op} ({a} -> {b})");
        }
        assert_eq!(c.trusted_count() as usize, want.iter().filter(|&&h| h >= 0).count());
    }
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

#[test]
#[should_panic]
fn set_admin_needs_the_new_admin_to_sign() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let id = env.register(OrbitTrust, (admin.clone(),));
    let c = OrbitTrustClient::new(&env, &id);
    let new = Address::generate(&env);
    // only the old admin signs
    c.mock_auths(&[soroban_sdk::testutils::MockAuth {
        address: &admin,
        invoke: &soroban_sdk::testutils::MockAuthInvoke {
            contract: &id,
            fn_name: "set_admin",
            args: (new.clone(),).into_val(&env),
            sub_invokes: &[],
        },
    }])
    .set_admin(&new);
}
