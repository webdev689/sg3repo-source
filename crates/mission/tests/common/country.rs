//! A mission over open country, on 400 m of the tests' own level ground, and what it has on it.

use super::ground::{self, Bytes, Ground, Solid};
use super::{IDLE, PLAIN, Rig};
use mission::land::Land;
use mission::operation::Operation;
use mission::sortie::FORM;

pub const LEVEL: f64 = 12.;
pub const LANDING: [f64; 2] = [0., 185.];
pub const POST: [f64; 2] = [-150., 40.];
pub const LIGHT: [f64; 2] = [-140., -120.];
pub const HEAVY: [f64; 2] = [130., -60.];
pub const MACHINE: [f64; 2] = [10., 150.];
pub const CELL: [f64; 2] = [-30., 178.];
pub const DOCK: [f64; 2] = [30., 180.];
pub const CACHE: [f64; 2] = [60., 185.];
pub const EXIT: [f64; 2] = [0., -180.];

pub fn land() -> Land {
    walled(&[])
}
pub fn walled(solids: &[Solid]) -> Land {
    let bytes = ground::bytes(&Ground {
        west: -200,
        north: -200,
        side: 401,
        height: &|_, _| LEVEL,
        flags: &|_, _| 0,
        sides: &[(0., 196.), (90., 196.), (180., 196.), (270., 196.)],
        solids,
    });
    Land::read(&bytes).expect("a ground")
}

pub fn orders(seed: i32, level: i32) -> Vec<u8> {
    let mut out = Bytes::default();
    for value in [FORM, seed, 45, level] {
        out.whole(value);
    }
    let point = |out: &mut Bytes, [x, z]: [f64; 2]| {
        out.metres(x);
        out.metres(z);
    };
    point(&mut out, LANDING);
    out.turn(0.);
    point(&mut out, EXIT);
    out.whole(3);
    for (size, at, nests) in [(0, POST, 0), (1, LIGHT, 1), (3, HEAVY, 3)] {
        out.whole(size);
        point(&mut out, at);
        out.whole(nests);
        for n in 0..nests {
            point(&mut out, [at[0] + 6. * f64::from(n) - 3., at[1] + 4.]);
        }
    }
    out.whole(3);
    out.whole(0);
    point(&mut out, MACHINE);
    for value in [1, 2, 2] {
        out.whole(value);
    }
    point(&mut out, CELL);
    point(&mut out, DOCK);
    out.whole(1);
    point(&mut out, CACHE);
    out.whole(0);
    out.0
}

pub fn deployed(seed: i32, level: i32) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    let mut land = land();
    let sortie = Operation::read(&orders(seed, level), &mut land).expect("a sortie");
    rig.run.deploy(land, sortie);
    rig.tick(IDLE);
    rig
}

pub fn stand(rig: &mut Rig, [x, z]: [f64; 2], yaw: f64) {
    let me = &mut rig.run.player;
    (me.x, me.z, me.yaw, me.pitch, me.vx, me.vz, me.hp) = (x, z, yaw, 0., 0., 0., 100.);
    rig.tick(IDLE);
}
