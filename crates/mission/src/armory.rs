//! The field loadout from Armory v13 R5. A profile keeps its selected frame and sight. Ammunition and the
//! firing clock belong to the current deployment. Wreck racks issue these same loadouts. Legacy pickups keep
//! their mission tuning until a loadout is explicitly fitted. The Gatling remains a separate orbital weapon.
use crate::json::{Value, Writer};
use crate::parts::Action;
use crate::run::Run;
use crate::tables::{Arms, FACTION_KEYS, Gun};

use frames::{Archetype, Feed, Skin, Tuning, Under, VARIANTS};

mod frames;
pub(crate) mod handling;
mod pattern;
mod perks;
pub(crate) use perks::Edge;
mod pair;
pub(crate) use pair::Other;
mod rack;
#[cfg(test)]
mod tests;

// Exact shares of each capacity and magazine. A sight or weapon swap never awards a round, nor loses one
// on the way back through a smaller magazine. The two banks include their partial, unusable last round.
pub(crate) const SUPPLY: u32 = 6000;
const MAGAZINE: u32 = 720;

#[derive(Clone, Copy)]
struct Model {
    name: &'static str,
    fire: [&'static str; 3],
    reload: [&'static str; 3],
}

/// Each model's sounds: its two art keys', and those of the cadence that shares one of them (`frames::EXTRA`).
macro_rules! models {
    ($($name:literal $third:literal),+) => {
        [$(Model {
            name: $name,
            fire: [concat!("fire", $name, "0"), concat!("fire", $name, "1"), concat!("fire", $name, $third)],
            reload: [concat!("reload", $name, "0"), concat!("reload", $name, "1"), concat!("reload", $name, $third)],
        }),+]
    };
}

/// Only validated selections can reach a profile. The sight number is local to the family.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Loadout {
    foundry: Gun,
    variant: u32,
    sight: u32,
    archetype: Archetype,
    /// Some, even with all bonuses zero, marks an issued modular copy.
    tuning: Option<Tuning>,
    skin: Option<Skin>,
    // Preserve the visible parts separately from the additive stat bonuses.
    under: Option<Under>,
    feed: Option<Feed>,
    /// Only a copy of a crew's own has any.
    perks: perks::Perks,
    /// Set only for a deployed pair. Neither a field pickup nor a saved frame can grant it.
    paired: bool,
}

impl Loadout {
    fn sight_count(foundry: Gun, variant: u32) -> u32 {
        match variant {
            0..=3 | 6..=7 => 3,
            // Rouge has the long optic in its third slot. Longwatch carries its scope where others have irons.
            4..=5 if matches!(foundry, Gun::Crimson | Gun::Dorset) => 3,
            4..=5 => 4,
            8..=9 => 1,
            _ => 0,
        }
    }

    pub fn new(foundry: Gun, variant: u32, sight: u32) -> Option<Self> {
        (!foundry.ordnance() && sight < Self::sight_count(foundry, variant)).then_some(Self {
            foundry,
            variant,
            sight,
            archetype: VARIANTS.get(variant as usize)?.0,
            tuning: None,
            skin: None,
            under: None,
            feed: None,
            perks: perks::Perks::default(),
            paired: false,
        })
    }

    /// The choice a file keeps, which is of the gun its soldier started with: a new one, with no perk to it.
    pub(crate) fn read(raw: &Value, starter: Option<Gun>) -> Option<Self> {
        Self::plain(raw).filter(|kit| Some(kit.foundry) == starter)
    }

    fn plain(raw: &Value) -> Option<Self> {
        let foundry = Gun::starter(raw.get("foundry")?.text()?)?;
        let variant = crate::events::whole(raw.get("variant"), 9)?;
        let sight = crate::events::whole(raw.get("sight"), 3).unwrap_or(0);
        Self::new(foundry, variant, sight).or_else(|| Self::new(foundry, variant, 0))
    }

    /// Only the crew manifest may issue these bonuses. Old manifests still use R5 sight indices.
    pub(crate) fn parse(raw: &Value) -> Option<Self> {
        let mut kit = Self::plain(raw)?;
        kit.perks = perks::Perks::read(raw.get("perks"), kit.foundry);
        if ["archetype", "tuning", "skin"].iter().any(|name| raw.get(name).is_some()) {
            if let Some(cadence) = raw.get("archetype") {
                kit.choose_cadence(cadence)?;
            }
            kit.tuning = Some(Tuning::read(raw.get("tuning"))?);
            if let Some(skin) = raw.get("skin") {
                kit.skin = Some(Skin::read(skin)?);
            }
            if let Some(part) = raw.get("under") {
                kit.under = Some(match part.text()? {
                    "grip" => Under::Grip,
                    "laser" => Under::Laser,
                    _ => return None,
                });
            }
            if let Some(part) = raw.get("feed") {
                kit.feed = Some(match part.text()? {
                    "extended" => Feed::Extended,
                    "light" => Feed::Light,
                    _ => return None,
                });
            }
            if let Some(sight) = raw.get("sight") {
                let max = if matches!(kit.variant, 4 | 5) { 3 } else { 2 };
                kit.sight = crate::events::whole(Some(sight), max)?;
            }
        }
        Some(kit)
    }

    fn model(self) -> Model {
        let row = match self.foundry {
            Gun::Crimson => {
                models!("Claret" "High", "Sanguine" "Burst", "Rouge" "Burst", "Insurgent" "High", "Carmine" "Burst")
            }
            Gun::Jovian => {
                models!("Horizon" "High", "Firmament" "Burst", "Oracle" "Burst", "Warden" "High", "Undertow" "Burst")
            }
            Gun::Saturnian => {
                models!("Furrow" "High", "Thresher" "Burst", "Solstice" "Burst", "Sickle" "High", "Equinox" "Burst")
            }
            Gun::Dorset => {
                models!("Sentry" "High", "Barrage" "Burst", "Longwatch" "Burst", "Breacher" "High", "Marshal" "Burst")
            }
            Gun::Gatling | Gun::Flamethrower | Gun::Lobber => unreachable!(),
        };
        row[(self.variant / 2) as usize]
    }

    pub(crate) const fn foundry(self) -> Gun {
        self.foundry
    }

    /// Both cadence variants use the same model on the field.
    pub(crate) const fn frame_id(self) -> u32 {
        self.variant / 2 + 1
    }

    /// The metres it is made for, and what one round of it does there, in the armory's points.
    pub(crate) fn reach(self) -> f64 {
        self.stats().range
    }
    pub(crate) fn power(self) -> f64 {
        self.stats().damage
    }

    pub(crate) fn arms(self) -> Arms {
        let stats = self.stats();
        let model = self.model();
        let [fire, reload] = self.sounds();
        Arms {
            mag: stats.mag,
            interval: 60. / stats.rpm / if self.is_burst() { 2.25 } else { 1. },
            reload: stats.reload,
            commit: stats.reload,
            fx: model.fire[fire],
            reload_fx: model.reload[reload],
        }
    }

    /// Which of its model's shots and reloads it sounds with: its art key's, but where a cadence has its own
    /// (`gunSounds` in `shared/armory.ts` says the same).
    fn sounds(self) -> [usize; 2] {
        let key = (self.variant % 2) as usize;
        let shared = matches!((self.variant, self.archetype), (0 | 7, Archetype::High) | (2 | 5 | 9, Archetype::Burst));
        let fires = match self.foundry {
            Gun::Dorset => false,
            Gun::Crimson => self.variant >= 7,
            _ => true,
        };
        let reloads = matches!(self.variant, 2 | 7);
        [fires, reloads].map(|own| if shared && own { 2 } else { key })
    }

    pub(crate) fn write(self, out: &mut Writer<'_>) {
        out.text("foundry", self.foundry.name());
        out.whole("variant", self.variant);
        out.whole("sight", self.sight);
    }

    /// The gun in a squadmate's hands, by the names the player's own is written with: `rounds` in it, and the seconds
    /// since its last shot, or less than nothing where there was none.
    pub(crate) fn write_issued(self, out: &mut Writer<'_>, rounds: u32, shot: f64, edge: &Edge, now: f64) {
        let arms = self.arms();
        out.open("armory", "{");
        self.write(out);
        self.write_gear(out);
        edge.write(self, now, self.rate(self.heat(rounds)), out);
        out.text("weapon", self.model().name);
        out.whole("mag", arms.mag);
        out.whole("rounds", rounds);
        for (name, value) in [("interval", arms.interval), ("reload", arms.reload), ("shot", shot)] {
            out.number(name, value);
        }
        out.close("}");
    }

    /// The same gun, whatever is on it.
    fn same(self, other: Self) -> bool {
        (self.foundry, self.variant) == (other.foundry, other.variant)
    }
}

/// The exact ammunition shares and shot deadlines are part of the room fingerprint.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Firearm {
    supply: u32,
    magazine: u32,
    shot: Option<f64>,
    /// The animation belongs to the weapon that fired. Recovery clocks survive a swap.
    fired_current: bool,
    next: f64,
    queue: u32,
    next_round: f64,
    pending: bool,
    recoil: f64,
    pub(crate) kick: Option<pattern::Kick>,
    resonance: u32,
    target: u32,
    until: f64,
    pub(crate) edge: perks::Edge,
}

impl Default for Firearm {
    fn default() -> Self {
        Self {
            supply: SUPPLY,
            magazine: MAGAZINE,
            shot: None,
            fired_current: false,
            next: 0.,
            queue: 0,
            next_round: 0.,
            pending: false,
            recoil: 0.,
            kick: None,
            resonance: 0,
            target: 0,
            until: 0.,
            edge: perks::Edge::default(),
        }
    }
}

// A tuned capacity need not divide its bank. Store the first share that represents n whole
// rounds. Spending one crosses exactly one boundary and keeps any partial pickup or swap.
fn share_for(rounds: u32, bank: u32, size: u32) -> u32 {
    (rounds * bank).div_ceil(size)
}

fn spend(share: &mut u32, bank: u32, size: u32) {
    let rounds = *share * size / bank;
    let current = share_for(rounds, bank, size);
    let previous = share_for(rounds - 1, bank, size);
    *share = (*share - current + previous).min(current - 1);
}

impl Firearm {
    fn total(self, kit: Loadout) -> u32 {
        self.supply * kit.stats().capacity / SUPPLY
    }

    fn rounds(self, kit: Loadout) -> u32 {
        let available = self.magazine * kit.stats().mag / MAGAZINE;
        if kit.foundry == Gun::Crimson { available } else { available.min(self.total(kit)) }
    }

    fn loaded(self, kit: Loadout) -> u32 {
        let full = kit.stats().mag;
        if kit.foundry == Gun::Crimson { full } else { full.min(self.total(kit)) }
    }

    fn replenish(&mut self, kit: Loadout, share: u32) -> u32 {
        let before = self.total(kit);
        // A delivery adds to reserves. It cannot retroactively fill an empty chamber or cool a vent.
        if kit.foundry != Gun::Crimson {
            let loaded = share_for(self.loaded(kit), MAGAZINE, kit.stats().mag);
            self.magazine = self.magazine.min(loaded);
        }
        self.supply = (self.supply + share).min(SUPPLY);
        self.total(kit) - before
    }

    fn fill(&mut self, kit: Loadout) {
        self.supply = SUPPLY;
        if kit.foundry != Gun::Crimson {
            self.magazine = MAGAZINE;
        }
    }

    fn pressure(self, kit: Loadout, now: f64) -> f64 {
        self.shot
            .map_or(1., |at| crate::maths::unit((now - at) / crate::maths::max(0.76, 1.45 * 60. / kit.stats().rpm)))
    }
}

impl Run {
    pub(crate) fn equipped(&self, gun: Gun) -> Option<Loadout> {
        self.profile.armory.filter(|kit| kit.foundry == gun)
    }

    pub(crate) fn arms(&self, gun: Gun) -> Arms {
        self.equipped(gun).map_or_else(|| gun.arms(), Loadout::arms)
    }

    pub(crate) fn issue_primary(&mut self, starter: Gun) {
        // A deployed kit or a Last Stand handover replaces the previous primary. Its
        // rounds must no longer count toward what a carried ammo crate can refill.
        self.ammo.retain(|(gun, _)| *gun == starter || gun.ordnance());
        self.other = None;
        self.firearm = Firearm::default();
        self.load(starter, self.arms(starter).mag);
    }

    /// A delivery can help even if only the holstered gun has fired.
    pub(crate) fn short_of_rounds(&self) -> bool {
        self.profile.armory.is_some() && self.firearm.supply < SUPPLY
            || self.other.is_some_and(|other| other.firearm.supply < SUPPLY)
    }

    /// Field drops supply the selected gun first. A full supply station services both.
    pub(crate) fn resupply_primary(&mut self, share: u32) -> u32 {
        let Some(kit) = self.profile.armory else { return 0 };
        let mut taken = self.firearm.replenish(kit, share);
        if (share >= SUPPLY || taken == 0)
            && let Some(other) = &mut self.other
        {
            taken += other.firearm.replenish(other.kit, share);
        }
        taken
    }

    #[cfg(test)]
    pub(crate) const fn spend_reserve(&mut self) {
        (self.firearm.supply, self.firearm.magazine) = (0, 0);
    }

    /// The rounds left for `gun`, and all it can have: the fitted primary's reserve with them, any other's magazine.
    pub(crate) fn supply_left(&self, gun: Gun) -> Option<(u32, u32)> {
        let rounds = self.rounds(gun)?;
        let fitted = self.equipped(gun).map(|kit| (self.firearm.total(kit), kit.stats().capacity));
        Some(fitted.unwrap_or((rounds, gun.arms().mag)))
    }

    fn needs_ammo(&self, gun: Gun) -> bool {
        let Some(rounds) = self.rounds(gun) else { return false };
        if let Some(kit) = self.equipped(gun) {
            return self.firearm.total(kit) < kit.stats().capacity;
        }
        // An unfitted gun has only a magazine. The starter Crimson's vent is not a charge reserve.
        gun != Gun::Crimson && rounds < gun.arms().mag
    }

    /// Only carried firearms qualify, including a primary stowed while an orbital weapon is out.
    #[must_use]
    pub fn can_use_ammo_crate(&self, stock: u32) -> bool {
        stock > 0
            && self.utility_ready()
            && (self.other.is_some_and(|other| other.firearm.supply < SUPPLY)
                || FACTION_KEYS.into_iter().any(|gun| self.needs_ammo(gun)))
    }

    /// The room lends the selected stack at commit. A competing delivery can make the crate unnecessary.
    #[must_use]
    pub fn use_ammo_crate(&mut self, stock: &mut u32) -> bool {
        if !self.can_use_ammo_crate(*stock) {
            return false;
        }
        for gun in FACTION_KEYS {
            if !self.needs_ammo(gun) {
                continue;
            }
            if let Some(kit) = self.equipped(gun) {
                self.firearm.fill(kit);
                self.load(gun, self.firearm.rounds(kit));
            } else {
                self.load(gun, gun.arms().mag);
            }
        }
        if let Some(other) = &mut self.other
            && other.firearm.supply < SUPPLY
        {
            other.firearm.fill(other.kit);
        }
        *stock -= 1;
        true
    }

    /// Neither a wall mount nor the paused fitter can cut a burst short or bypass a reload or vent.
    fn hands_free_for_primary(&self) -> bool {
        !self.live_frag() && self.hands_free_to_switch()
    }

    /// A thrown grenade keeps its own fuse. Once the hand recovers it can draw another gun.
    fn hands_free_to_switch(&self) -> bool {
        self.stage.play
            && !self.dead
            && self.player.hp > 0.
            && !self.player.motion.climbing()
            && !self.rescuing()
            && !self.blade.active()
            && !self.handling()
            && !matches!(self.action, Action::Frag | Action::Reload | Action::Throw | Action::Fill | Action::Orbitals)
            && !self.armory_due()
    }

    /// The menu can refit a recovered primary only while paused.
    pub(crate) fn fit(&mut self, kit: Loadout) {
        // This command selects legacy training kits only. Issued copies change at the gear desk.
        if self.other.is_some() || self.profile.armory.is_some_and(|held| held.tuning.is_some()) {
            return;
        }
        if self.paused && self.gun.is_some() && self.hands_free_for_primary() {
            // The fitter only knows the frame. A sight changed on the gun in hand leaves it the gun it was.
            let held = self.profile.armory.filter(|held| held.same(kit));
            self.change_primary(held.map_or(kit, |held| Loadout { sight: kit.sight, ..held }));
        }
    }

    /// A swap transfers the exact magazine and reserve shares. Only initial issue fills them.
    fn change_primary(&mut self, kit: Loadout) {
        let Some(prior) = self.profile.starter else { return };
        let Some(rounds) = self.rounds(prior) else { return };
        if self.profile.armory == Some(kit) {
            return;
        }
        if let (Some(intro), Some(held)) = (&mut self.profile.intro, self.profile.armory) {
            intro.exchange(held, kit);
        }
        if self.profile.armory.is_none() {
            self.firearm.magazine = share_for(rounds.min(prior.arms().mag), MAGAZINE, prior.arms().mag);
        }
        if self.profile.armory.is_none_or(|old| !old.same(kit)) {
            // Change of frame ends the hit chain. The last shot still governs pressure,
            // recoil recovery and the next trigger deadline through a round trip.
            self.firearm.fired_current = false;
            self.firearm.kick = None;
            self.firearm.resonance = 0;
            self.firearm.edge = perks::Edge::default();
        }
        self.cancel_burst();
        self.ammo.retain(|(gun, _)| *gun != prior);
        self.profile.starter = Some(kit.foundry);
        self.profile.armory = Some(kit);
        self.gun = Some(kit.foundry);
        self.load(kit.foundry, self.firearm.rounds(kit));
        self.pose(Action::Equip);
        if !self.paused {
            self.sound("equip");
        }
        self.save();
    }

    pub(crate) fn write_armory(&self, out: &mut Writer<'_>) {
        let Some(kit) = self.profile.armory else { return };
        self.firearm.write(out, "armory", kit, self.t, self.other.is_some_and(|other| other.secondary_active));
        if let Some(other) = self.other {
            other.write(out, self.t);
        }
    }
}

impl Other {
    pub(crate) fn write(self, out: &mut Writer<'_>, now: f64) {
        self.firearm.write(out, "otherArmory", self.kit, now, false);
        out.unseen(|out| self.firearm.write_recovery(out, now, "stowedKick"));
    }
}

impl Firearm {
    pub(crate) fn shot_age(&self, now: f64) -> f64 {
        self.shot.filter(|_| self.fired_current).map_or(-1., |at| now - at)
    }

    pub(crate) fn write(self, out: &mut Writer<'_>, name: &str, kit: Loadout, now: f64, secondary: bool) {
        let stats = kit.stats();
        let arms = kit.arms();
        let rounds = self.rounds(kit);
        let heat = kit.heat(rounds);
        let crimson = kit.foundry == Gun::Crimson;
        let reserve = self.total(kit) - if crimson { 0 } else { rounds };
        out.open(name, "{");
        if secondary {
            out.flag("secondaryActive", true);
        }
        kit.write(out);
        kit.write_gear(out);
        out.text("weapon", kit.model().name);
        for (name, value) in
            [("mag", f64::from(arms.mag)), ("damage", stats.damage), ("rpm", stats.rpm), ("range", stats.range)]
        {
            out.number(name, value);
        }
        for (name, value) in
            [("capacity", stats.capacity), ("rounds", rounds), ("loadedRounds", self.loaded(kit)), ("reserve", reserve)]
        {
            out.whole(name, value);
        }
        out.unseen(|out| {
            out.whole("supplyShare", self.supply);
            out.whole("magazineShare", self.magazine);
        });
        for (name, value) in [("queue", self.queue), ("resonance", self.resonance), ("target", self.target)] {
            out.whole(name, value);
        }
        for (name, value) in [
            ("interval", arms.interval),
            ("reload", arms.reload),
            ("commit", arms.commit),
            ("heat", heat),
            ("pressure", self.pressure(kit, now)),
            ("shot", self.shot_age(now)),
        ] {
            out.number(name, value);
        }
        out.unseen(|out| {
            out.number("next", self.next);
            out.number("nextRound", self.next_round);
        });
        out.number("until", self.until);
        out.unseen(|out| {
            out.number("recoil", self.recoil);
            out.flag("pending", self.pending);
        });
        self.edge.write(kit, now, kit.rate(heat), out);
        out.close("}");
    }
}
