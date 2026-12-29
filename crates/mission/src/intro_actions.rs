//! Commands and menu confirmations are accepted only from the scene that owns them.
use crate::parts::Action;
use crate::profile::{MAX_INTERIOR, MAX_LIVERY, MAX_ORIGIN, MAX_PATH, Profile, valid_alias};
use crate::tables::{Gun, LOOK_OPTIONS, Step};
use crate::{Act, Run};
use alloc::borrow::ToOwned;

impl Run {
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
        if self.profile.intro.as_ref().is_some_and(|intro| !intro.commander) {
            return false;
        }
        if self.dead || self.profile.practice || self.profile.drill || !valid_alias(&self.profile.alias) {
            return false;
        }
        if self.step == Step::Orbit || self.debriefed() {
            return self.profile.cleared && self.profile.save == Step::Orbit;
        }
        self.paused
            && (self.step.manual() || matches!(self.step, Step::Radio | Step::Awaken | Step::Emerge | Step::Meeting))
    }

    /// The commander is in orbit aboard a vessel in service, whose registry is open to them.
    pub(crate) fn serving(&self) -> bool {
        self.step == Step::Orbit
            && self.profile.cleared
            && self.profile.save == Step::Orbit
            && !self.profile.practice
            && !self.dead
    }

    /// The vessel's registry: its commissioning, or, in orbit, a new name, paint or `interior` for the vessel in
    /// service. One that says nothing of its inside leaves it as it is.
    fn commission(&mut self, name: &str, livery: u32, interior: Option<u32>) {
        let serving = self.serving();
        if !(serving || self.step == Step::Commission) || livery > MAX_LIVERY || !crate::profile::valid_vessel(name) {
            return;
        }
        let Some(intro) = &mut self.profile.intro else { return };
        let interior = interior.unwrap_or(intro.interior);
        if interior > MAX_INTERIOR
            || serving && intro.vessel == name && (intro.livery, intro.interior) == (livery, interior)
        {
            return;
        }
        name.clone_into(&mut intro.vessel);
        (intro.livery, intro.interior) = (livery, interior);
        if serving {
            self.save();
        } else {
            self.enter(Step::Foundries);
        }
    }

    /// The last form makes the commander. One returning from before registration keeps their history, gear and deck.
    fn pledge(&mut self, origin: u32, path: u32, foundry: u32) {
        let Some(&key) = crate::tables::FACTION_KEYS.get(foundry as usize) else { return };
        if self.profile.pledge.is_some()
            || self.profile.practice
            || self.profile.drill
            || self.dead
            || origin > MAX_ORIGIN
            || path > MAX_PATH
            || !valid_alias(&self.profile.alias)
        {
            return;
        }
        if self.step == Step::Pledge && !self.profile.cleared {
            let Some(intro) = &mut self.profile.intro else { return };
            if intro.commander || intro.vessel.is_empty() {
                return;
            }
            // The pledge echoes the history for compatibility. Keep the values already confirmed at History.
            self.profile.pledge = Some(key);
            intro.commander = true;
            self.enter(Step::Meeting);
        } else if self.step == Step::Orbit && self.profile.cleared && self.profile.save == Step::Orbit {
            self.profile.pledge = Some(key);
            self.save();
        }
    }

    /// Applies one act, where the shell would offer it.
    pub fn act(&mut self, act: &Act) {
        match act {
            Act::Command(command) => self.command(*command),
            Act::Cargo(command) if self.step == Step::Operation && !self.dead => self.cargo(*command),
            Act::Take { slot } if !self.paused => self.take_over(*slot),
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
                self.random.draw();
                self.profile.intro = Some(crate::profile::Intro::new(self.random.state));
                self.soldier = crate::soldier::Soldier::of(&self.profile);
                self.checkpoint(Step::Survey);
                self.enter(Step::Survey);
            }
            Act::Commission { name, livery, interior } => self.commission(name.trim(), *livery, *interior),
            Act::Warp { world } if self.serving() && self.profile.planet != *world => {
                (*world).clone_into(&mut self.profile.planet);
                self.save();
            }
            Act::Module { module, level } => self.buy_level(*module, *level),
            Act::Ordnance { ordnance, rank } => self.buy_rank(*ordnance, *rank),
            Act::Bring { place, ordnance } => self.bring(*place, *ordnance),
            Act::Call { piece }
                if !self.paused
                    && !self.dead
                    && self.stage.play
                    && !self.stage.mounted
                    && !self.rescuing()
                    && !self.fallen()
                    && !self.kneels() =>
            {
                self.call_piece(*piece);
            }
            Act::Look { look } if self.step == Step::Create => {
                // Only appearance is editable. Ignore equipment keys from old clients too.
                if look[..5].iter().zip(LOOK_OPTIONS).any(|(&part, (_, count))| part >= count) {
                    return;
                }
                self.profile.look[..5].copy_from_slice(&look[..5]);
                if self.profile.intro.is_some() {
                    self.enter(Step::History);
                } else {
                    self.checkpoint(Step::History);
                    self.enter(Step::Eyes);
                }
            }
            Act::Armory { foundry, variant, sight } => {
                if let Some(kit) = crate::armory::Loadout::new(*foundry, *variant, *sight) {
                    self.fit(kit);
                }
            }
            Act::Wardrobe { outfit, headset }
                if self.can_dress()
                    && self.profile.has_outfit(*outfit)
                    && self.profile.has_headwear(*headset)
                    && self.profile.look[5..] != [*headset, *outfit] =>
            {
                self.profile.look[5..].copy_from_slice(&[*headset, *outfit]);
                self.save();
            }
            Act::WearTitle { title }
                if self.profile.cleared && !self.profile.practice && self.profile.title != *title =>
            {
                self.profile.title = *title;
                self.save();
            }
            Act::Pledge { origin, path, foundry } => self.pledge(*origin, *path, *foundry),
            Act::EditLook { origin, path } | Act::History { origin, path }
                if self.step == Step::History && *origin <= MAX_ORIGIN && *path <= MAX_PATH =>
            {
                (self.profile.origin, self.profile.path) = (*origin, *path);
                if matches!(act, Act::EditLook { .. }) {
                    self.enter(Step::Create);
                } else if self.profile.intro.is_some() {
                    self.checkpoint(Step::History);
                    self.enter(Step::Commission);
                } else {
                    self.enter(Step::Radio);
                }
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
                if self.step != Step::Crossing && !self.step.form() {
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
