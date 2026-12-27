//! A field of the tests' own for a squad: 400 m of level ground, a mission's orders on it, and the guns they carry.

use super::ground::{self, Building, Bytes, Ground, Solid};
use mission::armory::Loadout;
use mission::land::Land;
use mission::sortie::FORM;
use mission::tables::Gun;

pub const LANDING: [f64; 2] = [0., 150.];
pub const CAMP: [f64; 2] = [-150., -150.];
pub const DOCK: [f64; 2] = [30., 150.];
pub const EXIT: [f64; 2] = [0., 110.];
/// What lies there to be found: 3 Alloy, 10 Shards and a loose weapon.
pub const ALLOY: [f64; 2] = [-40., 150.];
pub const SHARDS: [f64; 2] = [-40., 144.];
pub const WEAPON: [f64; 2] = [-40., 138.];

pub fn land(solids: &[Solid]) -> Land {
    Land::read(&ground(solids)).expect("a ground")
}

pub fn ground(solids: &[Solid]) -> Vec<u8> {
    town(solids, &[])
}

/// The same, where some of the solids are buildings.
pub fn town(solids: &[Solid], buildings: &[Building<'_>]) -> Vec<u8> {
    ground::built(&field(solids, &|_, _| 12.), buildings)
}

/// The same with nothing on it, rising by `rise` for each metre from a little way east of the landing.
pub fn hill(rise: f64) -> Land {
    Land::read(&ground::built(&field(&[], &|x, _| 12. + mission::maths::max(x - LANDING[0] - 40., 0.) * rise), &[]))
        .expect("a ground")
}

fn field<'a>(solids: &'a [Solid], height: &'a dyn Fn(f64, f64) -> f64) -> Ground<'a> {
    Ground {
        west: -200,
        north: -200,
        side: 401,
        height,
        flags: &|_, _| 0,
        sides: &[(0., 196.), (90., 196.), (180., 196.), (270., 196.)],
        solids,
    }
}

/// One post far off, one cell to carry a few metres, and the way out to the north.
pub fn orders(level: i32) -> Vec<u8> {
    let mut out = Bytes::default();
    for value in [FORM, 7, 45, level] {
        out.whole(value);
    }
    let point = |out: &mut Bytes, [x, z]: [f64; 2]| {
        out.metres(x);
        out.metres(z);
    };
    point(&mut out, LANDING);
    out.turn(0.);
    point(&mut out, EXIT);
    out.whole(1);
    out.whole(0);
    point(&mut out, CAMP);
    out.whole(0);
    out.whole(1);
    out.whole(2);
    point(&mut out, [LANDING[0] + 2., LANDING[1]]);
    point(&mut out, DOCK);
    out.whole(0);
    out.whole(3);
    for (kind, count, at) in [(0, 3, ALLOY), (1, 10, SHARDS), (2, 1, WEAPON)] {
        out.whole(kind);
        out.whole(count);
        point(&mut out, at);
    }
    out.0
}

pub fn kits(count: usize) -> Vec<Loadout> {
    [(Gun::Dorset, 0), (Gun::Jovian, 2), (Gun::Crimson, 5)]
        .into_iter()
        .take(count)
        .map(|(gun, variant)| Loadout::new(gun, variant, 0).expect("a gun"))
        .collect()
}
