//! The squad as it crosses to and from the page: the guns it goes down with, and then who is where, on their feet or
//! not, with what gun and under what order.

use super::company::Own;
use super::wits::Minds;
use super::{MOST, Mate};
use crate::armory::Loadout;
use crate::json::{Value, Writer, parse};
use crate::run::Run;
use crate::soldier::Soldier;
use alloc::vec::Vec;
use rules::recovery::{Recovery, State};

/// The guns a squad goes down with: the player's own soldier's, unless it is the one in their file, and the
/// squadmates' by pad.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Kits {
    pub me: Option<Loadout>,
    pub mates: Vec<Loadout>,
    /// Who each of them is, the player's own first. Without a word of the player, they are who their file has.
    pub soldiers: Vec<Soldier>,
    pub minds: Minds,
    pub cargo: Option<Value>,
}

/// Those `"soldiers"` names, each as `Soldier::read` has one, or null for nobody in particular; none for no list.
pub(super) fn soldiers(said: &Value) -> Option<Vec<Soldier>> {
    match said.get("soldiers") {
        None => Some(Vec::new()),
        Some(Value::Array(all)) if all.len() <= MOST + 1 => all
            .iter()
            .map(|one| if *one == Value::Null { Some(Soldier::default()) } else { Soldier::read(one) })
            .collect(),
        Some(_) => None,
    }
}

impl Kits {
    /// The kits `{"me":…,"mates":[…],"soldiers":[…]}` names, each as a file keeps the armory's choice, with who has
    /// them; nobody's for no bytes at all, and nothing for anything else.
    #[must_use]
    pub fn read(bytes: &[u8]) -> Option<Self> {
        if bytes.is_empty() {
            return Some(Self::default());
        }
        let said = parse(core::str::from_utf8(bytes).ok()?)?;
        let me = match said.get("me") {
            None | Some(Value::Null) => None,
            Some(kit) => Some(Loadout::parse(kit)?),
        };
        let Some(Value::Array(mates)) = said.get("mates") else { return None };
        let mates: Option<Vec<_>> = mates.iter().map(Loadout::parse).collect();
        let mates = mates.filter(|mates| mates.len() <= MOST)?;
        if let Some(raw) = said.get("cargo") {
            crate::spoils::Finds::default().load(raw, &[0; MOST + 1][..=mates.len()])?;
        }
        Some(Self {
            me,
            mates,
            soldiers: soldiers(&said)?,
            minds: Minds::read(&said),
            cargo: said.get("cargo").cloned(),
        })
    }
}

impl Own {
    /// What the others see of a commander besides their soldier: whose it is, what they throw, what they called and the
    /// patch, the tool or the blade in their hands.
    pub(crate) fn write(&self, out: &mut Writer<'_>, soldier: Soldier, t: f64) {
        out.whole("seat", self.seat as u32);
        if self.service.beyond > 0 {
            out.unseen(|out| out.whole("beyond", self.service.beyond));
        }
        self.support.write_calls(out);
        match &self.thrown {
            Some(thrown) => thrown.write(out),
            None => out.null("thrown"),
        }
        match &self.frag {
            Some(flying) => crate::state::frag(out, flying),
            None => out.null("frag"),
        }
        if let Some(drone) = self.drone {
            drone.write(out, t);
        }
        match (self.patch, soldier.issue()) {
            (Some(patch), None) => out.number("patch", patch.age(soldier, t)),
            (Some(patch), Some(issue)) => {
                out.null("patch");
                out.text("device", issue.name());
                out.unseen(|out| out.number("deviceAge", patch.age(soldier, t)));
            }
            (None, _) => out.null("patch"),
        }
        if self.tool.and_then(|carried| carried.contact(soldier)).is_some() {
            out.flag("repairing", true);
        }
        self.blade.write(out, soldier.melee, t);
        self.heavy.write_worn(out, self.gun);
        self.wells.write(out);
        // What a page is told of its own commander alone. Whatever they do draws on one of these.
        out.unseen(|out| {
            out.whole("random", self.random.state);
            out.whole("scatter", self.scatter.state);
            out.whole("frags", self.frags);
            out.whole("kills", self.kills);
            self.loot.write(out);
            self.firearm.write_recovery(out, t, "selectedKick");
            if let (Some(other), Some(kit)) = (self.other, self.profile.armory) {
                self.firearm.write(out, "selected", kit, t, other.secondary_active);
                other.write(out, t);
            }
            for &(_, rounds) in &self.ammo {
                out.whole("ammo", rounds);
            }
        });
    }
}

impl Run {
    pub(crate) fn write_squad(&self, out: &mut Writer<'_>) {
        let Some(squad) = &self.squad else { return };
        out.open("squad", "{");
        out.whole("me", squad.me);
        out.whole("charges", squad.charges);
        out.whole("given", squad.given);
        out.flag("out", squad.out);
        write_fall(out, squad.down.as_ref());
        out.flag("hot", squad.hot > self.t);
        match self.pointed() {
            Some(slot) if squad.down.is_none() => out.whole("pointed", slot),
            _ => out.null("pointed"),
        }
        match &squad.said {
            Some(line) => {
                out.open("said", "{");
                out.whole("slot", line.slot);
                out.text("what", line.what);
                out.number("born", line.born);
                out.close("}");
            }
            None => out.null("said"),
        }
        squad.write_aid(out, self);
        out.unseen(|out| {
            squad.radio.write(out, self.t);
            for (pad, tally) in squad.tallies.iter().enumerate() {
                tally.write_trial(out, pad as u32);
                if tally.drilled {
                    out.whole("drilled", pad as u32);
                }
            }
            for wits in squad.wits.iter().flatten() {
                wits.write(out);
            }
        });
        out.open("mates", "[");
        for mate in &squad.mates {
            let away = mate.own.is_some() && !squad.played(mate);
            mate.write(out, self, squad.held_for(self.seat, mate.slot, self.t), away);
        }
        out.close("]");
        out.close("}");
    }
}

/// How a soldier on the ground is, and who is seeing to them.
fn write_fall(out: &mut Writer<'_>, fall: Option<&Recovery<u32>>) {
    let Some(fall) = fall else { return out.null("fall") };
    out.open("fall", "{");
    out.text(
        "state",
        match fall.state() {
            State::Down | State::Recovered => "down",
            State::Lift => "lift",
            State::Carry => "carry",
            State::Lower => "lower",
            State::Revive => "revive",
        },
    );
    out.number("age", f64::from(fall.ticks()) * crate::tick::DT);
    match fall.helper() {
        Some(slot) => out.whole("by", slot),
        None => out.null("by"),
    }
    out.close("}");
}

impl Mate {
    /// They as the page draws and lists them, their body and gun by the names the player's own go by.
    fn write(&self, out: &mut Writer<'_>, run: &Run, held: Option<f64>, away: bool) {
        let t = run.t;
        out.open("", "{");
        out.whole("slot", self.slot);
        self.soldier.write_blade(out);
        let me = &self.body;
        out.open("p", "{");
        for (key, value) in [
            ("x", me.x),
            ("z", me.z),
            ("y", me.y),
            ("yaw", me.yaw),
            ("pitch", me.pitch),
            ("hp", me.hp),
            ("lag", me.lag),
            ("most", self.soldier.max_hp()),
            ("vx", me.vx),
            ("vz", me.vz),
            ("bob", me.bob),
        ] {
            out.number(key, value);
        }
        me.motion.write(1, out);
        run.write_ring(out, me);
        out.close("}");
        write_fall(out, self.fall.as_ref());
        let commander = self.own.as_ref().filter(|_| !away);
        let brought = commander.and_then(|own| own.ordnance_weapon());
        out.text("gun", brought.unwrap_or(self.kit.foundry()).name());
        // A trace only identifies the foundry. Two guns can share it and still have different shot clocks.
        let shot = match commander.filter(|own| own.other.is_some()) {
            Some(own) => own.firearm.shot_age(t),
            None => self.trace.filter(|shot| shot.kind == self.kit.foundry()).map_or(-1., |shot| t - shot.born),
        };
        self.kit.write_issued(out, self.rounds, shot, &self.edge, t);
        out.text("action", self.action.name());
        out.number("act", self.act);
        out.number("aim", self.aim);
        out.flag("sprint", self.sprint);
        out.number("hurt", self.hurt);
        out.text("order", self.order.name());
        if let Some((id, until)) = self.focus.filter(|&(_, until)| until > t) {
            out.whole("focus", id);
            out.number("focusUntil", until);
        }
        if self.errand.is_some() && self.evacuate {
            out.flag("evacuate", true);
        }
        if let super::Order::Hold(position) = self.order {
            out.list("holdAt", &position);
        }
        if let Some(order) = &self.escort {
            order.write(out);
        }
        match self.errand {
            Some(slot) => out.whole("errand", slot),
            None => out.null("errand"),
        }
        if let Some(issue) = self.soldier.issue() {
            out.unseen(|out| issue.write_stock(out));
        }
        out.whole("patches", self.patches);
        out.whole("kills", self.kills);
        out.flag("out", self.out);
        // Keep the actual chair separate from the commander's Company seat. A handoff
        // or Last Stand can put a different soldier in it without changing the hull.
        let aboard = self.own.as_ref().map_or_else(
            || self.seat.map(|seat| (seat.car, seat.chair)),
            |own| own.gunner.map(|gunner| (gunner.car, gunner.chair)),
        );
        if let Some((car, chair)) = aboard {
            out.whole("aboard", car);
            out.text("chair", chair.name());
        }
        // In a Company, how long another commander waits before they may take them over in Last Stand.
        if let Some(held) = held.filter(|&held| held > 0.) {
            out.number("held", held);
        }
        if held.is_none() && self.up() && (away || self.own.is_none()) {
            out.flag("restricted", true);
        }
        match self.trace {
            Some(trace) => trace.write(out),
            None => out.null("trace"),
        }
        match &self.own {
            Some(own) => {
                own.write(out, self.soldier, t);
                out.flag("away", away);
                if away && self.soldier.role.is_some() {
                    out.flag("automated", true);
                }
            }
            // What moves them next tick is part of what the page and a room must agree on.
            None => {
                if let Some(second) = self.soldier.secondary {
                    out.unseen(|out| second.write_issued(out, second.arms().mag, -1., &Default::default(), t));
                }
                self.mind.write(out);
            }
        }
        out.close("}");
    }
}

#[cfg(test)]
#[test]
fn a_drone_stays_with_its_soldier_when_last_stand_changes_who_controls_them() {
    use crate::{Act, Command, Held, Input};
    let mut run = super::tests::two_commanders();
    let idle = Input { held: Held::default(), look: None, acts: vec![] };
    let press = Input { acts: vec![Act::Command(Command::Utility)], ..idle.clone() };
    let together = [Some(&idle), Some(&idle), None, None];
    let away = [Some(&idle), None, None, None];
    run.as_commander(1, |guest| {
        let raw = r#"{"handling":"","habit":"","conditioning":"","skill":"","drills":[],"effects":[],
            "bionics":["left arm"],"utility":"medDrone","utilityTier":1}"#;
        guest.soldier = Soldier::read(&parse(raw).unwrap()).unwrap();
        guest.fill_slot();
    });
    run.tick_company([Some(&idle), Some(&press), None, None]);
    let view = run.state_json();
    assert!(view.contains(r#""patch":null,"device":"medDrone""#));
    for _ in 0..70 {
        run.tick_company(together);
    }
    run.tick_company(away);
    let airborne = run.seen_by(1, |guest| guest.drone.unwrap());
    run.squad.as_mut().unwrap().charges = 0;
    run.player.hp = 0.;
    run.drop_player();
    run.take_over(1);
    assert!(!run.fallen());
    assert_eq!(run.drone, Some(airborne));
    assert!(run.seen_by(1, |guest| guest.fallen() && guest.drone.is_none()));
    run.player.hp = 80.;
    for _ in 0..15 {
        run.tick_company(together);
    }
    assert_eq!(run.player.hp, 83.);
    assert_eq!(run.state_json().matches(r#""drone":{"kind":"medDrone""#).count(), 1);
    run.command(Command::Utility);
    assert!(run.patch.is_none());
}
