//! Use the same packet and inputs before and after a rules change. Report time rather than asserting
//! a speed on a shared runner. SG3_ROADS is the directory made by tools/company/crossingSurvey.ts.
mod common;
use common::country;
use mission::armory::Loadout;
use mission::land::Land;
use mission::operation::Operation;
use mission::squad::{Commander, Manifest};
use mission::tables::Gun;
use mission::worlds::Worlds;
use mission::{Input, Options, Profile, Run};
use std::time::Instant;

fn deploy(seats: usize, crowded: bool) -> Run {
    let (mut land, bytes) = if crowded {
        (country::land(), country::orders(9, 4))
    } else {
        let dir = std::path::PathBuf::from(std::env::var_os("SG3_ROADS").expect("SG3_ROADS"));
        let read = |ext| std::fs::read(dir.join(format!("0.{ext}"))).expect("first map packet");
        (Land::read(&read("land")).expect("ground"), read("orders"))
    };
    let field = Operation::read(&bytes, &mut land).expect("orders");
    let commanders = (0..seats)
        .map(|seat| {
            let mut profile = Profile::new_file();
            profile.alias = format!("Patrol{seat}");
            profile.starter = Some(Gun::Jovian);
            Commander { profile, options: Options::default(), kit: Loadout::new(Gun::Jovian, 0, 0) }
        })
        .collect();
    let party = Manifest {
        commanders,
        mates: Vec::new(),
        soldiers: Vec::new(),
        worlds: Worlds::default(),
        cargo: None,
        minds: Default::default(),
    };
    let mut run = Run::company(land, field, &party, 7).expect("squad");
    if crowded {
        run.player.x = country::HEAVY[0];
        run.player.z = country::HEAVY[1] + 24.;
    }
    run
}

#[test]
#[ignore = "local timing comparison on identical hardware and surveyed ground"]
#[expect(clippy::print_stdout, clippy::disallowed_methods, reason = "reports local simulation measurements")]
fn field_cost() {
    for crowded in [false, true] {
        for seats in [1, 4] {
            let run = deploy(seats, crowded);
            let idle = Input::default();
            let inputs = core::array::from_fn(|seat| (seat < seats).then_some(&idle));
            let mut cost = Vec::new();
            let mut peak = 0;
            let mut total = 0;
            for _ in 0..3 {
                let mut live = run.clone();
                for tick in 0..1800 {
                    live.player.hp = 100.;
                    let start = Instant::now();
                    live.tick_company(inputs);
                    if tick % 300 == 299 {
                        core::hint::black_box(live.fingerprint());
                    }
                    cost.push(start.elapsed().as_nanos());
                    assert!(!live.dead);
                    total += live.host.len();
                    peak = peak.max(live.host.len());
                }
            }
            cost.sort_unstable();
            let micros = |percent| cost[cost.len() * percent / 100] as f64 / 1000.;
            println!(
                "crowded={crowded} seats={seats} peak={peak} mean actors={:.1} tick us median={:.1} p95={:.1} p99={:.1} avg={:.1}",
                total as f64 / cost.len() as f64,
                micros(50),
                micros(95),
                micros(99),
                cost.iter().sum::<u128>() as f64 / cost.len() as f64 / 1000.
            );
        }
    }
}
