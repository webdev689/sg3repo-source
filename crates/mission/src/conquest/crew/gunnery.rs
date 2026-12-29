//! Firing orders for an army crew. Cooldown, lockout, ammunition and launch velocity belong
//! to the hull. Warnings, burst lengths and the decision to break contact belong to the gunner.
use super::{
    Arms, BEAT, BURST, Conquest, Crew, Duty, Frame, LAY, LOOKS, Mark, OPEN, RELOAD, REST, Run, STILL, Side, TRACKS,
    Vehicle, WARN, apart, hypot, max, min,
};
use crate::vehicle::arms::Trigger;

impl Arms {
    pub(in crate::conquest) const fn warning(self) -> f64 {
        match self {
            Self::Cannon | Self::Siege => LAY,
            Self::Launcher | Self::Salvo => 1.2,
            _ => WARN,
        }
    }

    pub(in crate::conquest) const fn burst(self) -> u32 {
        match self {
            Self::Rack => 0,
            Self::Roof => BURST,
            Self::Machine => 10,
            Self::Repeater => 5,
            Self::Autocannon => 6,
            Self::Launcher => 2,
            Self::Salvo => 3,
            Self::Cannon | Self::Siege => 1,
        }
    }
}

impl Crew {
    fn disengage(&mut self) {
        self.turn(Duty::Hold);
        self.mark = None;
        self.rounds = 0;
        self.cool = 0.75;
        self.looks = 0.;
    }
}

impl Conquest {
    /// No splash under the firing vehicle, its own infantry, friendly hulls or a nearby commander.
    /// Check the last tracked point again at release, even during a cannon's locked warning.
    pub(super) fn clear_blast(&self, run: &Run, car: &Vehicle, side: Side, at: [f64; 3]) -> bool {
        let radius = car.fitted().splash();
        if radius == 0. {
            return true;
        }
        let target = [at[0], at[2]];
        let clear = radius + 1.;
        apart([car.x, car.z], target) >= 12.
            && (side != Side::Ours || run.vacant(clear, |x, z| apart([x, z], target)))
            && !run
                .vehicles
                .iter()
                .any(|other| other.hostile == (side == Side::Theirs) && other.intact() && other.blast_gap(at) < clear)
            && !self.soldiers(run, side).any(|ally| apart([ally.x, ally.z], target) < clear)
    }

    pub(in crate::conquest) fn crew_fires(&mut self, run: &mut Run, crew: &mut Crew, dt: f64) {
        let now = run.t;
        let Some(held) = run.car(crew.id) else { return };
        let arms = held.fitted();
        if arms == Arms::Rack || !held.intact() || !held.running || held.hostile != (crew.side == Side::Theirs) {
            return;
        }
        held.cycle(dt);
        if held.rounds()[0] == 0 || held.turret.locked {
            crew.disengage();
            return;
        }
        let car = *held;
        let tank = car.frame == Frame::Meerkat;
        let cannon = arms == Arms::Cannon;
        let roof = arms == Arms::Roof;
        crew.age += dt;
        crew.cool -= dt;
        crew.looks -= dt;
        // The field cannon commits to a point. Sidestepping after lock still works, while a takeover
        // or a friendly entering the blast radius cancels the shot even during that last fraction.
        let locked = cannon && crew.duty == Duty::Warn && crew.age > LAY - STILL;
        let open = crew.duty == Duty::Open;
        let at = if crew.looks <= 0. && crew.duty == Duty::Hold {
            crew.looks = LOOKS;
            let found = self.finds(run, &car, crew.side, crew.mark);
            crew.mark = found.map(|(mark, _)| mark);
            found.map(|(_, at)| at)
        } else {
            crew.mark.filter(|_| !open && !locked).and_then(|mark| self.in_sights(run, &car, crew.side, mark))
        };
        if locked {
            if let Some(Mark::Hull(id)) = crew.mark
                && !run.vehicle(id).is_some_and(|other| self.enemy_hull(crew.side, other))
            {
                crew.disengage();
                return;
            }
        } else if at.is_none() && matches!(crew.duty, Duty::Fire | Duty::Warn) {
            crew.disengage();
            return;
        }
        if let Some(at) = at {
            let step = if crew.duty == Duty::Hold || tank { f64::INFINITY } else { TRACKS * dt };
            let line: [f64; 3] = core::array::from_fn(|i| at[i] - crew.aim[i]);
            let share = min(1., step / max(1e-6, hypot(&line)));
            crew.aim = core::array::from_fn(|i| crew.aim[i] + line[i] * share);
        } else if crew.duty == Duty::Hold {
            crew.aim = car.point([0., 2.4, -40.]);
        }
        if (locked || crew.duty == Duty::Fire) && !self.clear_blast(run, &car, crew.side, crew.aim) {
            crew.disengage();
            return;
        }
        let Some(held) = run.car(crew.id) else { return };
        let aligned = if locked || open {
            true
        } else if cannon || roof {
            held.aim(crew.aim, dt) < 0.1
        } else {
            held.lay(crew.aim, dt);
            held.aligned(crew.aim)
        };
        let muzzle = held.muzzle();
        match crew.duty {
            Duty::Hold if at.is_some() && crew.cool <= 0. && aligned => {
                crew.turn(Duty::Warn);
                let sound = if tank || arms == Arms::Siege { "tankLay" } else { "raiderLay" };
                run.sound_at(sound, muzzle[0], muzzle[2]);
            }
            Duty::Warn if crew.age >= arms.warning() && cannon => {
                if !held.fire(now) {
                    return;
                }
                held.turret.spent += 1;
                let ray: [f64; 3] = core::array::from_fn(|i| crew.aim[i] - muzzle[i]);
                let (way, far) = (held.gun().1, hypot(&ray));
                let to = core::array::from_fn(|i| muzzle[i] + way[i] * far);
                self.lob(run, crew.id, muzzle, to, None);
                crew.turn(Duty::Open);
            }
            Duty::Warn if crew.age >= arms.warning() => {
                crew.turn(Duty::Fire);
                crew.rounds = 0;
            }
            Duty::Fire if crew.age > 1.4 => crew.disengage(),
            Duty::Fire if aligned && (!roof || crew.age >= f64::from(crew.rounds) * BEAT) && held.fire(now) => {
                held.turret.spent += 1;
                crew.rounds += 1;
                if roof {
                    self.crew_round(run, crew, muzzle);
                } else {
                    let shot = *held;
                    self.against(run, crew.side, |run, fight| {
                        run.launch_round(&shot, Trigger::Crew(crew.side), Some(fight));
                    });
                }
                if crew.rounds >= arms.burst() {
                    if tank {
                        crew.turn(Duty::Open);
                    } else {
                        crew.turn(Duty::Hold);
                        crew.cool = if roof { REST } else { 1.4 };
                    }
                }
            }
            Duty::Open if crew.age >= OPEN => {
                crew.turn(Duty::Hold);
                crew.cool = RELOAD;
                run.sound_at("breechShut", muzzle[0], muzzle[2]);
            }
            _ => {}
        }
    }
}
