//! The freight piston has a solid skirt, down to the floor even at full travel.
//! A low doorway on board would be dangerous. The plan puts its only exit at the roof
//! of a full-height pier and leaves both sides of the mast clear on the ground.
use super::Land;
use crate::maths::clamp;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Piston {
    id: usize,
    centre: [f64; 3],
    size: [f64; 3],
    rise: f64,
}

impl Piston {
    pub(super) fn new(id: usize, centre: [f64; 3], size: [f64; 3]) -> Option<Self> {
        let [w, h, depth] = size;
        ((2.0..=5.).contains(&w) && (2.0..=5.).contains(&depth) && (2.0..=9.).contains(&h)).then_some(Self {
            id,
            centre,
            size,
            rise: 0.,
        })
    }

    pub(super) fn position(self) -> [f64; 2] {
        [self.centre[0], self.centre[2]]
    }

    /// The ground-level routing chart must never depend on the phase when it was built.
    pub(super) fn over(self, x: f64, z: f64, pad: f64) -> bool {
        (x - self.centre[0]).abs() <= self.size[0] * 0.5 + pad && (z - self.centre[2]).abs() <= self.size[2] * 0.5 + pad
    }
}

impl Land {
    /// The expedition clock advances once for the whole crew. Dwell three seconds
    /// at either end. Even at full speed the rise is below a single step per tick.
    pub(crate) fn cycle_hoist(&mut self, seconds: f64) {
        if let Some(lift) = &mut self.hoist {
            let phase = (seconds % 16. - 9.5).abs();
            let t = clamp((6.5 - phase) * 0.2, 0., 1.);
            lift.rise = lift.size[1] * (t * t * (3. - 2. * t));
            self.field.move_hoist(lift.id, lift.centre[1] + lift.rise);
        }
    }

    pub(crate) fn hoist_rise(&self) -> Option<f64> {
        self.hoist.map(|lift| lift.rise)
    }
}

#[cfg(test)]
mod tests {
    use super::super::{Land, ground};
    use crate::stage::Stage;
    use crate::traversal::Travel;
    use crate::{Options, Profile, Run};

    fn read(parts: &[ground::Solid]) -> Option<Land> {
        Land::read(&ground::bytes(&ground::Ground {
            west: -20,
            north: -20,
            side: 41,
            height: &|_, _| 0.,
            flags: &|_, _| 0,
            sides: &[(0., 20.), (90., 20.), (180., 20.), (270., 20.)],
            solids: parts,
        }))
    }

    #[test]
    fn a_rider_and_rounds_follow_the_same_cage_in_both_directions() {
        let car = (9, [0., -7.6, 0.], [3., 7.6, 3.], 0.);
        let head = (0, [1.75, 0., 0.], [0.5, 7.6, 3.], 0.);
        let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
        run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
        run.stand_on(read(&[car, head]).expect("hoist"));
        (run.player.x, run.player.z, run.player.motion.height) = (0., 0., 0.);
        for step in 0..=960 {
            let t = f64::from(step) / 60.;
            let land = run.land.as_mut().unwrap();
            land.cycle_hoist(t);
            assert!(!land.passable(0., 0., 0.3));
            let lift = land.hoist_rise().unwrap();
            let (part, hit) = land.field.nearest([0., 10., 0.], [0., -1., 0.], 20.).unwrap();
            assert_eq!(part, 0);
            assert!((lift + hit - 10.).abs() < 1e-7);
            if step == 540 {
                assert!((lift - 7.6).abs() < 1e-7);
            }
            run.ground_move(0., 0.);
            assert_eq!(run.player.motion.kind, Travel::Ground);
            assert!((run.player.motion.height - lift).abs() < 1e-7);
        }
        assert_eq!(run.player.motion.height, 0.);
        assert!(read(&[car, car]).is_none());
        assert!(read(&[(9, car.1, [3., 100., 3.], 0.)]).is_none());
        assert!(read(&[(9, car.1, car.2, 0.5)]).is_none());
    }
}
