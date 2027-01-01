//! On a mission's own ground: recover a crew roll (`expedition.rs`), hold a place (`hold.rs`), sweep open country
//! (`sortie.rs`) or take posts from another faction's army (`conquest.rs`). A run carries one at most and each keeps
//! its script to itself. What they share is here: landing the player, E held on what it does where they stand, how it
//! ends and what the page is told.
//! What a soldier alone may do is the design's: the first time they go down, the mission is over.

use crate::conquest::Conquest;
use crate::events::Held;
use crate::expedition::Expedition;
use crate::extraction::Transmitter;
use crate::hold::Hold;
use crate::json::Writer;
use crate::land::Land;
use crate::parts::Enemy;
use crate::run::Run;
use crate::sortie::Sortie;
use alloc::boxed::Box;
use alloc::vec::Vec;

/// The most Medpatches of a grade in a stack.
pub(crate) const STACK: u32 = 3;
/// Seconds a body lies before it is gone, the last of them sinking into the ground, and how many lie at once.
const LIES: f64 = 45.;
const SINKS: f64 = 2.;
const BODIES: usize = 40;
/// How long what is left of one burnt black or torn apart lies.
const ASH: f64 = 7.;

#[derive(Clone, Debug, PartialEq)]
pub enum Operation {
    Hold(Hold),
    Sortie(Sortie),
    Conquest(Conquest),
    // Several times as big as the others, whose runs are copied as often.
    Expedition(Box<Expedition>),
}

/// How it ended: out with the work done, done but left behind, or what the squad held lost.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Outcome {
    Out,
    Left,
    Lost,
}

/// E held on what it does where the player stands. It must be let go before it does anything more.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Hands<Use> {
    using: Option<(Use, f64)>,
    spent: bool,
}

impl<Use: Copy + PartialEq> Hands<Use> {
    pub(crate) const fn empty() -> Self {
        Self { using: None, spent: false }
    }

    /// A tick of holding E, or not, on what is `offered` and the seconds that takes: what is done by now, if it is.
    pub(crate) fn work(&mut self, held: bool, offered: impl FnOnce() -> Option<(Use, f64)>, dt: f64) -> Option<Use> {
        self.spent &= held;
        let Some((what, seconds)) = (held && !self.spent).then(offered).flatten() else {
            self.using = None;
            return None;
        };
        let held = self.held(what) + dt;
        self.using = (held < seconds).then_some((what, held));
        self.spent = held >= seconds;
        self.spent.then_some(what)
    }

    /// The press now held has done something else already.
    pub(crate) fn spend(&mut self) {
        (self.using, self.spent) = (None, true);
    }

    /// Seconds it has been held on this.
    pub(crate) fn held(&self, what: Use) -> f64 {
        self.using.filter(|(before, _)| *before == what).map_or(0., |(_, held)| held)
    }

    /// What E does here, as the page reads it.
    pub(crate) fn write(&self, out: &mut Writer<'_>, offered: Option<(Use, f64)>, name: impl Fn(Use) -> &'static str) {
        let Some((what, seconds)) = offered else { return out.null("use") };
        out.open("use", "{");
        out.text("does", name(what));
        out.number("held", self.held(what));
        out.number("seconds", seconds);
        out.close("}");
    }
}

impl Operation {
    /// The mission `bytes` describe on this ground, with what it stands there, or nothing where they do not fit it.
    /// Their first number says which kind it is.
    #[must_use]
    pub fn read(bytes: &[u8], land: &mut Land) -> Option<Self> {
        let sortie = |land: &mut Land| Sortie::read(bytes, land).map(Self::Sortie);
        Hold::read(bytes, land)
            .map(Self::Hold)
            .or_else(|| sortie(land))
            .or_else(|| Conquest::read(bytes, land).map(Self::Conquest))
            .or_else(|| Expedition::read(bytes, land).map(|work| Self::Expedition(Box::new(work))))
    }

    /// Where the squad lands, and the way they face.
    const fn landing(&self) -> [f64; 3] {
        match self {
            Self::Hold(hold) => hold.landing,
            Self::Sortie(sortie) => sortie.landing,
            Self::Conquest(conquest) => conquest.landing,
            Self::Expedition(expedition) => expedition.landing,
        }
    }

    /// The way out.
    pub(crate) const fn exit(&self) -> &Transmitter {
        match self {
            Self::Hold(hold) => &hold.exit,
            Self::Sortie(sortie) => &sortie.exit,
            Self::Conquest(conquest) => &conquest.exit,
            Self::Expedition(expedition) => &expedition.exit,
        }
    }

    pub(crate) const fn exit_mut(&mut self) -> &mut Transmitter {
        match self {
            Self::Hold(hold) => &mut hold.exit,
            Self::Sortie(sortie) => &mut sortie.exit,
            Self::Conquest(conquest) => &mut conquest.exit,
            Self::Expedition(expedition) => &mut expedition.exit,
        }
    }

    /// The revives the whole squad shares, by the mission's difficulty.
    pub(crate) const fn revives(&self) -> u32 {
        match self {
            Self::Hold(hold) => crate::hold::REVIVES[hold.level],
            Self::Sortie(sortie) => crate::sortie::REVIVES[sortie.level],
            Self::Conquest(conquest) => crate::conquest::REVIVES[conquest.level],
            Self::Expedition(expedition) => crate::sortie::REVIVES[expedition.level],
        }
    }

    /// Whether E has something of the mission's to do where the player stands.
    pub(crate) fn busy(&self, run: &Run) -> bool {
        match self {
            Self::Hold(hold) => hold.offers(run).is_some(),
            Self::Sortie(sortie) => sortie.offers(run).is_some(),
            Self::Conquest(conquest) => conquest.offers(run).is_some(),
            Self::Expedition(expedition) => expedition.offers(run).is_some(),
        }
    }

    /// Whoever of a mission's own is on foot under a called vehicle's hull goes to the side of it.
    pub(crate) fn gives_way(&mut self, run: &Run, car: &crate::vehicle::Vehicle) {
        if let Self::Conquest(conquest) = self {
            conquest.gives_way(run, car);
        }
    }

    const fn outcome(&self) -> Option<Outcome> {
        match self {
            Self::Hold(hold) => hold.outcome,
            Self::Sortie(sortie) => sortie.outcome,
            Self::Conquest(conquest) => conquest.outcome,
            Self::Expedition(expedition) => expedition.outcome,
        }
    }
}

/// How it ended, which a soldier alone who goes down decides before anything else does: nobody can bring them back.
pub(crate) fn write_outcome(out: &mut Writer<'_>, dead: bool, outcome: Option<Outcome>) {
    match (dead, outcome) {
        (true, _) => out.text("outcome", "down"),
        (_, Some(Outcome::Out)) => out.text("outcome", "out"),
        (_, Some(Outcome::Left)) => out.text("outcome", "left"),
        (_, Some(Outcome::Lost)) => out.text("outcome", "lost"),
        _ => out.null("outcome"),
    }
}

/// A moment by the mission's clock, or null.
pub(crate) fn write_moment(out: &mut Writer<'_>, key: &str, at: Option<f64>) {
    match at {
        Some(at) => out.number(key, at),
        None => out.null(key),
    }
}

/// The dead of a side: the longest there sink as soon as more than so many lie.
pub(crate) fn bury(side: &mut Vec<Enemy>) {
    let burnt = |foe: &Enemy| foe.ordeal.char > 0.5 || foe.ordeal.gone.is_some();
    side.retain(|foe| foe.hp > 0. || foe.age < if burnt(foe) { ASH } else { LIES });
    let lies = |foe: &&mut Enemy| foe.hp <= 0. && foe.age < LIES - SINKS && !burnt(foe);
    let mut lying: Vec<_> = side.iter_mut().filter(lies).collect();
    let over = lying.len().saturating_sub(BODIES);
    lying.sort_unstable_by(|one, other| other.age.total_cmp(&one.age));
    for foe in lying.into_iter().take(over) {
        let sooner = LIES - SINKS - foe.age;
        foe.age += sooner;
        // Whose age is counted from then would be back where it was on the next tick.
        foe.down_at = foe.down_at.map(|at| at - sooner);
    }
}

impl Run {
    /// Puts the player down on a mission, with the kit their file gives them.
    pub fn deploy(&mut self, land: Land, mut operation: Operation) {
        self.start_operation();
        if matches!(operation, Operation::Expedition(_)) {
            self.stage.field_support = false;
            self.stage.brisk = false;
        }
        self.support.calls.attach(&operation);
        self.stand_on(land);
        let [x, z, yaw] = operation.landing();
        self.reset_player(z, x);
        self.player.yaw = yaw;
        self.player.motion.height = self.floor(x, z);
        self.player.y += self.player.motion.height;
        self.furthest_z = z;
        self.equip();
        operation.exit_mut().hasten(self.worlds.arrival());
        let level = match &operation {
            Operation::Hold(field) => field.level,
            Operation::Sortie(field) => field.level,
            Operation::Conquest(field) => field.level,
            Operation::Expedition(field) => field.level,
        };
        operation.finds_mut().hide(self.scatter.state, level);
        self.front = self.land.as_ref().and_then(|land| crate::front::Front::deploy(&operation, land)).map(Box::new);
        self.place_straggler(&operation);
        self.operation = Some(Box::new(operation));
    }

    /// The kit a soldier goes down with: the gun in the player's file, their frags and what their utility slot holds.
    pub(crate) fn equip(&mut self) {
        self.frags = self.issued_frags();
        self.support.strikes += self.worlds.strikes();
        self.support.calls.worlds = self.worlds;
        self.fill_slot();
        self.issue_patches();
        self.gun = self.profile.starter;
        if let Some(starter) = self.profile.starter {
            self.issue_primary(starter);
        }
    }

    /// Whether the squad came out with its work done, once the mission has ended.
    #[must_use]
    pub fn ended(&self) -> Option<bool> {
        let outcome = self.operation.as_ref()?.outcome();
        if self.dead { Some(false) } else { outcome.map(|outcome| outcome == Outcome::Out) }
    }

    /// The frags each soldier is handed, and the Medpatches: what their commander bought, and what planets send.
    pub(crate) const fn issued_frags(&self) -> u32 {
        self.profile.supplies.frags() + self.worlds.frags()
    }

    pub(crate) const fn issued_patches(&self) -> u32 {
        self.patches_with(self.profile.supplies.case)
    }

    pub(crate) const fn patches_with(&self, case: bool) -> u32 {
        STACK + case as u32 + self.worlds.patches()
    }

    /// Discard any issue belonging to the previous slot on deployment and handover.
    pub(crate) fn fill_slot(&mut self) {
        self.tool = self.soldier.mends().then(|| crate::repairs::Carried::new(0));
        if !self.soldier.medkit() {
            self.patch = None;
            self.profile.haul.field.medkit.fill(0);
        }
    }

    /// A Medpatch slot receives the best grade the commander bought on deployment and resupply.
    pub(crate) fn issue_patches(&mut self) {
        if !self.soldier.medkit() {
            return;
        }
        let most = self.issued_patches();
        let held = self.profile.patches();
        *held = (*held).max(most);
    }

    /// Lends the mission the run it is on.
    pub(crate) fn with_operation(&mut self, act: impl FnOnce(&mut Operation, &mut Self)) {
        if let Some(mut operation) = self.operation.take() {
            act(&mut operation, self);
            self.operation = Some(operation);
        }
    }

    /// Whether the player can work nothing where they are: on the ground, up a wall, or with supplies at their feet.
    pub(crate) fn occupied(&self) -> bool {
        self.fallen() || self.riding() || self.player.motion.climbing() || self.at_supplies()
    }

    /// Whether the player has a cell in their hands.
    pub(crate) fn laden(&self) -> bool {
        matches!(self.operation.as_deref(), Some(Operation::Sortie(sortie)) if sortie.laden(self.seat))
    }

    /// Puts down the cell in the player's hands, if there is one.
    pub(crate) fn lay_down(&mut self) {
        self.with_operation(|operation, run| {
            if let Operation::Sortie(sortie) = operation {
                sortie.put_down(run);
            }
        });
    }

    /// The controls as a soldier has them with their hands full, on one knee over another, or on the ground.
    pub(crate) fn burdened(&self, held: &Held) -> Held {
        if self.fallen() || self.kneels() {
            return Held { turn: held.turn, tilt: held.tilt, interact: held.interact, ..Held::default() };
        }
        Held { sprint: held.sprint && !self.laden() && !self.hauls(), ..*held }
    }

    pub(crate) fn work_operation(&mut self, held: bool, dt: f64) {
        // A vehicle's door is E's wherever the mission has nothing for it.
        let held = !self.work_door(held, dt) && held;
        let held = !self.work_front(held, dt) && held;
        self.with_operation(|operation, run| {
            operation.finds_mut().check_contact(run);
            match operation {
                Operation::Hold(hold) => hold.work(run, held, dt),
                Operation::Sortie(sortie) => sortie.work(run, held, dt),
                Operation::Conquest(conquest) => conquest.work(run, held, dt),
                Operation::Expedition(expedition) => expedition.work(run, held, dt),
            }
        });
    }

    pub(crate) fn tick_operation(&mut self, dt: f64) {
        self.with_operation(|operation, run| {
            match operation {
                Operation::Hold(hold) => hold.tick(run, dt),
                Operation::Sortie(sortie) => sortie.tick(run, dt),
                Operation::Conquest(conquest) => conquest.tick(run, dt),
                Operation::Expedition(expedition) => expedition.tick(run, dt),
            }
            if operation.outcome().is_none() {
                run.front_tick(operation, dt);
            }
            if operation.outcome().is_some() && !run.stage.stand_down {
                run.stage.play = false;
                run.stage.stand_down = true;
                run.finish();
            }
            bury(&mut run.host);
        });
        // Conquest drives its crewed vehicles during the operation. Count time once all hulls and
        // soldiers have moved and the mission is back in place for any drops on a casualty.
        if self.operation.is_some() && !self.dead && !self.stage.stand_down {
            self.check_perimeter();
            self.others_too(Self::check_perimeter);
        }
    }

    /// How far a mission's ground has taken a body, 0 to 1.
    pub(crate) fn sunk(&self, foe: &Enemy) -> f64 {
        let sinks = self.operation.is_some() && foe.hp <= 0.;
        if sinks { crate::maths::unit((foe.age - LIES + SINKS) / SINKS) } else { 0. }
    }

    pub(crate) fn write_operation(&self, out: &mut Writer<'_>) {
        self.write_perimeter(out);
        if let Some(front) = &self.front {
            front.write(out, self);
        }
        match self.operation.as_deref() {
            Some(Operation::Hold(hold)) => hold.write(out, self),
            Some(Operation::Sortie(sortie)) => sortie.write(out, self),
            Some(Operation::Conquest(conquest)) => conquest.write(out, self),
            Some(Operation::Expedition(expedition)) => expedition.write(out, self),
            None => {}
        }
    }
}
