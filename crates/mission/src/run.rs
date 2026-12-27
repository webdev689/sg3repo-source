//! The run: logic.js's object `r` from `createRun(profile, hooks)`, every field it reads, and the small helpers its
//! rules share (`fx`, `pan`, `com`, `near`, `spawn`, `burst`, `stain`). The hooks are events the run keeps until the
//! page or the room drains them, in the order the reference calls them.

use crate::events::Event;
use crate::maths::{Random, angle, clamp, hypot, int32, max};
use crate::parts::{
    Action, Discharge, Enemy, Frag, HitKind, Look, Mark, Note, Options, Ordnance, Player, Pod, Shock, Stain, Status,
    Thrown, Trace,
};
use crate::profile::Profile;
use crate::rank::{Class, Rank};
use crate::soldier::{Service, Soldier};
use crate::squad::Cause;
use crate::tables::{Gun, Kind, Step};
use alloc::string::String;
use alloc::vec::Vec;

/// A recent impact, with the health actually lost after story mode and overkill.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Injury {
    pub(crate) born: f64,
    pub(crate) bearing: f64,
    pub(crate) loss: f64,
}

/// The run.
#[derive(Clone, Debug, PartialEq)]
pub struct Run {
    pub furthest_z: f64,
    pub rescue: Option<crate::rescue::Rescue>,
    /// Time when the blast cleared the twisted hatch.
    pub rack_at: Option<f64>,
    pub scout_at: Option<f64>,
    pub breach_at: Option<f64>,
    pub turbine_at: Option<f64>,
    pub fall_at: Option<f64>,
    pub(crate) yard_route_until: f64,
    pub(crate) routing: Option<alloc::boxed::Box<crate::foes::routing::Routes>>,
    pub damage: crate::destruction::Damage,
    /// The ground of a mission that has its own. The opening has none and stands on its wreck, its yard and its deck.
    pub land: Option<alloc::boxed::Box<crate::land::Land>>,
    /// The mission there.
    pub(crate) front: Option<alloc::boxed::Box<crate::front::Front>>,
    pub(crate) operation: Option<alloc::boxed::Box<crate::operation::Operation>>,
    /// The squadmates there, where the player has any.
    pub(crate) squad: Option<alloc::boxed::Box<crate::squad::Squad>>,
    /// Which commander the player is, where several are on a mission: their seat, or 0.
    pub(crate) seat: usize,
    /// The vehicle whose gun they have, on open ground.
    pub(crate) gunner: Option<crate::vehicle::gunner::Gunner>,
    /// E, held at the door of one that was called down.
    pub(crate) hatch: crate::operation::Hands<crate::vehicle::seats::Door>,
    /// The vehicles on the field, and the running fight the player is in from the turret of one.
    pub vehicles: Vec<crate::vehicle::Vehicle>,
    pub pursuit: Option<alloc::boxed::Box<crate::pursuit::Pursuit>>,
    /// The soldiers on the player's side.
    pub allies: Vec<crate::allies::Ally>,
    /// The Repair Tool, once the player carries one.
    pub tool: Option<crate::repairs::Carried>,
    /// Who the player is, and how this deployment has gone for them.
    pub(crate) soldier: Soldier,
    pub(crate) service: Service,
    pub profile: Profile,
    /// The shell's `saved`: the last file saved, normalized, which the crossing resumes. Practice never touches it.
    pub saved: Option<Profile>,
    pub options: Options,
    pub step: Step,
    /// What the mission's script asks of the shared systems at `step`.
    pub stage: crate::stage::Stage,
    pub t: f64,
    pub age: f64,
    pub act: f64,
    pub action: Action,
    /// Rounds in each gun held, in the order they were first held.
    pub ammo: Vec<(Gun, u32)>,
    /// What the player has for the ordnance weapon they carry.
    pub(crate) heavy: crate::ordnance::heavy::Heavy,
    pub gun: Option<Gun>,
    pub(crate) firearm: crate::armory::Firearm,
    pub(crate) blade: crate::blade::Blade,
    /// The well the last chain of kills opened.
    pub(crate) well: Option<crate::foes::well::Well>,
    pub player: Player,
    pub host: Vec<Enemy>,
    /// Paired Fletcher barrels, one position per retargeted shot. Retain the impacts after the bodies leave view.
    pub fletcher: Vec<Option<[f64; 2]>>,
    pub note: Option<Note>,
    pub wave: u32,
    pub route: crate::route::Route,
    pub shake: f64,
    pub hit: f64,
    pub hurt: f64,
    pub hit_kind: HitKind,
    pub from: Option<f64>,
    pub(crate) incoming: Vec<Injury>,
    pub n: u32,
    pub dead: bool,
    pub paused: bool,
    pub marks: Vec<Mark>,
    pub discharge: Option<Discharge>,
    pub shock: Option<Shock>,
    pub trace: Option<Trace>,
    pub sprint: bool,
    pub ordnance: Ordnance,
    pub support: crate::support::Support,
    /// What the planets of the squad's factions send down with it.
    pub(crate) worlds: crate::worlds::Worlds,
    /// The ordnance at work on a mission's ground, whoever called it.
    pub works: crate::ordnance::Works,
    /// What of it the player's own soldier feels.
    pub(crate) brunt: crate::ordnance::body::Brunt,
    pub thrown: Option<Thrown>,
    pub respawn: Step,
    pub aim: f64,
    pub recoil: f64,
    pub walk: f64,
    pub step_timer: f64,
    pub door: f64,
    pub kills: u32,
    /// Player kills since the last checkpoint. Replaying an encounter discards this attempt.
    pub(crate) unconfirmed_kills: u32,
    pub(crate) loot: crate::loot::Field,
    pub alarm: f64,
    /// When each store was used, by id.
    pub used: [Option<f64>; 11],
    pub repair: f64,
    pub amount: Option<f64>,
    /// The Medpatch in hand, and when the last one healed.
    pub patch: Option<crate::utilities::PatchUse>,
    pub patched: f64,
    /// The recovery only a recruit with Second Wind has.
    pub(crate) wind: crate::second_wind::SecondWind,
    pub chain: u32,
    pub last_kill: f64,
    pub frag: Option<Frag>,
    pub frags: u32,
    pub entry: Option<Look>,
    /// The Bulwark's pods, in the order they were called, kept once hatched, shot or cancelled.
    pub brood: Vec<Pod>,
    pub brood_calls: u32,
    /// Hatchlings the player killed.
    pub brood_kills: u32,
    pub pods_broken: u32,
    /// When the first pods were called.
    pub seeded_at: Option<f64>,
    /// `Math.random` where the rules use it: the starter roll and field weapon spread.
    pub random: Random,
    /// `Math.random` where only the picture uses it: each burst's seed and a scorch's size.
    pub scatter: Random,
    /// The falls and takes soldiers have shown, so no two in a row look alike.
    pub(crate) falls: crate::casualty::Falls,
    pub(crate) events: Vec<Event>,
}

/// The player a checkpoint or a scene sets down at `(x, z)`, unhurt and rested.
fn player_at(x: f64, z: f64, soldier: Soldier) -> Player {
    Player {
        x,
        z,
        y: 1.61,
        yaw: 0.0,
        pitch: -0.045,
        hp: soldier.max_hp(),
        lag: soldier.max_hp(),
        stam: soldier.max_stamina(),
        vx: 0.0,
        vz: 0.0,
        bob: 0.0,
        tired: false,
        motion: crate::traversal::Motion::IDLE,
    }
}

impl Player {
    /// Unhurt and rested, as this soldier is.
    pub(crate) fn rest(&mut self, soldier: Soldier) {
        (self.hp, self.lag, self.stam) = (soldier.max_hp(), soldier.max_hp(), soldier.max_stamina());
    }
}

impl Run {
    /// `createRun(profile, hooks)` with the hooks' `options`, the shell's saved file, and the seed of the run's two
    /// generators: at the title, nothing entered and nothing said.
    #[must_use]
    pub fn new(profile: Profile, saved: Option<Profile>, options: Options, seed: u32) -> Self {
        let frags = if profile.drill { 2 } else { 0 };
        let soldier = Soldier::of(&profile);
        let mut run = Self {
            soldier,
            service: Service::default(),
            profile,
            saved,
            options,
            step: crate::steps::START,
            stage: crate::steps::START.stage(),
            t: 0.0,
            age: 0.0,
            act: 0.0,
            action: Action::Idle,
            ammo: Vec::new(),
            heavy: crate::ordnance::heavy::Heavy::default(),
            gun: None,
            firearm: crate::armory::Firearm::default(),
            blade: crate::blade::Blade::default(),
            well: None,
            player: player_at(0.0, 0.0, soldier),
            host: Vec::new(),
            fletcher: Vec::new(),
            note: None,
            wave: 0,
            route: crate::route::Route::default(),
            shake: 0.0,
            hit: 0.0,
            hurt: 0.0,
            hit_kind: HitKind::None,
            from: None,
            incoming: Vec::new(),
            n: 0,
            dead: false,
            furthest_z: 430.,
            rescue: None,
            rack_at: None,
            scout_at: None,
            breach_at: None,
            turbine_at: None,
            fall_at: None,
            yard_route_until: 0.,
            routing: None,
            damage: crate::destruction::Damage::default(),
            land: None,
            front: None,
            operation: None,
            squad: None,
            seat: 0,
            gunner: None,
            hatch: crate::operation::Hands::empty(),
            vehicles: Vec::new(),
            pursuit: None,
            allies: Vec::new(),
            tool: None,
            paused: false,
            marks: Vec::new(),
            discharge: None,
            shock: None,
            trace: None,
            sprint: false,
            ordnance: Ordnance::Locked,
            support: crate::support::Support::default(),
            worlds: crate::worlds::Worlds::default(),
            works: crate::ordnance::Works::default(),
            brunt: crate::ordnance::body::Brunt::default(),
            thrown: None,
            respawn: crate::steps::FIRST_RESPAWN,
            aim: 0.0,
            recoil: 0.0,
            walk: 0.0,
            step_timer: 0.0,
            door: 0.0,
            kills: 0,
            unconfirmed_kills: 0,
            loot: crate::loot::Field::default(),
            alarm: 0.0,
            used: [None; 11],
            repair: -5.0,
            amount: None,
            patch: None,
            patched: -5.0,
            wind: crate::second_wind::SecondWind::default(),
            chain: 0,
            last_kill: -5.0,
            frag: None,
            frags,
            entry: None,
            brood: Vec::new(),
            brood_calls: 0,
            brood_kills: 0,
            pods_broken: 0,
            seeded_at: None,
            random: Random { state: seed },
            // A second stream, so the pictures never move the starter roll.
            scatter: Random { state: seed ^ 0x9e37_79b9 },
            falls: crate::casualty::Falls::default(),
            events: Vec::new(),
        };
        run.reset_player(0.0, 0.0);
        run
    }

    /// A run as the page and the room begin one: a fresh file at the title, which the crossing leaves for `saved`
    /// when there is one, as the reference's shell begins it.
    #[must_use]
    pub fn at_title(saved: Option<Profile>, options: Options, seed: u32) -> Self {
        let mut run = Self::new(Profile::new_file(), saved, options, seed);
        run.enter(crate::steps::START);
        run
    }

    /// The events since the last drain, oldest first.
    pub fn drain(&mut self) -> Vec<Event> {
        core::mem::take(&mut self.events)
    }

    /// `resetPlayer(z, x)`.
    pub(crate) fn reset_player(&mut self, z: f64, x: f64) {
        self.player = player_at(x, z, self.soldier);
        self.blade = crate::blade::Blade::default();
        self.shake = 0.0;
        self.hurt = 0.0;
        self.incoming.clear();
        self.hit = 0.0;
        self.aim = 0.0;
        self.walk = 0.0;
        self.recoil = 0.0;
        self.act = 0.0;
        self.dead = false;
        self.action = Action::Idle;
    }

    /// `fx(name, pan, voice)`: a sound, panned between -1 and 1.
    pub(crate) fn fx(&mut self, name: &'static str, pan: f64, voice: Option<&'static str>) {
        self.events.push(Event::Fx { name, pan: clamp(pan, -1.0, 1.0), voice, at: None });
    }

    /// `fx(name)`: a sound in the middle, voiced as itself.
    pub(crate) fn sound(&mut self, name: &'static str) {
        self.fx(name, 0.0, Some(name));
    }

    /// `fx(name, pan)`, voiced as itself.
    pub(crate) fn panned(&mut self, name: &'static str, pan: f64) {
        self.fx(name, pan, Some(name));
    }

    /// A sound an enemy makes at `(x, z)`, voiced as itself.
    pub(crate) fn enemy_sound(&mut self, name: &'static str, x: f64, z: f64) {
        self.enemy_voice(name, name, x, z);
    }

    pub(crate) fn enemy_voice(&mut self, name: &'static str, voice: &'static str, x: f64, z: f64) {
        self.events.push(Event::Fx { name, pan: self.pan(x, z), voice: Some(voice), at: Some([x, z]) });
    }

    /// `pan(e)`: how far left or right of the look a point on the ground is, for a sound.
    #[must_use]
    pub fn pan(&self, x: f64, z: f64) -> f64 {
        let me = self.listener();
        libm::sin(libm::atan2(x - me.x, me.z - z) - me.yaw) * 0.8
    }

    /// Something heard from its place, as an enemy is, on a mission's own ground. In the opening it only has a side.
    pub(crate) fn sound_at(&mut self, name: &'static str, x: f64, z: f64) {
        if self.land.is_some() {
            self.enemy_sound(name, x, z);
        } else {
            self.panned(name, self.pan(x, z));
        }
    }

    /// `near(x, z)`: how far the player stands from a point.
    #[must_use]
    pub fn near(&self, x: f64, z: f64) -> f64 {
        hypot(&[x - self.player.x, z - self.player.z])
    }

    /// `com(text, dur, who)`: a line of dialogue.
    pub(crate) fn com(&mut self, text: String, dur: f64, who: &str) {
        let said = [who, " · ", &text].concat();
        self.note = Some(Note { who: who.into(), text, end: self.t + dur, born: self.t });
        if who == "Venn" && !self.stage.in_person {
            self.sound("comm");
        }
        self.events.push(Event::Announce { text: said });
    }

    /// `com(text, dur)`, in Venn's voice.
    pub(crate) fn venn(&mut self, text: &str, dur: f64) {
        self.com(text.into(), dur, "Venn");
    }

    /// `hooks.save(profile)`, which the shell also keeps as its saved file unless it is practice.
    pub(crate) fn save(&mut self) {
        // What a soldier keeps of a mission is not settled. Until it is, one changes nothing in the player's file.
        if self.stage.lent {
            return;
        }
        self.events.push(Event::Save { profile: self.profile.json() });
        if !self.profile.practice {
            self.saved = self.profile.normalized();
        }
    }

    /// `checkpoint(step)`.
    pub(crate) fn checkpoint(&mut self, step: Step) {
        // A pickup or equipment save can be made in the middle of a fight.
        // Only a checkpoint retires the enemies that would otherwise respawn.
        let credit = core::mem::take(&mut self.unconfirmed_kills);
        if let Some(intro) = &mut self.profile.intro
            && !self.profile.cleared
            && !self.profile.practice
            && !self.profile.drill
        {
            intro.kills = intro.kills.saturating_add(credit);
        }
        self.profile.save = step;
        self.respawn = step;
        self.save();
    }

    /// `pose(name)`.
    pub(crate) fn pose(&mut self, action: Action) {
        self.action = action;
        self.act = 0.0;
    }

    /// `spawn(kind, x, z, delay)`: a Minor, or the Bulwark, hidden and inert for `delay` seconds.
    pub fn spawn(&mut self, kind: Kind, x: f64, z: f64, delay: f64) -> usize {
        self.n += 1;
        self.host.push(Enemy {
            rifle: (kind == Kind::Soldier).then(|| crate::faction::Rifle::new(self.n, Class::Light)),
            flicker: None,
            fallout: crate::casualty::Aftermath::default(),
            kind,
            rank: Rank::Minor,
            x,
            z,
            id: self.n,
            t: -delay,
            stagger: None,
            contact: None,
            lift: self.footing(x, z),
            climb: None,
            appearance: if delay > 0.0 { 0.0 } else { 1.0 },
            hp: 0.0,
            full: 0.0,
            status: Status::Walk,
            age: 0.0,
            hurt: 0.0,
            field_hit: None,
            cool: if kind == Kind::Bulwark { 1.72 } else { 0.6 },
            after: crate::foes::siege::Quarry::Player,
            prey: 0,
            roam: None,
            march: None,
            lost: 0.0,
            course: crate::foes::throng::Course::default(),
            mask: 0,
            parts: if kind == Kind::Bulwark { crate::foes::BULWARK_HEALTH } else { [6.0, 6.0, 9.0] },
            round: 0,
            wind: false,
            dealt: false,
            volley: None,
            echo: None,
            shattered: None,
            last_break: None,
            down_at: None,
            kill_at: None,
            brood_id: None,
            severed: false,
            blade_cut: None,
            first_break: None,
            rage: None,
            wounds: Vec::new(),
            drops: Vec::new(),
            down_yaw: None,
            ordeal: crate::ordnance::body::Ordeal::default(),
        });
        let index = self.host.len() - 1;
        self.promote(index, if kind == Kind::Bulwark { Rank::Boss } else { Rank::Minor });
        index
    }

    /// `burst(x, y, z, color, n, speed)`: sparks, which the page makes from the seed handed with them.
    pub(crate) fn burst(&mut self, at: [f64; 3], color: &'static str, count: u32, speed: f64) {
        self.scatter.draw();
        let [x, y, z] = at;
        self.events.push(Event::Burst { x, y, z, color, count, speed, born: self.t, seed: self.scatter.state });
    }

    /// `stain(x, z, type, radius, level)`: a floor decal, the oldest of 52 dropped.
    pub(crate) fn stain(&mut self, x: f64, z: f64, kind: Stain, radius: f64) {
        if self.marks.len() >= 52 {
            self.marks.remove(0);
        }
        let seed = int32(f64::from(self.n) * 3323.0 + self.t * 16.0);
        self.marks.push(Mark { x, z, kind, radius, level: 0.0, seed, born: self.t });
    }

    /// The rounds in `gun`, if it is held.
    #[must_use]
    pub fn rounds(&self, gun: Gun) -> Option<u32> {
        self.ammo.iter().find(|(held, _)| *held == gun).map(|(_, rounds)| *rounds)
    }

    /// Sets the rounds in `gun`, holding it from now on if it was not.
    pub(crate) fn load(&mut self, gun: Gun, rounds: u32) {
        match self.ammo.iter_mut().find(|(held, _)| *held == gun) {
            Some((_, held)) => *held = rounds,
            None => self.ammo.push((gun, rounds)),
        }
    }

    /// Whether one of the opening's stores is here for the taking, or the shooting.
    pub(crate) fn stocked(&self, store: &crate::tables::Store) -> bool {
        self.land.is_none() && store.out == self.outside() && !self.is_used(store.id)
    }

    /// Whether the store with `id` has been used.
    #[must_use]
    pub fn is_used(&self, id: usize) -> bool {
        self.used[id].is_some()
    }

    /// `outside()`.
    #[must_use]
    pub const fn outside(&self) -> bool {
        self.stage.outside
    }

    /// Shows the player where a blow came from, and how much it took.
    pub(crate) fn felt(&mut self, [x, z]: [f64; 2], loss: f64) {
        let me = self.player;
        // Keep the strike's world bearing so that it still points at the source after a rapid turn.
        let bearing = libm::atan2(x - me.x, me.z - z);
        self.from = Some(angle(bearing - me.yaw));
        self.incoming.retain(|injury| self.t - injury.born < 0.65);
        if self.incoming.len() == 6 {
            self.incoming.remove(0);
        }
        self.incoming.push(Injury { born: self.t, bearing, loss });
    }

    /// `hurt(e, amt)`: damage from something at `(x, z)`, with the direction it came from.
    pub(crate) fn harm(&mut self, cause: Cause, x: f64, z: f64, amt: f64) {
        // A vehicle's hull takes what hits whoever is in it.
        if self.player.hp <= 0.0 {
            return;
        }
        if self.rides_in().is_some() {
            return self.hull_takes(cause, [x, z], amt);
        }
        if self.harm_mate(cause, amt) {
            return;
        }
        let me = self.player;
        let before = me.hp;
        self.player.hp = max(0.0, me.hp - amt * if self.options.story { 0.45 } else { 1.0 });
        self.wind.stir();
        self.hurt = 1.0;
        self.shake = max(self.shake, 0.14);
        let loss = before - self.player.hp;
        self.felt([x, z], loss);
        self.panned("hit", self.pan(x, z));
        if !self.badly_hurt(before) && self.badly_hurt(self.player.hp) {
            self.sound("trauma");
        }
        self.record_loss(loss, cause);
    }

    /// Health actually lost, after armour and difficulty, and the squad's usual recovery rules.
    pub(crate) fn record_loss(&mut self, loss: f64, cause: Cause) {
        self.service.damage += loss;
        self.count_harm(None, loss, cause);
        if self.player.hp == 0.0 {
            self.service.downs += 1;
            self.drop_player();
        }
    }
}

#[cfg(test)]
mod feedback_tests {
    use crate::squad::Cause;
    use crate::{Options, Profile, Run};

    #[test]
    fn overlapping_injuries_keep_world_bearings_and_actual_loss() {
        let mut run = Run::new(Profile::new_file(), None, Options { story: true, ..Default::default() }, 17);
        run.player.yaw = 0.61;
        run.harm(Cause::Claws, run.player.x, run.player.z - 2., 10.);
        run.player.yaw = -1.;
        run.harm(Cause::Claws, run.player.x + 1., run.player.z, 20.);
        assert_eq!(run.incoming.len(), 2);
        assert_eq!(run.incoming[0].bearing, 0.);
        assert_eq!(run.incoming[0].loss, 4.5);
        assert_eq!(run.incoming[1].bearing, core::f64::consts::FRAC_PI_2);
        assert_eq!(run.incoming[1].loss, 9.);
        run.player.hp = 2.;
        run.t += 0.75;
        run.harm(Cause::Claws, 0., 1., 32.);
        assert_eq!(run.incoming.len(), 1);
        assert_eq!(run.incoming[0].loss, 2.);
        run.reset_player(0., 0.);
        assert!(run.incoming.is_empty());
    }
}
