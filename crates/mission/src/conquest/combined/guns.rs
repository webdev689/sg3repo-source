//! Assignment of specialist weapons. Only a confirmed target earns a warning. Both ends of
//! a direct shot are checked again at release. The indirect gun instead commits to the reported spot.
use super::*;
use crate::rank::Class;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Weapon {
    Flak,
    Rocket,
    Machine,
    Howitzer,
}

impl Weapon {
    const ALL: [Self; 4] = [Self::Flak, Self::Rocket, Self::Machine, Self::Howitzer];
    const fn kind(self) -> &'static str {
        match self {
            Self::Flak => "flak",
            Self::Rocket => "antiTank",
            Self::Machine => "turret",
            Self::Howitzer => "howitzer",
        }
    }
    const fn warning(self) -> f64 {
        match self {
            Self::Flak => 0.85,
            Self::Rocket => 1.6,
            Self::Machine => 1.2,
            Self::Howitzer => 3.,
        }
    }
    const fn reload(self) -> f64 {
        match self {
            Self::Flak => 0.25,
            Self::Rocket => 6.4,
            Self::Machine => 2.2,
            Self::Howitzer => 16.,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Detail {
    weapon: Weapon,
    id: u32,
    foe: u32,
    from: Position,
    to: Position,
    fires: f64,
    spent: Option<f64>,
}

impl Detail {
    fn from(weapon: Weapon, id: u32, foe: u32, from: Position, to: Position) -> Self {
        Self { weapon, id, foe, from, to, fires: 0., spent: None }
    }
}

impl Conquest {
    pub(super) fn handling_gun(&self, id: u32) -> bool {
        self.combined.guns.iter().flatten().flatten().any(|gun| gun.id == id)
    }

    pub(in crate::conquest) fn crew_busy(&self, id: u32) -> bool {
        self.handling_gun(id) || self.under_repair(id)
    }

    pub(in crate::conquest) fn special_aim(&self, id: u32) -> Option<Position> {
        let gun = self.combined.guns.iter().flatten().flatten().find(|gun| gun.id == id)?;
        let [x, y, z] = gun.to;
        Some([x, y + if gun.weapon == Weapon::Howitzer { 45. } else { 0. }, z])
    }

    pub(in crate::conquest) fn special_task(&self, foe: &Enemy) -> Option<(Point, Point)> {
        if !self.theater.enabled {
            return None;
        }
        if let Some(site) = self.work_site(foe.id) {
            return Some(site);
        }
        let aim = self.special_aim(foe.id)?;
        Some(([foe.x, foe.z], flat(aim)))
    }

    fn gunner_free(&self, foe: &Enemy) -> bool {
        ready(foe)
            && self.work_site(foe.id).is_none()
            && !self.handling_gun(foe.id)
            && self.incoming(foe.march.map_or(Side::Ours, |march| march.side), [foe.x, foe.z]).is_none()
    }

    fn available_gun(&self, run: &Run, side: Side, car: &Vehicle) -> bool {
        car.fielded
            && car.hostile == (side == Side::Theirs)
            && car.hp > 0.
            && car.alive()
            && car.running
            && car.rounds()[0] > 0
            && !self.deserted(car.id)
            && !self.under_repair(car.id)
            && !self.rolling(car.id)
            && self.delivery_to(car.id).is_none()
            && !run.gunners().into_iter().any(|(_, gunner)| gunner.car == car.id)
    }

    fn trained_on(&self, run: &Run, side: Side, weapon: Weapon) -> Option<Detail> {
        match weapon {
            Weapon::Flak => {
                let flight = self.combined.flights[side.other() as usize]?;
                let to = flight.position(self.t);
                let land = run.land.as_deref()?;
                let range = |car: &Vehicle| apart([car.x, car.z], flat(to));
                if let Some(car) = run
                    .vehicles
                    .iter()
                    .filter(|car| {
                        car.frame == Frame::Panther
                            && range(car) <= 135.
                            && self.available_gun(run, side, car)
                            && land.sees(&run.damage, car.muzzle(), to)
                    })
                    .min_by(|a, b| range(a).total_cmp(&range(b)))
                {
                    return Some(Detail::from(weapon, car.id, flight.id, car.muzzle(), to));
                }
                self.soldiers(run, side)
                    .filter_map(|foe| {
                        let from = [foe.x, run.soles(foe) + 1.4, foe.z];
                        let far = apart(flat(from), flat(to));
                        if far > 79. || !self.gunner_free(foe) || !Self::sight_past(run, from, to, None) {
                            return None;
                        }
                        Some((far, Detail::from(weapon, foe.id, flight.id, from, to)))
                    })
                    .min_by(|a, b| a.0.total_cmp(&b.0))
                    .map(|(_, gun)| gun)
            }
            Weapon::Rocket => {
                let mut best = (63., None);
                for car in run.vehicles.iter().filter(|car| self.enemy_hull(side, car)) {
                    let to = [car.x, car.y + 1.1, car.z];
                    for foe in self.soldiers(run, side) {
                        let far = apart([foe.x, foe.z], flat(to));
                        if far < 7. || far >= best.0 || !self.gunner_free(foe) || foe.rifle?.class == Class::Scout {
                            continue;
                        }
                        let from = [foe.x, run.soles(foe) + 1.4, foe.z];
                        if !self.obscured(from, to) && Self::sight_past(run, from, to, Some(car.id)) {
                            best = (far, Some(Detail::from(weapon, foe.id, car.id, from, to)));
                        }
                    }
                }
                best.1
            }
            Weapon::Machine => {
                if self.t < 8. {
                    return None;
                }
                for foe in self.soldiers(run, side) {
                    if !self.gunner_free(foe)
                        || !self
                            .posts
                            .iter()
                            .any(|post| post.holder == Some(side) && apart(post.at, [foe.x, foe.z]) < 12.)
                    {
                        continue;
                    }
                    let from = [foe.x, run.soles(foe) + 1.25, foe.z];
                    let target = self
                        .soldiers(run, side.other())
                        .filter_map(|other| {
                            let to = [other.x, run.soles(other) + 1., other.z];
                            let far = apart(flat(from), flat(to));
                            if far > 70. || self.obscured(from, to) || !Self::sight_past(run, from, to, None) {
                                return None;
                            }
                            Some((far, Detail::from(weapon, foe.id, other.id, from, to)))
                        })
                        .min_by(|a, b| a.0.total_cmp(&b.0));
                    if let Some((_, gun)) = target {
                        return Some(gun);
                    }
                }
                None
            }
            Weapon::Howitzer => {
                let car = run
                    .vehicles
                    .iter()
                    .find(|car| car.frame == Frame::Meerkat && self.available_gun(run, side, car))?;
                if self.theater.event == 5 || self.incoming_hull(side, car).is_some() {
                    return None;
                }
                let reported = self.last_report(run, side, [car.x, car.z], 70. ..245.)?;
                let mut to = floor(run, reported);
                to[1] += 0.45;
                Some(Detail::from(weapon, car.id, 0, car.muzzle(), to))
            }
        }
    }

    /// Lose the shot when a medic is called, a hull rolls, the crew hands over to a player or the target
    /// takes cover. A vehicle can also outrun an anti-tank gunner in the last part of the warning.
    fn tracks_detail(&self, run: &Run, side: Side, gun: &mut Detail) -> bool {
        let from = match run.vehicle(gun.id) {
            Some(car) => {
                if !self.available_gun(run, side, car) || self.incoming_hull(side, car).is_some() {
                    return false;
                }
                car.muzzle()
            }
            None => {
                let Some(foe) = self.soldiers(run, side).find(|foe| foe.id == gun.id && ready(foe)) else {
                    return false;
                };
                if self.incoming(side, [foe.x, foe.z]).is_some() || apart(flat(gun.from), [foe.x, foe.z]) > 1.2 {
                    return false;
                }
                [foe.x, run.soles(foe) + 1.35, foe.z]
            }
        };
        gun.from = from;
        match gun.weapon {
            Weapon::Flak => {
                let Some(flight) = self.combined.flights[side.other() as usize] else { return false };
                gun.to = flight.position(self.t);
                flight.id == gun.foe
                    && flight.hp > 0.
                    && run.land.as_deref().is_some_and(|land| land.sees(&run.damage, from, gun.to))
            }
            Weapon::Rocket => {
                let Some(car) = run.vehicle(gun.foe).filter(|car| self.enemy_hull(side, car)) else { return false };
                if gun.fires - self.t > 0.38 {
                    gun.to = [car.x, car.y + 1.1, car.z];
                }
                !self.obscured(from, gun.to) && Self::sight_past(run, from, gun.to, Some(car.id))
            }
            Weapon::Machine => {
                let Some(target) = self.soldiers(run, side.other()).find(|foe| foe.id == gun.foe) else { return false };
                gun.to = [target.x, run.soles(target) + 1., target.z];
                !self.obscured(from, gun.to) && Self::sight_past(run, from, gun.to, None)
            }
            Weapon::Howitzer => self.theater.event != 5,
        }
    }

    fn shoot_detail(&mut self, run: &mut Run, side: Side, gun: Detail) -> bool {
        let now = run.t;
        let [x, _, z] = gun.from;
        let mounted = if let Some(car) = run.car(gun.id) {
            if !car.fire(now) {
                return false;
            }
            car.turret.spent += 1;
            true
        } else {
            false
        };
        match gun.weapon {
            Weapon::Howitzer => self.loft(run, gun.id, side, gun.from, gun.to),
            Weapon::Rocket => {
                run.sound_at("cannon", x, z);
                let ray = core::array::from_fn(|i| gun.to[i] - gun.from[i]);
                let (stop, hit) = self.field_round(run, None, gun.from, ray, 2);
                let at = core::array::from_fn(|i| gun.from[i] + stop * ray[i]);
                run.burst(at, "#f8a455", 15, 5.);
                if hit == Some(gun.foe) {
                    run.batter_hull(gun.foe, 43., [x, z], true);
                }
                self.pin(run, side, at, 4., 0.6);
            }
            Weapon::Flak => {
                run.sound_at("raiderShot", x, z);
                run.burst(gun.to, "#fba94e", 10, 5.);
                if let Some(flight) = &mut self.combined.flights[side.other() as usize] {
                    flight.hp -= if mounted { 0.42 } else { 0.28 };
                }
            }
            Weapon::Machine => {
                run.sound_at("raiderShot", x, z);
                self.pin(run, side, gun.to, 7.5, 1.45);
                if let Some(index) = self.parapet(gun.from, gun.to) {
                    self.chip(run, index);
                } else {
                    self.cut_down(run, side, gun.foe, 1.25, gun.to);
                }
            }
        }
        true
    }

    pub(super) fn specialists(&mut self, run: &mut Run, side: Side) {
        let index = side as usize;
        for weapon in Weapon::ALL {
            let slot = weapon as usize;
            let current = self.combined.guns[index][slot].take();
            let Some(mut gun) = current else {
                if self.t < self.combined.reload[index][slot] {
                    continue;
                }
                self.combined.reload[index][slot] = self.t + 0.42;
                let Some(mut gun) = self.trained_on(run, side, weapon) else { continue };
                gun.fires = self.t + weapon.warning();
                let sound = if weapon == Weapon::Howitzer { "tankLay" } else { "raiderLay" };
                run.sound_at(sound, gun.from[0], gun.from[2]);
                if weapon == Weapon::Howitzer {
                    run.sound_at("orbAim", gun.to[0], gun.to[2]);
                }
                self.combined.guns[index][slot] = Some(gun);
                continue;
            };
            if let Some(spent) = gun.spent {
                if self.t - spent < 0.22 {
                    self.combined.guns[index][slot] = Some(gun);
                }
                continue;
            }
            if !self.tracks_detail(run, side, &mut gun) {
                self.combined.reload[index][slot] = self.t + 0.45;
                continue;
            }
            if self.t >= gun.fires {
                if self.shoot_detail(run, side, gun) {
                    gun.spent = Some(self.t);
                    self.combined.reload[index][slot] = self.t + weapon.reload();
                } else if self.t > gun.fires + 0.4 {
                    self.combined.reload[index][slot] = self.t + 1.;
                    continue;
                }
            }
            self.combined.guns[index][slot] = Some(gun);
        }
    }

    pub(super) fn write_guns(&self, out: &mut Writer<'_>, run: &Run) {
        for side in Side::BOTH {
            for gun in self.combined.guns[side as usize].iter().flatten() {
                let (at, hp) = if let Some(car) = run.vehicle(gun.id) {
                    ([car.x, car.y, car.z], car.hp / car.full)
                } else if let Some(foe) = self.soldiers(run, side).find(|foe| foe.id == gun.id) {
                    ([foe.x, run.soles(foe), foe.z], foe.hp / foe.full)
                } else {
                    continue;
                };
                Asset {
                    kind: gun.weapon.kind(),
                    side,
                    id: gun.id,
                    at,
                    target: gun.to,
                    yaw: bearing(flat(gun.from), flat(gun.to)),
                    hp,
                    action: if gun.spent.is_some() { 2 } else { 1 },
                    eta: gun.spent.map_or(gun.fires, |spent| spent + 0.22) - self.t,
                }
                .write(out);
            }
        }
    }
}
