//! Rally at an objective with the squad, then defend the ground the army has won.
//! The same stage supplies the goal weights, the clock and the instructions sent to every seat.
use super::{BEACHHEAD_DEADLINE, Conquest, Side, Theater, Writer};

const POST_A: u32 = 1;
const POST_B: u32 = 2;
const POST_C: u32 = 4;
const POST_D: u32 = 8;
const POST_E: u32 = 16;

#[derive(Clone, Copy)]
struct Stage {
    required: u32,
    rally: u32,
    duration: f64,
}

impl Theater {
    /// The reserve budget is separate from the number fighting on the ground. One infantry
    /// casualty still costs one ticket. Keeping the original margin in a longer fight would
    /// dilute the advantage the opposing army has on higher levels.
    pub(in crate::conquest) fn reserves(&self, level: usize, side: Side) -> f64 {
        if !self.enabled {
            return 0.;
        }
        let line = if self.variant == 5 { 150. } else { 20. + 6. * level as f64 };
        let depth = match side {
            Side::Ours => [0., 96., 104., 112., 120.],
            Side::Theirs => [0., 120., 140., 168., 192.],
        };
        line + depth[level]
    }

    fn stage(&self) -> Option<Stage> {
        let (required, rally, duration) = match (self.variant, self.counter) {
            (1, false) => (1 << self.sector, 1 << self.sector, 8.),
            (1, true) => (POST_C | POST_D, POST_C | POST_D, 20.),
            (2, false) => (POST_B | POST_D, POST_B | POST_D, 10.),
            (2, true) => (POST_D | POST_E, POST_E, 20.),
            (3, false) => (POST_B | POST_C | POST_D, POST_B | POST_C | POST_D, 12.),
            (3, true) => (POST_C | POST_D | POST_E, POST_D | POST_E, 20.),
            (4, false) => (POST_A | POST_B | POST_C, POST_C, 15.),
            (4, true) => (POST_A | POST_B | POST_C | POST_D, POST_B | POST_D, 20.),
            _ => return None,
        };
        Some(Stage { required, rally, duration })
    }
}

impl Conquest {
    pub(super) fn beachhead_post(&self) -> usize {
        if self.level > 0 && !self.attacks { 2 } else { 1 }
    }

    pub(in crate::conquest) fn counter_post(&self) -> Option<usize> {
        let field = &self.theater;
        if !field.counter {
            return None;
        }
        match field.variant {
            1 => Some(2),
            2..=4 => Some(3),
            _ => None,
        }
    }

    pub(in crate::conquest) fn objective_target(&self, goal: usize) -> bool {
        let field = &self.theater;
        if field.variant == 3 && !field.counter && !field.beachhead && self.t <= BEACHHEAD_DEADLINE {
            return goal == self.beachhead_post();
        }
        if self.level > 0 {
            return field.stage().is_some_and(|stage| stage.required & (1 << goal) != 0);
        }
        match field.variant {
            1 => goal == field.sector,
            2 if self.relay_open() => goal == 4,
            2 => goal == 1 || goal == 3,
            3 => (1..=3).contains(&goal),
            4 => goal == 2 || goal == 0 && self.posts[goal].slips(),
            _ => false,
        }
    }

    /// Whether the order wants some of the squad themselves at a post.
    pub(super) fn rallies(&self, goal: usize) -> bool {
        self.level > 0 && self.theater.stage().is_some_and(|stage| stage.rally & (1 << goal) != 0)
    }

    fn ready_at(&self, stage: Stage) -> (bool, bool) {
        let secure = (0..5).all(|i| stage.required & (1 << i) == 0 || self.uncontested(Side::Ours, i));
        (secure, stage.rally & self.theater.squad != 0)
    }

    pub(super) fn write_order(&self, out: &mut Writer<'_>) {
        if self.level == 0 {
            return;
        }
        let Some(stage) = self.theater.stage() else { return };
        let (secure, present) = self.ready_at(stage);
        out.whole("required", stage.required);
        out.whole("rally", stage.rally);
        out.number("duration", stage.duration);
        out.flag("counter", self.theater.counter);
        out.flag("secured", secure);
        out.flag("present", present);
    }

    pub(in crate::conquest) fn objective_won(&mut self, dt: f64) -> bool {
        if self.level == 0 {
            return self.introductory_order(dt);
        }
        let Some(stage) = self.theater.stage() else { return false };
        let (clear, present) = self.ready_at(stage);
        let field = &mut self.theater;
        field.held = if clear && present { field.held + dt } else { 0. };
        if field.held + 1e-9 < stage.duration {
            return false;
        }
        if field.counter {
            return true;
        }
        field.held = 0.;
        if field.variant == 1 && field.sector < 3 {
            field.sector += 1;
            self.supply(Side::Ours, 5.);
        } else {
            field.counter = true;
            field.phase = field.phase.max(2);
        }
        false
    }

    // Practice allows explicit orders on Easy, which normally draws only Classic.
    fn introductory_order(&mut self, dt: f64) -> bool {
        let ours = |i| self.uncontested(Side::Ours, i);
        let field = &self.theater;
        let (holds, duration) = match field.variant {
            1 => (ours(field.sector), 8.),
            2 => (ours(4), 10.),
            3 => (ours(1) && ours(2) && ours(3), 12.),
            4 => (ours(0) && ours(2) && (ours(1) || ours(3)), 15.),
            _ => return false,
        };
        let field = &mut self.theater;
        field.held = if holds { field.held + dt } else { 0. };
        if field.held < duration {
            return false;
        }
        if field.variant == 1 && field.sector < 3 {
            field.sector += 1;
            field.held = 0.;
            self.supply(Side::Ours, 5.);
            return false;
        }
        true
    }
}
