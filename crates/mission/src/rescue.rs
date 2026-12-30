//! The first recovery, between the radio check and the walk to the intake.
//! Only the final outcome belongs to the file. Before then a reload starts in an intact bay.
use crate::maths::{angle, ease, mix};
use crate::run::Run;
use crate::tick::DT;
use rules::recovery::{Event, Helper, LIFT_TICKS, LOWER_TICKS, Recovery, State, Treatment};

pub const HALE: (f64, f64) = (1.2, 427.45);
pub const SHELTER: (f64, f64) = (-1.75, 430.);
const VIEW: (f64, f64) = (-1.4, 431.2);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Phase {
    Find,
    Lift,
    Carry,
    Lower,
    Blast,
    Aid,
    Revive,
    Loss,
    Done,
}

impl Phase {
    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Find => "find",
            Self::Lift => "lift",
            Self::Carry => "carry",
            Self::Lower => "lower",
            Self::Blast => "blast",
            Self::Aid => "aid",
            Self::Revive => "revive",
            Self::Loss => "loss",
            Self::Done => "done",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Rescue {
    Move(Recovery<()>),
    Blast(u32),
    Aid(Recovery<()>),
    Loss(u32),
    Done(u32),
}

impl Rescue {
    pub(crate) const fn start(done: bool) -> Self {
        if done { Self::Done(0) } else { Self::Move(Recovery::down()) }
    }

    #[must_use]
    pub const fn phase(self) -> Phase {
        match self {
            Self::Move(action) => match action.state() {
                State::Lift => Phase::Lift,
                State::Carry => Phase::Carry,
                State::Lower => Phase::Lower,
                _ => Phase::Find,
            },
            Self::Blast(_) => Phase::Blast,
            Self::Aid(action) => match action.state() {
                State::Revive => Phase::Revive,
                _ => Phase::Aid,
            },
            Self::Loss(_) => Phase::Loss,
            Self::Done(_) => Phase::Done,
        }
    }

    #[must_use]
    pub fn age(self) -> f64 {
        let ticks = match self {
            Self::Move(action) | Self::Aid(action) => action.ticks(),
            Self::Blast(ticks) | Self::Loss(ticks) | Self::Done(ticks) => ticks,
        };
        f64::from(ticks) * DT
    }
}

/// Ease to an exact mark from any valid interaction position, with no extra hidden camera state.
fn advance(tick: u32, duration: u32) -> f64 {
    if tick >= duration {
        return 1.;
    }
    let prev = ease(f64::from(tick - 1) / f64::from(duration));
    let now = ease(f64::from(tick) / f64::from(duration));
    (now - prev) / (1. - prev)
}

impl Run {
    pub(crate) fn rescuing(&self) -> bool {
        self.rescue.is_some_and(|rescue| !matches!(rescue.phase(), Phase::Loss | Phase::Done))
    }

    pub(crate) fn carrying(&self) -> bool {
        self.rescue.is_some_and(|rescue| rescue.phase() == Phase::Carry)
    }

    pub(crate) fn rescue_locked(&self) -> bool {
        self.rescue.is_some_and(|rescue| matches!(rescue.phase(), Phase::Lift | Phase::Lower | Phase::Blast))
    }

    fn rescue_phase(&mut self, rescue: Rescue) {
        self.rescue = Some(rescue);
        self.player.vx = 0.;
        self.player.vz = 0.;
        self.player.y = 1.61;
        self.walk = 0.;
        self.sprint = false;
    }

    pub(crate) fn rescue_use(&mut self) {
        let Some(Rescue::Move(mut action)) = self.rescue else { return };
        if action.lift((), self.near(HALE.0, HALE.1)) || (self.near(SHELTER.0, SHELTER.1) <= 1.10 && action.lower(())) {
            self.rescue_phase(Rescue::Move(action));
        }
    }

    fn align(&mut self, (x, z): (f64, f64), amount: f64) {
        self.player.x = mix(self.player.x, x, amount);
        self.player.z = mix(self.player.z, z, amount);
    }

    fn rescue_look(&mut self, yaw: f64, pitch: f64, amount: f64) {
        let me = &mut self.player;
        me.yaw = if amount == 1. { yaw } else { angle(me.yaw + angle(yaw - me.yaw) * amount) };
        me.pitch = mix(me.pitch, pitch, amount);
    }

    pub(crate) fn rescue_tick(&mut self, interact: bool) {
        let Some(rescue) = self.rescue else { return };
        match rescue {
            Rescue::Move(mut action) => {
                // Only this scene moves the pilot onto marks and cuts to a breach on set-down.
                let ticks = action.ticks().saturating_add(1);
                match action.state() {
                    State::Lift => {
                        let amount = advance(ticks, LIFT_TICKS);
                        self.align(HALE, amount);
                        self.rescue_look(0., 0., amount);
                    }
                    State::Lower => {
                        if ticks <= 18 {
                            self.align(SHELTER, advance(ticks, 18));
                        } else {
                            self.align(VIEW, advance(ticks - 18, LOWER_TICKS - 18));
                        }
                        self.rescue_look(0.25, -0.22, advance(ticks, LOWER_TICKS));
                    }
                    _ => {}
                }
                let carrier = Helper { id: (), distance: self.near(HALE.0, HALE.1), holding: false };
                match action.tick(Some(carrier), Treatment::AttemptOnly) {
                    Some(Event::Lifted) => self.rescue_phase(Rescue::Move(action)),
                    Some(Event::SetDown) => {
                        self.aided(false);
                        self.rescue_phase(Rescue::Blast(0));
                    }
                    _ => self.rescue = Some(Rescue::Move(action)),
                }
            }
            Rescue::Blast(age) => {
                let ticks = age + 1;
                if ticks > 144 {
                    self.rescue_look(-0.29, -0.79, advance(ticks - 144, 72));
                }
                if ticks == 216 {
                    self.rescue_phase(Rescue::Aid(Recovery::down()));
                } else {
                    self.rescue = Some(Rescue::Blast(ticks));
                }
            }
            Rescue::Aid(mut action) => {
                let medic = Helper { id: (), distance: self.near(SHELTER.0, SHELTER.1), holding: interact };
                if action.tick(Some(medic), Treatment::AttemptOnly) == Some(Event::Attempted) {
                    // Only Hale's failed attempt opens the route and commits the checkpoint.
                    self.rescue = Some(Rescue::Loss(0));
                    self.profile.rescue_done = true;
                    self.start_hollow();
                    self.checkpoint(crate::Step::Search);
                } else {
                    self.rescue = Some(Rescue::Aid(action));
                }
            }
            Rescue::Loss(age) => {
                self.rescue = Some(if age + 1 == 372 { Rescue::start(true) } else { Rescue::Loss(age + 1) });
            }
            Rescue::Done(age) => self.rescue = Some(Rescue::Done(age.saturating_add(1))),
        }
    }
}
