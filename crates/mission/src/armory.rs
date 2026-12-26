//! The field loadout from Armory v13 R5. A profile keeps its selected frame and sight. Ammunition and the
//! firing clock belong to the current deployment. Wreck racks issue these same loadouts. Legacy pickups keep
//! their mission tuning until a loadout is explicitly fitted. The Gatling remains a separate orbital weapon.
use crate::json::{Value, Writer};
use crate::parts::Action;
use crate::run::Run;
use crate::tables::{Arms, FACTION_KEYS, Gun};

pub(crate) mod handling;
mod perks;
mod rack;
#[cfg(test)]
mod tests;

/// The ten common variants, in the order of the R5 engine's types array. Reload times are in seconds.
#[derive(Clone, Copy, Debug)]
struct Variant {
    damage: u32,
    rpm: u32,
    range: u32,
    reload: f64,
    mag: u32,
    capacity: u32,
}

const fn frame(damage: u32, rpm: u32, range: u32, reload: f64, mag: u32, capacity: u32) -> Variant {
    Variant { damage, rpm, range, reload, mag, capacity }
}

const VARIANTS: [Variant; 10] = [
    frame(10, 780, 18, 1.50, 36, 600),
    frame(20, 350, 35, 1.52, 24, 300),
    frame(30, 240, 40, 1.80, 24, 200),
    frame(12, 750, 20, 2.40, 48, 500),
    frame(120, 60, 90, 1.50, 4, 50),
    frame(75, 96, 55, 2.00, 10, 80),
    frame(100, 78, 34, 1.50, 5, 60),
    frame(60, 150, 12, 1.80, 8, 100),
    frame(75, 100, 31, 1.80, 6, 80),
    frame(50, 150, 22, 1.50, 9, 120),
];

// Exact shares of each capacity and magazine. A sight or weapon swap never awards a round, nor loses one
// on the way back through a smaller magazine. The two banks include their partial, unusable last round.
pub(crate) const SUPPLY: u32 = 6000;
const MAGAZINE: u32 = 720;

#[derive(Clone, Copy)]
struct Model {
    name: &'static str,
    fire: [&'static str; 2],
    reload: [&'static str; 2],
}

macro_rules! models {
    ($($name:literal),+) => {
        [$(Model {
            name: $name,
            fire: [concat!("fire", $name, "0"), concat!("fire", $name, "1")],
            reload: [concat!("reload", $name, "0"), concat!("reload", $name, "1")],
        }),+]
    };
}

/// Only validated selections can reach a profile. The sight number is local to the family.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Loadout {
    foundry: Gun,
    variant: u32,
    sight: u32,
    /// Only a copy of a crew's own has any.
    perks: perks::Perks,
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
            perks: perks::Perks::default(),
        })
    }

    /// The choice a file keeps, which is of the gun its soldier started with: a new one, with no perk to it.
    pub(crate) fn read(raw: &Value, starter: Option<Gun>) -> Option<Self> {
        let kit = Self::parse(raw).filter(|kit| Some(kit.foundry) == starter)?;
        Some(Self { perks: perks::Perks::default(), ..kit })
    }

    pub(crate) fn parse(raw: &Value) -> Option<Self> {
        let foundry = Gun::starter(raw.get("foundry")?.text()?)?;
        let variant = crate::events::whole(raw.get("variant"), 9)?;
        let sight = crate::events::whole(raw.get("sight"), 3).unwrap_or(0);
        let kit = Self::new(foundry, variant, sight).or_else(|| Self::new(foundry, variant, 0))?;
        Some(Self { perks: perks::Perks::read(raw.get("perks")), ..kit })
    }

    fn model(self) -> Model {
        let row = match self.foundry {
            Gun::Crimson => models!("Claret", "Sanguine", "Rouge", "Insurgent", "Carmine"),
            Gun::Jovian => models!("Horizon", "Firmament", "Oracle", "Warden", "Undertow"),
            Gun::Saturnian => models!("Furrow", "Thresher", "Solstice", "Sickle", "Equinox"),
            Gun::Dorset => models!("Sentry", "Barrage", "Longwatch", "Breacher", "Marshal"),
            Gun::Gatling | Gun::Flamethrower | Gun::Lobber => unreachable!(),
        };
        row[(self.variant / 2) as usize]
    }

    fn stats(self) -> Variant {
        VARIANTS[self.variant as usize]
    }

    pub(crate) const fn foundry(self) -> Gun {
        self.foundry
    }

    /// The metres it is made for, and what one round of it does there, in the armory's points.
    pub(crate) fn reach(self) -> f64 {
        f64::from(self.stats().range)
    }
    pub(crate) fn power(self) -> f64 {
        f64::from(self.stats().damage)
    }

    pub(crate) fn arms(self) -> Arms {
        let stats = self.stats();
        let index = (self.variant % 2) as usize;
        let model = self.model();
        Arms {
            mag: stats.mag,
            interval: 60. / f64::from(stats.rpm) / if self.variant == 1 { 2.25 } else { 1. },
            reload: stats.reload,
            commit: stats.reload,
            fx: model.fire[index],
            reload_fx: model.reload[index],
        }
    }

    pub(crate) fn write(self, out: &mut Writer<'_>) {
        out.text("foundry", self.foundry.name());
        out.whole("variant", self.variant);
        out.whole("sight", self.sight);
    }

    /// The gun in a squadmate's hands, by the names the player's own is written with: `rounds` in it, and the seconds
    /// since its last shot, or less than nothing where there was none.
    pub(crate) fn write_issued(self, out: &mut Writer<'_>, rounds: u32, shot: f64) {
        let arms = self.arms();
        out.open("armory", "{");
        self.write(out);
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
    resonance: u32,
    target: u32,
    until: f64,
    edge: perks::Edge,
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
            resonance: 0,
            target: 0,
            until: 0.,
            edge: perks::Edge::default(),
        }
    }
}

impl Firearm {
    fn total(self, kit: Loadout) -> u32 {
        self.supply / (SUPPLY / kit.stats().capacity)
    }

    fn rounds(self, kit: Loadout) -> u32 {
        let available = self.magazine / (MAGAZINE / kit.stats().mag);
        if kit.foundry == Gun::Crimson { available } else { available.min(self.total(kit)) }
    }

    fn loaded(self, kit: Loadout) -> u32 {
        let full = kit.stats().mag;
        if kit.foundry == Gun::Crimson { full } else { full.min(self.total(kit)) }
    }

    fn pressure(self, kit: Loadout, now: f64) -> f64 {
        self.shot.map_or(1., |at| {
            crate::maths::unit((now - at) / crate::maths::max(0.76, 1.45 * 60. / f64::from(kit.stats().rpm)))
        })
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
        self.firearm = Firearm::default();
        self.load(starter, self.arms(starter).mag);
    }

    /// Whether a delivery would add to the fitted primary's reserve.
    pub(crate) fn short_of_rounds(&self) -> bool {
        self.profile.armory.is_some() && self.firearm.supply < SUPPLY
    }

    /// Adds `share` of `SUPPLY` to the fitted primary's reserve, and says how many rounds it took.
    pub(crate) fn resupply_primary(&mut self, share: u32) -> u32 {
        let Some(kit) = self.profile.armory else { return 0 };
        let before = self.firearm.total(kit);
        // A delivery adds to reserves. It cannot retroactively fill an empty chamber or cool a vent.
        if kit.foundry != Gun::Crimson {
            let loaded = self.firearm.total(kit) * (MAGAZINE / kit.stats().mag);
            self.firearm.magazine = self.firearm.magazine.min(loaded);
        }
        self.firearm.supply = (self.firearm.supply + share).min(SUPPLY);
        self.firearm.total(kit) - before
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
        stock > 0 && self.utility_ready() && FACTION_KEYS.into_iter().any(|gun| self.needs_ammo(gun))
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
                self.firearm.supply = SUPPLY;
                if gun != Gun::Crimson {
                    self.firearm.magazine = MAGAZINE;
                }
                self.load(gun, self.firearm.rounds(kit));
            } else {
                self.load(gun, gun.arms().mag);
            }
        }
        *stock -= 1;
        true
    }

    /// Neither a wall mount nor the paused fitter can cut a burst short or bypass a reload or vent.
    fn hands_free_for_primary(&self) -> bool {
        self.stage.play
            && !self.dead
            && self.player.hp > 0.
            && !self.player.motion.climbing()
            && !self.rescuing()
            && !self.blade.active()
            && !self.live_frag()
            && !self.handling()
            && !matches!(self.action, Action::Reload | Action::Throw | Action::Fill)
            && !self.armory_due()
    }

    /// The menu can refit a recovered primary only while paused.
    pub(crate) fn fit(&mut self, kit: Loadout) {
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
            self.firearm.magazine = rounds.min(prior.arms().mag) * (MAGAZINE / prior.arms().mag);
        }
        if self.profile.armory.is_none_or(|old| !old.same(kit)) {
            // Change of frame ends the hit chain. The last shot still governs pressure,
            // recoil recovery and the next trigger deadline through a round trip.
            self.firearm.fired_current = false;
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
        let stats = kit.stats();
        let arms = kit.arms();
        let state = self.firearm;
        let rounds = state.rounds(kit);
        let crimson = kit.foundry == Gun::Crimson;
        let reserve = state.total(kit) - if crimson { 0 } else { rounds };
        out.open("armory", "{");
        kit.write(out);
        out.text("weapon", kit.model().name);
        for (name, value) in [
            ("mag", arms.mag),
            ("damage", stats.damage),
            ("rpm", stats.rpm),
            ("range", stats.range),
            ("capacity", stats.capacity),
            ("rounds", rounds),
            ("loadedRounds", state.loaded(kit)),
            ("reserve", reserve),
        ] {
            out.whole(name, value);
        }
        out.unseen(|out| {
            out.whole("supplyShare", state.supply);
            out.whole("magazineShare", state.magazine);
        });
        for (name, value) in [("queue", state.queue), ("resonance", state.resonance), ("target", state.target)] {
            out.whole(name, value);
        }
        for (name, value) in [
            ("interval", arms.interval),
            ("reload", arms.reload),
            ("commit", arms.commit),
            ("heat", self.heat(kit)),
            ("pressure", state.pressure(kit, self.t)),
            ("shot", state.shot.filter(|_| state.fired_current).map_or(-1., |at| self.t - at)),
        ] {
            out.number(name, value);
        }
        out.unseen(|out| {
            out.number("next", state.next);
            out.number("nextRound", state.next_round);
        });
        out.number("until", state.until);
        out.unseen(|out| {
            out.number("recoil", state.recoil);
            out.flag("pending", state.pending);
        });
        self.write_edge(kit, out);
        out.close("}");
    }
}
