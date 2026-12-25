//! The step machine: logic.js's `start(stage)`, `enter(next)` and `advance()`, every line of dialogue they speak,
//! and what the shell writes into the run (`mount`, the forms, the title's practice, retry, pause), each where the
//! shell offers it. The crossing resumes the saved file and the finish pauses the run here, as the shell's hooks do.

use crate::events::Event;
use crate::maths::max;
use crate::ordnance::Calls;
use crate::parts::{Action, Look, Ordnance, Status};
use crate::profile::{Profile, path_starter};
use crate::run::Run;
use crate::support::Support;
use crate::tables::{CHECKPOINTS, FACTION_KEYS, Gun, Kind, OFFICER, Step};

/// Where a run starts: the title.
pub(crate) const START: Step = Step::Title;
/// Where a death returns the player before the first checkpoint: the search.
pub(crate) const FIRST_RESPAWN: Step = Step::Search;
/// Where a new file is saved: the survey.
pub(crate) const NEW_FILE: Step = Step::Survey;

/// The checkpoint a save names, if it names one.
pub(crate) fn saved_at(name: &str) -> Option<Step> {
    let name = match name {
        // Before the finale, the ring itself took the player home from here.
        "extract" => "repair",
        // The registry was once the first form aboard, ahead of the film.
        "commission" => "boarding",
        _ => name,
    };
    Step::named(name).filter(|step| CHECKPOINTS.contains(step))
}

/// Pre-registry files still use the old checkpoints. A new run may be unarmed through
/// Search, but only a real wall choice can advance it to a later checkpoint.
pub(crate) fn resume_file(save: Step, file: &Profile) -> Option<Step> {
    let Some(intro) = &file.intro else {
        return (!matches!(save, Step::Boarding | Step::Foundries))
            .then(|| resumed(save, file.cleared, file.starter.is_some()));
    };
    // The vessel is named last of the commander's forms. It was once named first, so a file can have it before then.
    let nameless = match save {
        Step::Foundries | Step::Orbit => intro.vessel.is_empty(),
        Step::Boarding | Step::Create | Step::History => false,
        _ => !intro.vessel.is_empty(),
    };
    let unarmed = matches!(save, Step::Survey | Step::Search);
    if nameless
        || intro.commander != file.cleared
        || file.cleared != (save == Step::Orbit)
        || unarmed != file.starter.is_none()
        || unarmed != intro.rack.is_none()
        || unarmed != file.armory.is_none()
        || intro.intake_open && (save != Step::Search || !file.rescue_done)
    {
        return None;
    }
    Some(save)
}

/// Where a read file resumes: a cleared file in orbit; one saved in orbit, or past the armoury without a weapon, at
/// the history; any other at its checkpoint.
fn resumed(save: Step, cleared: bool, armed: bool) -> Step {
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
    save.combat() || matches!(save, Step::Search | Step::Axis)
}

/// Whether an expedition saved at `save` is past the ring, its commander in the officer's uniform.
pub(crate) const fn officer(save: Step) -> bool {
    matches!(save, Step::Boarding | Step::Create | Step::History | Step::Foundries | Step::Orbit)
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

    /// The start of any mission but the intro, whose own script plays it from here.
    pub(crate) fn start_operation(&mut self) {
        // A run made for the mission is still at the title, its player's file not yet resumed.
        if self.step == Step::Title
            && let Some(saved) = self.saved.as_ref().and_then(Profile::normalized)
        {
            self.profile = saved;
            // Whoever goes down is one of the crew, and nobody has said yet what there is to them. It is not the
            // intro's own recruit, whom the file's seed describes.
        }
        self.start(Step::Operation);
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
        self.land = None;
        self.operation = None;
        self.vehicles.clear();
        self.pursuit = None;
        self.well = None;
        self.allies.clear();
        self.tool = None;
        self.breach_at = matches!(stage, Step::Survivors | Step::Vault | Step::Exit).then_some(0.0);
        self.turbine_at = self.breach_at.map(|_| self.t - crate::maze::BRIDGE_TIME);
        self.fall_at = None;
        self.used = [None; 11];
        self.chain = 0;
        self.last_kill = -5.0;
        self.repair = -5.0;
        self.wind = crate::second_wind::SecondWind::default();
        self.service = crate::soldier::Service::default();
        self.marks.clear();
        self.clear_brood();
        self.trace = None;
        self.shock = None;
        self.discharge = None;
        self.alarm = 0.0;
        self.last_tag = 0;
        self.sprint = false;
        self.ammo.clear();
        self.heavy = crate::ordnance::heavy::Heavy::default();
        self.firearm = crate::armory::Firearm::default();
        self.gun = None;
        self.ordnance = Ordnance::Locked;
        let calls = self.profile.intro.as_ref().map(|intro| Calls::bringing(intro.brought, intro.refit.ranks));
        self.support = Support::holding(calls.unwrap_or_default());
        self.works = crate::ordnance::Works::default();
        self.brunt = crate::ordnance::body::Brunt::default();
        self.thrown = None;
        self.host.clear();
        self.events.push(Event::Clear);
        self.door = 0.0;
        self.note = None;
        self.wave = 0;
        self.fletcher.clear();
        self.n = 0;
        self.kills = 0;
        self.unconfirmed_kills = 0;
        self.paused = false;
        let z = match stage {
            Step::Breach => 294.0,
            Step::Survivors => 190.0,
            Step::Vault => -49.0,
            Step::Exit => -72.0,
            Step::Pad => -89.0,
            Step::Repair => -98.0,
            Step::Orbit => -6.15,
            _ => 0.0,
        };
        self.furthest_z = z;
        self.scout_at = None;
        self.rack_at = None;
        self.reset_player(z, 0.0);
        if resume.is_some_and(|index| index >= 4) && in_field(stage) {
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
            if matches!(stage, Step::Exit | Step::Pad | Step::Repair) {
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
        if matches!(next, Step::Survivors | Step::Vault | Step::Emerge | Step::Repair)
            || next == Step::Pad && prev != Step::Emerge
        {
            self.loot.recount(self.n);
        }
        if matches!(next, Step::Throw | Step::Emerge | Step::Depart | Step::Chase | Step::Boarding | Step::Orbit) {
            self.loot.clear();
        }
        if !next.manual() {
            self.cancel_burst();
            self.blade = crate::blade::Blade::default();
        }
        if !matches!(next, Step::Pad | Step::Siege | Step::Repair) {
            self.disarm();
        }
        // The road is drawn until the Axis's film has left it.
        if next == Step::Boarding {
            self.vehicles.clear();
            self.pursuit = None;
        }
        self.step = next;
        self.stage = next.stage();
        let expedition = self.profile.intro.is_some();
        if expedition && next == Step::Search {
            self.stage.frags = true;
            self.stage.spares_player = true;
        }
        if next == Step::Boarding && prev == Step::Axis {
            // The ring took the soldier, and what they carried is theirs to keep.
            self.profile.secure_haul();
            if expedition {
                self.profile.look[5..].copy_from_slice(&[0, OFFICER]);
            }
        }
        self.rescue = (next == Step::Search && !self.profile.practice && !self.profile.drill)
            .then(|| crate::rescue::Rescue::start(self.profile.rescue_done));
        self.age = 0.0;
        if next.form() {
            self.note = None;
        }
        if !expedition && matches!(next, Step::Descent | Step::Wake | Step::Create) {
            self.profile.recruit_kit();
        }
        if next == Step::Wake {
            self.sound("rise");
        }
        if next == Step::Radio {
            self.note = None;
            self.sound("buzz");
            if !expedition {
                let random = &mut self.random;
                self.profile.starter = path_starter(self.profile.path).or(self.profile.starter).or_else(|| {
                    #[allow(
                        clippy::cast_possible_truncation,
                        clippy::cast_sign_loss,
                        reason = "a draw under 1, times 4"
                    )]
                    let index = libm::floor(random.draw() * 4.0) as usize;
                    FACTION_KEYS.get(index).copied()
                });
            }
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
        if matches!(next, Step::Emerge | Step::Depart | Step::Boarding | Step::Orbit) {
            self.frag = None;
        }
        if next == Step::Search {
            // Leave the scout trigger on the far side of the weld. The first crossing,
            // not a reload into a menu, owns the reveal and the clock for both scouts.
            let opened = self.profile.intro.as_ref().is_some_and(|intro| intro.intake_open);
            self.rack_at = opened.then_some(self.t - 60.);
            self.reset_player(if opened { crate::maze::LOCKER.z } else { 430.0 }, 0.0);
            if self.rescuing() {
                self.player.yaw = 0.19;
                self.player.pitch = -0.32;
            }
            self.furthest_z = self.player.z;
            self.scout_at = None;
            self.note = None; // The hatch call waits for the intake, well beyond the recovery bay.
        }
        if next == Step::Throw {
            self.ordnance = Ordnance::Locked;
            if !self.profile.drill {
                self.venn("Something big in the vault. Select the Gatling on your codex, then throw the beacon.", 6.5);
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
            self.player.hp = self.soldier.max_hp();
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
                self.enemy_sound("roar", 0.0, -70.0);
                self.shake = 0.18;
            }
            self.venn("Take it down! Target its weak points.", 3.12);
        }
        if next == Step::Exit {
            self.player.hp = self.soldier.max_hp();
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
            self.player.hp = self.soldier.max_hp();
            self.load(Gun::Gatling, 72);
            if let Some(starter) = self.profile.starter {
                self.issue_primary(starter);
            }
            if self.action != Action::Throw {
                self.action = Action::Idle;
            }
            self.wave = 1;
            self.wave(1);
            self.venn("Transmat charging. Keep moving.", 4.0);
            self.sound("alarm");
        }
        if next == Step::Strafe {
            self.assign_fletcher();
            self.sound("strafe");
            self.venn("Haha! Fletcher inbound!", 4.0);
        }
        if matches!(next, Step::Emerge | Step::Pad) {
            self.leave_panther();
        }
        self.enter_finale(next);
        if matches!(next, Step::Boarding | Step::Foundries) {
            self.note = None;
            self.gun = None;
        }
        if next == Step::Meeting {
            self.note = None;
            self.reset_player(-10.2, -3.25);
            self.profile.cleared = true;
            self.checkpoint(Step::Orbit);
        }
        if next == Step::Orbit {
            self.note = None;
            self.gun = None;
            self.reset_player(-6.15, 0.0);
            self.player.pitch = -0.13;
        }
        // A file from before the expeditions has no forms to come back to, so it stays at the Axis until the debrief.
        let saved_here = next.checkpoint().is_some()
            && !matches!(next, Step::Orbit | Step::Survey)
            && (expedition || next != Step::Boarding);
        let saved_already = matches!((prev, next), (Step::Radio, Step::Search) | (Step::Depart, Step::Chase));
        if saved_here && !saved_already {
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
            Step::Wake if self.profile.intro.is_some() => Step::Eyes,
            Step::Eyes if self.profile.intro.is_some() => Step::Radio,
            Step::Boarding if self.profile.intro.is_none() => Step::Meeting,
            Step::Wake | Step::Boarding => Step::Create,
            Step::Eyes => Step::History,
            Step::Radio => Step::Search,
            Step::Emerge => Step::Pad,
            Step::Depart => Step::Chase,
            Step::Axis => Step::Boarding,
            Step::Foundries => Step::Pledge,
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
            self.age = max(self.age, self.step.reel().unwrap_or_default());
        }
    }

    /// Whether the debrief is up: the meeting has finished, which leaves its clock at its reel or past it, as nothing
    /// else does. Its menu offers no pause.
    #[must_use]
    pub fn debriefed(&self) -> bool {
        self.step == Step::Meeting && self.step.reel().is_some_and(|reel| self.age >= reel)
    }

    /// The shell's `playable()`: a step the player plays, neither paused nor down.
    #[must_use]
    pub const fn playable(&self) -> bool {
        self.step.manual() && !self.paused && !self.dead
    }
}
