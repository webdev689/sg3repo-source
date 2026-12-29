//! The order, rather than a joining seat or a frame's random draws, decides which posts are staffed.
//! Surveyed positions without a garrison remain available as vehicle pads. They are not casualties.
use super::{Frame, Operation, Random, Survey, Task, min};

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Roster {
    pub(super) posts: usize,
    rescue: bool,
    required_survivor: bool,
    pub(super) mobile: Option<Frame>,
    pub(super) disabled: bool,
}

impl Roster {
    pub(super) fn plan(survey: &Survey, level: usize, operation: &Operation) -> Self {
        let (column, survivor, battery) = match operation {
            Operation::Sortie(mission) => (mission.convoy(), mission.shuttle(), mission.battery()),
            _ => (false, false, false),
        };
        Self::roll(survey.seed, survey.region, level, column, survivor, battery)
    }

    fn roll(seed: u32, region: usize, level: usize, column: bool, survivor: bool, battery: bool) -> Self {
        let mut random = Random { state: seed ^ 0xe855_1137 };
        random.draw(); // Adjacent seeds have nearly identical first draws.
        let chance = random.draw();
        let adjust: f64 = [0.1, 0., -0.04, -0.08, -0.12][level];
        let present = chance < min([0.9, 0.7, 0.42, 0.16, 0.36][region] + adjust, 0.96);
        let posts = usize::from(present || battery) + usize::from(region == 0 && present && chance < 0.62);
        let rescue = survivor || (!battery && present && random.draw() < 0.55);
        // The same draw makes the operational crew a subset of the garrison. No armour behind enemy lines.
        let active = !column && present && chance < [0.7, 0.5, 0., 0., 0.2][region] + min(adjust, 0.);
        let mobile = active.then(|| {
            if region == 4 {
                Frame::Mastiff
            } else {
                [Frame::Panther, Frame::Meerkat, Frame::Mastiff][(random.draw() * 3.) as usize]
            }
        });
        let disabled = column || (present && (matches!(region, 2 | 3) || random.draw() > 0.55));
        Self { posts, rescue, required_survivor: survivor, mobile, disabled }
    }

    /// Give the only available site to a required survivor, even where the local force is absent.
    pub(super) fn task(self, index: usize, pads: usize) -> Option<Task> {
        if index >= pads {
            return None;
        }
        // An optional casualty needs a second site. Only Last shuttle may displace
        // the sole post when the terrain filters out the rest of the survey.
        let rescue = self.rescue && (self.required_survivor || pads > 1) && self.posts.min(pads - 1).min(1) == index;
        if rescue {
            Some(Task::Rescue)
        } else if index < self.posts + usize::from(self.rescue) {
            Some(Task::Post)
        } else {
            None
        }
    }

    pub(super) const fn hull(self, index: usize) -> Option<(Frame, bool)> {
        match (index, self.mobile) {
            (0, Some(frame)) => Some((frame, false)),
            (0, None) | (1, Some(_)) if self.disabled => Some((Frame::Panther, true)),
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn survey_can_be_empty_but_a_required_actor_always_has_a_slot() {
        for level in 0..5 {
            for region in 0..5 {
                let mut quiet = 0;
                let mut mobile = 0;
                for seed in 0..1024 {
                    let ordinary = Roster::roll(seed, region, level, false, false, false);
                    assert_eq!(ordinary, Roster::roll(seed, region, level, false, false, false));
                    assert_eq!(ordinary.task(0, 0), None);
                    assert_eq!(ordinary.task(0, 1), (ordinary.posts != 0).then_some(Task::Post));
                    if ordinary.posts == 0 {
                        quiet += 1;
                        assert_eq!(ordinary.task(0, 4), None);
                        assert_eq!(ordinary.hull(0), None);
                    }
                    mobile += usize::from(ordinary.mobile.is_some());
                    assert!(ordinary.posts <= if region == 0 { 2 } else { 1 });
                    let column = Roster::roll(seed, region, level, true, false, false);
                    assert_eq!(column.hull(0), Some((Frame::Panther, true)));
                    let shuttle = Roster::roll(seed, region, level, false, true, false);
                    assert_eq!(shuttle.task(0, 1), Some(Task::Rescue));
                    let battery = Roster::roll(seed, region, level, false, false, true);
                    assert!(battery.posts >= 1);
                }
                if level > 0 || region > 0 {
                    assert!(quiet > 0 && quiet < 1024);
                }
                if matches!(region, 2 | 3) {
                    assert_eq!(mobile, 0);
                }
                if region == 1 && level == 1 {
                    assert!((475..550).contains(&mobile));
                }
            }
        }
    }
}
