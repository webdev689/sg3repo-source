//! The step machine: logic.js's `start(stage)`, `enter(next)` and `advance()`, every line of dialogue they speak,
//! and what the shell writes into the run (`mount`, the forms, the title's practice, retry, pause), each where the
//! shell offers it. The crossing resumes the saved file and the finish pauses the run here, as the shell's hooks do.

use crate::events::{Act, Event};
use crate::maths::max;
use crate::parts::{Action, Look, Ordnance, Status};
use crate::profile::{Profile, path_starter, valid_alias};
use crate::run::Run;
use crate::tables::{CHECKPOINTS, FACTION_KEYS, Gun, Kind, LOOK_OPTIONS, Step};
use alloc::borrow::ToOwned;

/// Where a run starts: the title.
pub(crate) const START: Step = Step::Title;
/// Where a death returns the player before the first checkpoint: the search.
pub(crate) const FIRST_RESPAWN: Step = Step::Search;
/// Where a new file is saved: the survey.
pub(crate) const NEW_FILE: Step = Step::Survey;

/// The checkpoint a save names, if it names one.
pub(crate) fn saved_at(name: &str) -> Option<Step> {
    Step::named(name).filter(|step| CHECKPOINTS.contains(step))
}

/// Where a read file resumes: a cleared file in orbit; one saved in orbit, or past the armoury without a weapon, at
/// the history; any other at its checkpoint.
pub(crate) fn resumed(save: Step, cleared: bool, armed: bool) -> Step {
    let unarmed = !armed && save.checkpoint().is_some_and(|index| index > 2);
    if cleared {
        Step::Orbit
    } else if save == Step::Orbit || unarmed {
        Step::History
    } else {
        save
    }
}

/// Whether a file saved at `save` was saved in the field, where its haul holds what it carried.
pub(crate) fn in_field(save: Step) -> bool {
    save.combat() || save == Step::Search
}

impl Run {
    /// The encounter the run is in, which numbers its drops: the checkpoint the save is at.
    pub(crate) fn encounter(&self) -> Option<u32> {
        self.profile.save.checkpoint().and_then(|n| u32::try_from(n).ok())
    }

    /// `mount(file, step)`: a fresh run of `profile` at `step`, as the shell makes one. The settings, the saved file,
    /// the generators and the events not yet drained carry over.
    pub fn mount(&mut self, profile: Profile, step: Step) {
        let mut fresh = Self::new(profile, self.saved.take(), self.options, 0);
        fresh.random = self.random;
        fresh.scatter = self.scatter;
        fresh.events = core::mem::take(&mut self.events);
        *self = fresh;
        if step == Step::Title {
            self.events.push(Event::Clear);
            self.enter(Step::Title);
        } else {
            self.start(step);
        }
    }

    /// `start(stage)`: a checkpoint's room as it is first entered, with the kit it hands back.
    pub fn start(&mut self, stage: Step) {
        let resume = stage.checkpoint();
        self.loot = crate::loot::Field::default();
        self.frag = None;
        self.frags = if self.profile.drill { 2 } else { 0 };
        if stage == Step::Vault {
            self.frags = if self.profile.practice { 2 } else { self.profile.vault_frags.unwrap_or(2) };
        }
        self.routing = None;
        self.yard_route_until = 0.;
        self.damage = crate::destruction::Damage::default();
        self.breach_at = matches!(stage, Step::Survivors | Step::Vault | Step::Exit).then_some(0.0);
        self.turbine_at = self.breach_at.map(|_| self.t - crate::maze::BRIDGE_TIME);
        self.fall_at = None;
        self.used = [None; 11];
        self.chain = 0;
        self.last_kill = -5.0;
        self.repair = -5.0;
        self.marks.clear();
        self.clear_brood();
        self.trace = None;
        self.shock = None;
        self.discharge = None;
        self.alarm = 0.0;
        self.last_tag = 0;
        self.sprint = false;
        self.ammo.clear();
        self.firearm = crate::armory::Firearm::default();
        self.gun = None;
        self.ordnance = Ordnance::Locked;
        self.support = crate::support::Support::default();
        self.thrown = None;
        self.host.clear();
        self.events.push(Event::Clear);
        self.door = 0.0;
        self.note = None;
        self.wave = 0;
        self.fletcher.clear();
        self.n = 0;
        self.kills = 0;
        self.paused = false;
        let z = match stage {
            Step::Breach => 294.0,
            Step::Survivors => 190.0,
            Step::Vault => -49.0,
            Step::Exit => -72.0,
            Step::Pad => -89.0,
            Step::Extract => -98.0,
            Step::Orbit => -6.15,
            _ => 0.0,
        };
        self.furthest_z = z;
        self.scout_at = None;
        self.reset_player(z, 0.0);
        if resume.is_some_and(|index| index >= 4) && stage != Step::Orbit {
            self.gun = self.profile.starter;
            if let Some(starter) = self.profile.starter {
                self.issue_primary(starter);
            }
            if !matches!(stage, Step::Breach | Step::Survivors) {
                self.load(Gun::Gatling, 72);
                self.ordnance = Ordnance::Spent;
                if stage == Step::Vault {
                    self.gun = Some(Gun::Gatling);
                }
            }
            if matches!(stage, Step::Exit | Step::Pad | Step::Extract) {
                self.door = 1.0;
            }
        }
        self.enter(stage);
    }

    /// Whether the line on screen is a tag being read (`r.note?.tag`).
    fn reading_tag(&self) -> bool {
        self.note.as_ref().is_some_and(|note| note.tag.is_some())
    }

    /// The look `awaken` and a returning `boss` turn the player to: the Bulwark's chest.
    fn face_bulwark(&mut self) {
        self.player.yaw = libm::atan2(-self.player.x, self.player.z + 70.0);
        self.player.pitch = libm::atan2(0.5, self.near(0.0, -70.0));
    }

    /// The boss has fallen: its room's door opens.
    pub(crate) fn boss_felled(&mut self) {
        self.enter(Step::Exit);
    }

    /// The heavy weapon's drop is called: it is on its way down.
    pub(crate) fn heavy_called(&mut self) {
        self.enter(Step::Inbound);
    }

    /// The heavy weapon's drop has landed, for the player to take.
    pub(crate) fn heavy_down(&mut self) {
        self.enter(Step::Heavy);
    }

    /// `enter(next)`.
    pub fn enter(&mut self, next: Step) {
        let prev = self.step;
        // The first two scouts carry over from Search into Breach. A Breach
        // checkpoint recreates both in the same first group of four vent runners.
        // A continuous approach already spawned the perimeter during Emerge.
        // A direct Pad resume spawns it here. Both must use the same slots.
        if matches!(next, Step::Survivors | Step::Vault | Step::Emerge) || next == Step::Pad && prev != Step::Emerge {
            self.loot.recount(self.n);
        }
        if matches!(next, Step::Throw | Step::Emerge | Step::Transit | Step::Orbit) {
            self.loot.clear();
        }
        if !next.manual() {
            self.cancel_burst();
            self.blade = crate::blade::Blade::default();
        }
        if !matches!(next, Step::Pad | Step::Siege) {
            self.disarm();
        }
        if next == Step::Transit {
            self.support.supplies = None;
        }
        self.step = next;
        self.stage = next.stage();
        self.rescue = (next == Step::Search && !self.profile.practice && !self.profile.drill)
            .then(|| crate::rescue::Rescue::start(self.profile.rescue_done));
        self.age = 0.0;
        if matches!(next, Step::Create | Step::History | Step::Account | Step::Title) {
            self.note = None;
        }
        if matches!(next, Step::Descent | Step::Wake | Step::Create) {
            self.profile.recruit_kit();
        }
        if next == Step::Wake {
            self.sound("rise");
        }
        if next == Step::Radio {
            self.note = None;
            self.sound("buzz");
            let random = &mut self.random;
            self.profile.starter = path_starter(self.profile.path).or(self.profile.starter).or_else(|| {
                #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss, reason = "a draw under 1, times 4")]
                let index = libm::floor(random.draw() * 4.0) as usize;
                FACTION_KEYS.get(index).copied()
            });
            self.checkpoint(Step::Search);
        }
        if next == Step::Heavy {
            self.ordnance = Ordnance::Spent;
        }
        if matches!(next, Step::Breach | Step::Survivors | Step::Pad) {
            self.route = crate::route::Route::default();
            // During the exit shot the camera already sees the perimeter. Its riflemen
            // keep their identities and their entire warning window on the handoff.
            if next == Step::Breach || (next == Step::Pad && prev != Step::Emerge) {
                self.sentries();
            }
            self.frags = 2;
        }
        if next == Step::Vault {
            self.profile.vault_frags = Some(self.frags);
        }
        if matches!(next, Step::Emerge | Step::Transit | Step::Orbit) {
            self.frag = None;
        }
        if next == Step::Search {
            self.reset_player(430.0, 0.0);
            if self.rescuing() {
                self.player.yaw = 0.19;
                self.player.pitch = -0.32;
            }
            self.furthest_z = 430.;
            self.scout_at = None;
            self.note = None; // The rifle call waits for the intake, well beyond the recovery bay.
        }
        if next == Step::Throw {
            self.ordnance = Ordnance::Locked;
            if !self.profile.drill {
                self.venn("Something big in the vault. Select the Gatling on your wrist, then throw the beacon.", 6.5);
            }
        }
        if next == Step::Breach {
            self.note = None;
        }
        if next == Step::Survivors {
            if !self.reading_tag() {
                self.note = None; // Crossing the lock doesn't identify any of the missing team.
            }
            self.player.hp = max(self.player.hp, 70.0);
        }
        if next == Step::Vault {
            self.load(Gun::Gatling, Gun::Gatling.arms().mag);
            self.player.hp = 100.0;
            self.sound("heal");
            if !self.reading_tag() {
                self.venn("Gatling linked. Move through the pressure ring.", 4.0);
            }
        }
        if next == Step::Awaken {
            // The approach and the reveal are one room: the enemy clock waits until control returns.
            self.clear_brood();
            self.host.clear();
            self.spawn(Kind::Bulwark, 0.0, -70.0, 0.0);
            self.note = None;
            self.trace = None;
            self.shock = None;
            self.sprint = false;
            self.events.push(Event::Clear);
            self.shake = 0.0;
            self.aim = 0.0;
            self.hit = 0.0;
            self.hurt = 0.0;
            self.walk = 0.0;
            self.recoil = 0.0;
            self.entry = Some(Look { yaw: self.player.yaw, pitch: self.player.pitch });
            self.player.y = 1.61;
            self.player.motion = crate::traversal::Motion::IDLE;
            self.player.vx = 0.0;
            self.player.vz = 0.0;
            self.face_bulwark();
            self.sound("awakening");
            self.events
                .push(Event::Announce { text: "The vault seals. A Bulwark stirs beyond the pressure ring.".into() });
        }
        if next == Step::Boss {
            self.clear_brood();
            if prev == Step::Awaken {
                self.profile.seen_vault = true;
                self.entry = None;
                self.save();
                if let Some(bulwark) = self.host.first_mut() {
                    bulwark.status = Status::Idle;
                }
            } else {
                self.host.clear();
                self.spawn(Kind::Bulwark, 0.0, -70.0, 0.0);
                if prev == Step::Vault && self.profile.seen_vault {
                    self.face_bulwark();
                }
                self.sound("roar");
                self.shake = 0.18;
            }
            self.venn("Both shoulders. Hit the amber growths.", 3.12);
        }
        if next == Step::Exit {
            self.player.hp = 100.0;
            self.player.regen = 0.0;
            self.note = None;
            self.alarm = 0.0;
            self.shock = None;
        }
        if next == Step::Emerge {
            self.brood.clear();
            self.reset_player(-89.0, 0.0);
            self.marks.clear();
            self.note = None;
            self.host.clear();
            self.perimeter();
            self.events.push(Event::Clear);
            self.shake = 0.14;
            self.action = Action::Idle;
        }
        if next == Step::Pad {
            self.player.pitch = -0.04;
            self.venn("Dorset rifles at the relays. Get down! Bring up both ground relays.", 6.0);
        }
        if next == Step::Siege {
            // The relay fight and the siege share the same ground and casualties.
            self.sound("lock");
            self.player.hp = 100.0;
            self.load(Gun::Gatling, 72);
            if let Some(starter) = self.profile.starter {
                self.issue_primary(starter);
            }
            if self.action != Action::Throw {
                self.action = Action::Idle;
            }
            self.player.regen = 0.0;
            self.wave = 1;
            self.wave(1);
            self.venn("Transmat charging. Keep moving.", 4.0);
            self.sound("alarm");
        }
        if next == Step::Strafe {
            self.assign_fletcher();
            self.sound("strafe");
            self.venn("Fletcher’s on them. Get back to the ring.", 4.0);
        }
        if next == Step::Extract {
            self.sound("clear");
            self.player.hp = 100.0;
            self.venn("The ring is live. Step inside.", 5.0);
            self.sound("deploy");
        }
        if next == Step::Transit {
            self.sound("transmat");
            self.note = None;
            self.gun = None;
        }
        if next == Step::Meeting {
            self.note = None;
            self.reset_player(-10.2, -3.25);
            self.venn("Easy. Let me get a look at you.", 4.0);
            if prev == Step::Transit {
                self.profile.secure_haul();
            }
            self.profile.cleared = true;
            self.checkpoint(Step::Orbit);
        }
        if next == Step::Orbit {
            self.note = None;
            self.gun = None;
            self.reset_player(-6.15, 0.0);
            self.player.pitch = -0.13;
        }
        let saved_here = next.checkpoint().is_some() && next != Step::Orbit && next != Step::Survey;
        if saved_here && !(prev == Step::Radio && next == Step::Search) {
            self.checkpoint(next);
        }
        self.events.push(Event::Scene { step: next, prev });
    }

    /// `advance()`: a film on to what follows it.
    pub fn advance(&mut self) {
        let next = match self.step {
            Step::Awaken => Step::Boss,
            Step::Survey => Step::Descent,
            Step::Descent => Step::Wake,
            Step::Wake => Step::Create,
            Step::Eyes => Step::History,
            Step::Radio => Step::Search,
            Step::Emerge => Step::Pad,
            _ => return,
        };
        self.enter(next);
    }

    /// `hooks.cross()`, as the shell answers it: the saved file at its checkpoint, or orbit once cleared; without
    /// one, the account form.
    pub(crate) fn cross(&mut self) {
        self.events.push(Event::Cross);
        match self.saved.as_ref().and_then(Profile::normalized) {
            Some(saved) => {
                let step = if saved.cleared { Step::Orbit } else { saved.save };
                self.mount(saved, step);
            }
            None => self.enter(Step::Account),
        }
    }

    /// `hooks.finish()`, as the shell answers it: the run pauses, and the debrief ends the film and its line.
    pub(crate) fn finish(&mut self) {
        self.events.push(Event::Finish);
        self.paused = true;
        if self.step == Step::Meeting {
            self.note = None;
            self.age = max(self.age, 10.0);
        }
    }

    /// Whether the debrief is up: the meeting has finished, which leaves its clock at its reel or past it, as nothing
    /// else does. Its menu offers no pause.
    #[must_use]
    pub fn debriefed(&self) -> bool {
        self.step == Step::Meeting && self.age >= 10.0
    }

    /// The shell's `playable()`: a step the player plays, neither paused nor down.
    #[must_use]
    pub const fn playable(&self) -> bool {
        self.step.manual() && !self.paused && !self.dead
    }

    /// The practice file the title's vault practice and throw drill make.
    fn practice_file(drill: bool, save: Step) -> Profile {
        let mut temp = Profile::new_file();
        "Kestrel".clone_into(&mut temp.alias);
        temp.practice = true;
        temp.drill = drill;
        temp.steel = drill.then_some(false);
        temp.path = 1;
        temp.origin = 4;
        temp.starter = Some(Gun::Crimson);
        temp.save = save;
        temp
    }

    /// The local crew desk can also return a change in orbit, while the player is off the pause menu.
    fn can_dress(&self) -> bool {
        if self.dead || self.profile.practice || self.profile.drill || !valid_alias(&self.profile.alias) {
            return false;
        }
        if self.step == Step::Orbit || self.debriefed() {
            return self.profile.cleared && self.profile.save == Step::Orbit;
        }
        self.paused
            && (self.step.manual() || matches!(self.step, Step::Radio | Step::Awaken | Step::Emerge | Step::Meeting))
    }

    /// Applies one act, where the shell would offer it.
    pub fn act(&mut self, act: &Act) {
        match act {
            Act::Command(command) => self.command(*command),
            Act::Begin if self.step == Step::Title => self.enter(Step::Crossing),
            // Sol Court can only be reached here after the film has finished. Mount the
            // current commander's checkpoint without replaying the title or issuing a save.
            Act::BoardVessel
                if self.debriefed()
                    && self.paused
                    && !self.dead
                    && self.profile.cleared
                    && !self.profile.practice
                    && self.profile.save == Step::Orbit =>
            {
                self.mount(self.profile.clone(), Step::Orbit);
            }
            Act::Account { alias } if self.step == Step::Account && valid_alias(alias) => {
                alias.clone_into(&mut self.profile.alias);
                self.checkpoint(Step::Survey);
                self.enter(Step::Survey);
            }
            Act::Look { look } if self.step == Step::Create => {
                // Only appearance is editable. Ignore equipment keys from old clients too.
                self.profile.look[..5].copy_from_slice(&look[..5]);
                self.checkpoint(Step::History);
                self.enter(Step::Eyes);
            }
            Act::Armory { foundry, variant, sight } => {
                if let Some(kit) = crate::armory::Loadout::new(*foundry, *variant, *sight) {
                    self.fit(kit);
                }
            }
            Act::Wardrobe { outfit, headset }
                if self.can_dress()
                    && *outfit < LOOK_OPTIONS[6].1
                    && *outfit != 3
                    && *headset < LOOK_OPTIONS[5].1
                    && self.profile.look[5..] != [*headset, *outfit] =>
            {
                self.profile.look[5..].copy_from_slice(&[*headset, *outfit]);
                self.save();
            }
            Act::EditLook { origin, path } if self.step == Step::History => {
                (self.profile.origin, self.profile.path) = (*origin, *path);
                self.enter(Step::Create);
            }
            Act::History { origin, path } if self.step == Step::History => {
                (self.profile.origin, self.profile.path) = (*origin, *path);
                self.enter(Step::Radio);
            }
            Act::PracticeVault if self.step == Step::Title => {
                self.mount(Self::practice_file(false, Step::Vault), Step::Vault);
                self.gun = Some(Gun::Gatling);
                self.note = None;
            }
            Act::ThrowDrill if self.step == Step::Title => {
                let temp = Self::practice_file(true, Step::Search);
                self.mount(temp, Step::Throw);
                (self.player.z, self.player.yaw, self.player.pitch) = (-4.6, 0.0, -0.16);
                self.gun = self.profile.starter;
                if let Some(starter) = self.profile.starter {
                    self.issue_primary(starter);
                }
                self.note = None;
            }
            Act::Retry { flip_damage } if self.dead => {
                if *flip_damage {
                    self.options.story = !self.options.story;
                }
                self.mount(self.profile.clone(), self.respawn);
            }
            Act::Options(options) => self.options = *options,
            Act::Steel
                if self.playable()
                    && self.profile.drill
                    && self.step != Step::Inbound
                    && self.action != Action::Frag =>
            {
                self.profile.steel = Some(!self.profile.steel.unwrap_or(false));
            }
            Act::Pause if !self.dead && !self.debriefed() => {
                let refused = [Step::Title, Step::Crossing, Step::Transit, Step::Account, Step::Create, Step::History];
                if !refused.contains(&self.step) {
                    self.paused = !self.paused;
                }
            }
            Act::Title { save } => {
                if *save && !self.profile.alias.is_empty() {
                    self.save();
                }
                if self.step == Step::Awaken {
                    self.sound("awakeCut");
                }
                self.mount(Profile::new_file(), Step::Title);
            }
            _ => {}
        }
    }
}
