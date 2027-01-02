//! A normal order goes to a soldier or the whole squad. Aim at a parked call and Regroup to assign a driver.
use super::{HEARS, Mate, Order, POINTED, Squad, apart};
use crate::Command;
use crate::conquest::{Conquest, Escort};
use crate::land::STEP;
use crate::maths::hypot;
use crate::run::Run;
use crate::vehicle::turret::way;
use alloc::boxed::Box;

impl Run {
    /// The one squadmate the player looks straight at, whom an order is then for alone.
    pub(super) fn pointed(&self) -> Option<u32> {
        let me = &self.player;
        let (yaw, pitch) = self.bore_angles();
        let off = |mate: &Mate| {
            let bearing = libm::atan2(mate.body.x - me.x, me.z - mate.body.z);
            crate::maths::angle(bearing - yaw).abs()
        };
        let squad = self.squad.as_ref()?;
        let near = |mate: &&Mate| {
            let there = mate.up() && !mate.out && mate.seat.is_none() && squad.obeys(self.seat, mate);
            let gap = apart(mate.at(), [me.x, me.z]);
            if !there || gap >= HEARS || off(mate) >= POINTED {
                return false;
            }
            let eye = [me.x, me.y, me.z];
            let y = mate.body.motion.height + 0.95;
            let aim = me.y + gap * libm::tan(pitch);
            (aim - y).abs() <= 0.95 + gap * POINTED
                && self.rifle_sight(eye, [mate.body.x, aim.clamp(y - 0.55, y + 0.6), mate.body.z])
        };
        squad.mates.iter().filter(near).min_by(|a, b| off(a).total_cmp(&off(b))).map(|mate| mate.slot)
    }

    /// Orders are applied by the rules for this seat, including on a replayed Company turn.
    pub(crate) fn squad_command(&mut self, command: Command) -> bool {
        match command {
            Command::SetDown => {
                self.with_squad(Squad::lower_here);
                return true;
            }
            Command::Carry => {
                self.with_squad(Squad::lift_here);
                return true;
            }
            Command::Regroup if self.assign_driver() => return true,
            Command::RequestSupport => {
                self.request_support(self.pointed());
                return true;
            }
            Command::Follow
            | Command::HoldPosition
            | Command::Regroup
            | Command::Revive
            | Command::Evacuate
            | Command::MoveHold
            | Command::FocusFire => {}
            _ => return false,
        }
        let pointed = self.pointed();
        self.with_squad(|squad, run| {
            if squad.down.is_some() || squad.out {
                return;
            }
            if matches!(command, Command::Revive | Command::Evacuate) {
                return squad.send_help(run, pointed, command == Command::Evacuate);
            }
            if command == Command::FocusFire {
                return run.along_bore(run.bore_angles(), |run| squad.focus_fire(run));
            }
            let station = if command == Command::MoveHold {
                let Some(place) = run.ordered_position() else {
                    run.advise("Aim at open ground within 40 m");
                    return;
                };
                Some(place)
            } else {
                None
            };
            // A ground or enemy mark uses the crosshair for the destination. A friendly in front
            // of it must not silently turn that mark into an order to just one soldier.
            let mut first = None;
            let mut posts = 0..3;
            for at in 0..squad.mates.len() {
                let mate = &squad.mates[at];
                if !mate.up() || mate.out || !squad.obeys(run.seat, mate) {
                    continue;
                }
                if station.is_none() && pointed.is_some_and(|slot| slot != mate.slot) {
                    continue;
                }
                let order = if let Some(place) = station {
                    if mate.errand.is_some() || squad.busy(mate.slot) || squad.carries(mate.slot) {
                        continue;
                    }
                    let Some(spot) = posts.find_map(|n| run.post_beside(place, n)) else { continue };
                    Order::Hold(spot)
                } else {
                    match command {
                        Command::HoldPosition => Order::Hold([mate.body.x, mate.body.motion.height, mate.body.z]),
                        Command::Regroup => Order::Regroup,
                        _ => Order::Follow,
                    }
                };
                let mate = &mut squad.mates[at];
                mate.order = order;
                mate.focus = None;
                mate.errand = None;
                mate.evacuate = false;
                mate.escort = None;
                mate.mind.forget();
                let line = if station.is_some() { "moving" } else { mate.order.name() };
                first.get_or_insert((mate.slot, line));
            }
            if let Some((slot, what)) = first {
                squad.say(run.t, slot, what);
                run.sound("comm");
            } else {
                run.advise("No free squadmate");
            }
        });
        true
    }

    /// Stop at the first surface. A wall, a hull or the top of an inaccessible prop isn't a post.
    fn ordered_position(&self) -> Option<[f64; 3]> {
        let me = &self.player;
        let (yaw, pitch) = self.bore_angles();
        let (eye, ray) = ([me.x, me.y, me.z], way(yaw, pitch));
        let hit = self.met(eye, ray, 40.)?;
        if self.facing_of(&hit)[1] < 0.65
            || self.hull_hit(eye, ray, hit.far).is_some()
            || self.barrier_hit(eye, ray, hit.far).is_some()
            || self.damage.nearest(eye, ray, hit.far).is_some()
        {
            return None;
        }
        self.post_beside(hit.at, 0)
    }

    /// Spread the team either side of the centre while remaining on the same walkable floor.
    fn post_beside(&self, [x, y, z]: [f64; 3], index: usize) -> Option<[f64; 3]> {
        let land = self.land.as_deref()?;
        let (yaw, _) = self.bore_angles();
        let (sin, cos) = (libm::sin(yaw), libm::cos(yaw));
        let offsets = match index {
            0 => &[(0., 0.)][..],
            1 => &[(-2.4, 0.), (-1.6, 1.2), (0., 2.4)][..],
            _ => &[(2.4, 0.), (1.6, 1.2), (0., -2.4)][..],
        };
        offsets.iter().find_map(|&(side, back)| {
            let (a, b) = (x + side * cos - back * sin, z + side * sin + back * cos);
            let feet = land.floor_at(a, b, y, 0.25);
            let spot = [a, feet, b];
            let open = (feet - y).abs() < STEP
                && land.past(a, b).is_none()
                && land.stands(a, feet, b, 0.36)
                && (land.storey(spot) - feet).abs() < STEP
                && (land.reaches(a, b) || land.by_stairs(spot))
                && !self.hulled([a, b], feet)
                && !self.crosses_works([x, z], [a, b], y);
            open.then_some(spot)
        })
    }

    /// Use the actual sightline, including intervening walls and other vehicles. Never requisition a
    /// field crew's hull, another commander's call, an occupied vehicle or a moving vehicle.
    fn assign_driver(&mut self) -> bool {
        if self.aim < 0.5 || self.gunner.is_some() {
            return false;
        }
        let me = &self.player;
        let (yaw, pitch) = self.bore_angles();
        let (eye, ray) = ([me.x, me.y, me.z], way(yaw, pitch));
        let Some((far, id)) = self.first_hull(None, eye, ray, 8.) else { return false };
        let Some(car) = self.vehicle(id).copied() else { return false };
        if !car.intact()
            || car.fielded
            || car.hostile
            || !car.running
            || self.left_behind(&car)
            || !car.roam.is_some_and(|gear| gear.by == self.seat && gear.settled(&car, 0.5))
            || !car.boarding_path(self, me)
            || self.met(eye, ray, far).is_some()
            || self.gunners().iter().any(|(_, seat)| seat.car == id)
            || self.riders().any(|(_, car, _)| car == id)
        {
            return false;
        }
        let Some(squad) = &mut self.squad else { return false };
        if squad.mates.iter().any(|mate| mate.escort.as_ref().is_some_and(|order| order.id() == id)) {
            self.advise("Driver already on the way");
            return true;
        }
        let available = |mate: &Mate| {
            squad.obeys(self.seat, mate)
                && mate.free_to_ride()
                && mate.seat.is_none()
                && mate.escort.is_none()
                && !squad.busy(mate.slot)
                && !squad.carries(mate.slot)
                && apart(mate.at(), [me.x, me.z]) <= HEARS
        };
        let near = |mate: &Mate| car.gap(mate.body.x, mate.body.z);
        let nearest = squad
            .mates
            .iter()
            .enumerate()
            .filter(|(_, mate)| available(mate))
            .min_by(|(_, a), (_, b)| near(a).total_cmp(&near(b)));
        let Some((at, _)) = nearest else {
            self.advise("No free squadmate nearby");
            return true;
        };
        let mate = &mut squad.mates[at];
        mate.focus = None;
        mate.escort = Some(Box::new(Escort::new(&car, self.t)));
        mate.order = Order::Follow;
        mate.mind.forget();
        self.sound("comm");
        self.advise("Driver assigned. Order Follow to dismount.");
        true
    }
}

impl Squad {
    /// The same body and occluders the player's rifle sees. Keep movement and rescue orders intact.
    fn focus_fire(&mut self, run: &mut Run) {
        let me = &run.player;
        let eye = [me.x, me.y, me.z];
        let ray = way(me.yaw, me.pitch);
        let sight = run.host.iter().filter_map(|foe| {
            if foe.hp <= 0.
                || foe.t < 0.
                || foe.phased()
                || foe.ordeal.gone.is_some()
                || foe.appearance <= 0.4
                || foe.spoor.is_some_and(|trail| trail.sleeping())
            {
                return None;
            }
            let hit = run.target(foe)?;
            let far = hit.dist / libm::cos(me.pitch);
            (far > 0. && far <= 60.).then_some((foe.id, far))
        });
        let mark = sight.min_by(|a, b| a.1.total_cmp(&b.1)).filter(|&(_, far)| {
            let to = crate::ordnance::sight::along(eye, ray, far);
            Conquest::sight_past(run, eye, to, None)
                && !run.smoke_between(eye, to)
                && run.barrier_hit(eye, ray, far).is_none()
                && run.damage.nearest(eye, ray, far).is_none()
        });
        let Some((id, _)) = mark else {
            run.advise("Aim at a visible enemy");
            return;
        };
        let mut first = None;
        for at in 0..self.mates.len() {
            let mate = &self.mates[at];
            if !mate.up()
                || mate.out
                || !self.obeys(run.seat, mate)
                || mate.errand.is_some()
                || self.busy(mate.slot)
                || self.carries(mate.slot)
                || mate.escort.is_some()
                || mate.seat.is_some()
            {
                continue;
            }
            let mate = &mut self.mates[at];
            mate.focus = Some((id, run.t + 12.));
            mate.mind.looks = 0.;
            first.get_or_insert(mate.slot);
        }
        if let Some(slot) = first {
            self.say(run.t, slot, "focus");
            run.sound("comm");
        } else {
            run.advise("No free squadmate");
        }
    }

    /// The order to see to whoever is down: to the squadmate the player looks at, or else the nearest.
    pub(super) fn send_help(&mut self, run: &mut Run, pointed: Option<u32>, lift: bool) {
        let me = [run.player.x, run.player.z];
        // A carry order may change our own responder's plan en route. Hands already on
        // the patient, another commander's responder and a committed carry keep priority.
        let eligible = |mate: &Mate| {
            self.obeys(run.seat, mate)
                && mate.up()
                && !mate.out
                && !run.held_slot(mate.slot)
                && pointed.is_none_or(|slot| slot == mate.slot)
        };
        let responder = |slot| self.mates.iter().position(|mate| mate.up() && mate.errand == Some(slot));
        let lying = self.mates.iter().filter(|mate| {
            !mate.out
                && mate.fall.is_some_and(|fall| fall.helper().is_none())
                && responder(mate.slot).is_none_or(|at| lift && !self.mates[at].evacuate && eligible(&self.mates[at]))
        });
        let distance = |mate: &Mate| hypot(&[apart(mate.at(), me), mate.body.motion.height - run.player.motion.height]);
        let patient = lying.min_by(|a, b| distance(a).total_cmp(&distance(b)));
        let Some(patient) = patient else {
            run.advise("Nobody waiting for help");
            return;
        };
        let (slot, place) = (patient.slot, patient.at());
        let gap = |mate: &Mate| hypot(&[apart(mate.at(), place), mate.body.motion.height - patient.body.motion.height]);
        let free = |mate: &Mate| {
            eligible(mate)
                && mate.errand.is_none()
                && mate.escort.is_none()
                && mate.seat.is_none()
                && !self.busy(mate.slot)
                && !self.carries(mate.slot)
        };
        let near = || {
            self.mates
                .iter()
                .enumerate()
                .filter(|(_, mate)| free(mate))
                .min_by(|(_, a), (_, b)| gap(a).total_cmp(&gap(b)))
                .map(|(at, _)| at)
        };
        let Some(at) = responder(slot).or_else(near) else {
            run.advise("No free squadmate on foot");
            return;
        };
        let what = if lift || self.last_stand() { "carrying" } else { "reviving" };
        let mate = &mut self.mates[at];
        mate.errand = Some(slot);
        mate.evacuate = lift;
        mate.focus = None;
        mate.mind.forget();
        let helper = mate.slot;
        if let Some(wits) = &mut self.wits[helper as usize] {
            wits.told(slot);
        }
        self.say(run.t, helper, what);
        run.sound("comm");
    }
}
