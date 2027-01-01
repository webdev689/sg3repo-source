//! What crosses between the run and whoever steps it: the events the run says (logic.js's hook calls, and the bursts
//! it leaves the page to draw), and a tick's input, the held controls, the look, and the commands and forms' entries
//! the tick applies first. Both as JSON for the page's door.

use crate::json::{Value, Writer};
use crate::parts::Options;
use crate::profile::{MAX_INTERIOR, MAX_LIVERY, MAX_ORIGIN, MAX_PATH};
use crate::refit::{LEVEL_ALLOY, MAX_RANK, MODULES, ORDNANCE};
use crate::tables::{Gun, LOOK_OPTIONS, Step};
use alloc::string::String;
use alloc::vec::Vec;

/// Something the run says, in the order logic.js calls its hooks.
#[derive(Clone, Debug, PartialEq)]
pub enum Event {
    /// `hooks.fx(name, pan, voice)`: a sound. No voice plays nothing; the cue is kept for replays. An enemy's is said
    /// `at` its place, [x, z], and heard from there.
    Fx { name: &'static str, pan: f64, voice: Option<&'static str>, at: Option<[f64; 2]> },
    /// `hooks.scene(step, prev)`.
    Scene { step: Step, prev: Step },
    /// `hooks.save(profile)`: the file as it stood, as JSON. The shell stores it unless it is practice.
    Save { profile: String },
    /// `hooks.announce(text)`.
    Announce { text: String },
    /// `hooks.cross()`: the crossing is over. The run resumes the saved file, or asks for an account, itself.
    Cross,
    /// `hooks.finish()`: the mission is complete. The run pauses, as the shell pauses it.
    Finish,
    /// `hooks.defeat()`.
    Defeat,
    /// `burst(...)`: `count` sparks of `color` at `(x, y, z)`, born now, flying at up to `speed`. The page makes them
    /// from `seed`, where the reference drew them from `Math.random`.
    Burst { x: f64, y: f64, z: f64, color: &'static str, count: u32, speed: f64, born: f64, seed: u32 },
    /// Health removed by a player contact, in Armory points at the world-space impact.
    Damage { id: u32, born: f64, x: f64, y: f64, z: f64, amount: f64, result: &'static str },
    /// Something a piece of ordnance did that the page draws and sounds: `what`, where, which way it went or the
    /// surface faces, on what, and how big.
    Ordnance {
        what: &'static str,
        at: [f64; 3],
        way: [f64; 3],
        on: &'static str,
        size: f64,
        born: f64,
        /// Driving impacts name the source so a second hull nearby cannot inherit the sound or dust.
        vehicle: Option<u32>,
    },
    /// The reference emptied `r.fx`: every spark is gone.
    Clear,
}

impl Event {
    /// Writes the event as an object: its `kind`, then its fields.
    pub fn write(&self, out: &mut Writer<'_>) {
        out.open("", "{");
        match self {
            Self::Fx { name, pan, voice, at } => {
                out.text("kind", "fx");
                out.text("name", name);
                out.number("pan", *pan);
                match voice {
                    Some(voice) => out.text("voice", voice),
                    None => out.null("voice"),
                }
                if let Some([x, z]) = at {
                    out.open("at", "[");
                    out.number("", *x);
                    out.number("", *z);
                    out.close("]");
                }
            }
            Self::Scene { step, prev } => {
                out.text("kind", "scene");
                out.text("step", step.name());
                out.text("prev", prev.name());
            }
            Self::Save { profile } => {
                out.text("kind", "save");
                out.text("profile", profile);
            }
            Self::Announce { text } => {
                out.text("kind", "announce");
                out.text("text", text);
            }
            Self::Cross => out.text("kind", "cross"),
            Self::Finish => out.text("kind", "finish"),
            Self::Defeat => out.text("kind", "defeat"),
            Self::Burst { x, y, z, color, count, speed, born, seed } => {
                out.text("kind", "burst");
                for (key, value) in [("x", x), ("y", y), ("z", z)] {
                    out.number(key, *value);
                }
                out.text("color", color);
                out.whole("count", *count);
                out.number("speed", *speed);
                out.number("born", *born);
                out.whole("seed", *seed);
            }
            Self::Damage { id, born, x, y, z, amount, result } => {
                out.text("kind", "damage");
                out.whole("id", *id);
                for (key, value) in [("born", born), ("x", x), ("y", y), ("z", z), ("amount", amount)] {
                    out.number(key, *value);
                }
                out.text("result", result);
            }
            Self::Ordnance { what, at, way, on, size, born, vehicle } => {
                out.text("kind", "ordnance");
                if let Some(id) = vehicle {
                    out.whole("vehicle", *id);
                }
                out.text("what", what);
                for (key, value) in ["x", "y", "z", "dx", "dy", "dz"].into_iter().zip(at.iter().chain(way)) {
                    out.number(key, *value);
                }
                out.text("on", on);
                out.number("size", *size);
                out.number("born", *born);
            }
            Self::Clear => out.text("kind", "clear"),
        }
        out.close("}");
    }
}

/// `command(k)`: what a key asks of the run.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Command {
    Skip,
    Frag,
    Ordnance,
    Use,
    Reload,
    Switch,
    Primary,
    Secondary,
    Jump,
    Crouch,
    SelectGatling,
    SelectSupply,
    SelectStrike,
    CancelOrbital,
    SelectBoost,
    Blade,
    Quick,
    Utility,
    /// Fill an ordnance weapon's spares from the Ordnance Pack.
    Refill,
    /// Change how the Lobber's grenades go off.
    Fuse,
    /// The original orders to the squad.
    Follow,
    HoldPosition,
    Regroup,
    Revive,
    /// The other seats of a vehicle that was called down.
    SeatGun,
    SeatLeft,
    SeatRight,
    // Append commands to keep older Company input indices stable.
    Carry,
    MoveHold,
    FocusFire,
    RequestSupport,
    Evacuate,
    SetDown,
}

impl Command {
    pub const ALL: [Self; 33] = [
        Self::Skip,
        Self::Frag,
        Self::Ordnance,
        Self::Use,
        Self::Reload,
        Self::Switch,
        Self::Primary,
        Self::Secondary,
        Self::Jump,
        Self::Crouch,
        Self::SelectGatling,
        Self::SelectSupply,
        Self::SelectStrike,
        Self::CancelOrbital,
        Self::SelectBoost,
        Self::Blade,
        Self::Quick,
        Self::Utility,
        Self::Refill,
        Self::Fuse,
        Self::Follow,
        Self::HoldPosition,
        Self::Regroup,
        Self::Revive,
        Self::SeatGun,
        Self::SeatLeft,
        Self::SeatRight,
        Self::Carry,
        Self::MoveHold,
        Self::FocusFire,
        Self::RequestSupport,
        Self::Evacuate,
        Self::SetDown,
    ];

    #[must_use]
    pub const fn name(self) -> &'static str {
        match self {
            Self::Skip => "skip",
            Self::Frag => "frag",
            Self::Ordnance => "ordnance",
            Self::Use => "use",
            Self::Reload => "reload",
            Self::Switch => "switch",
            Self::Primary => "primary",
            Self::Secondary => "secondary",
            Self::Jump => "jump",
            Self::Crouch => "crouch",
            Self::SelectGatling => "selectGatling",
            Self::SelectSupply => "selectSupply",
            Self::SelectStrike => "selectStrike",
            Self::CancelOrbital => "cancelOrbital",
            Self::SelectBoost => "selectBoost",
            Self::Blade => "blade",
            Self::Quick => "quick",
            Self::Utility => "utility",
            Self::Refill => "refill",
            Self::Fuse => "fuse",
            Self::Follow => "follow",
            Self::HoldPosition => "holdPosition",
            Self::Regroup => "regroup",
            Self::Revive => "revive",
            Self::SeatGun => "seatGun",
            Self::SeatLeft => "seatLeft",
            Self::SeatRight => "seatRight",
            Self::Carry => "carry",
            Self::MoveHold => "moveHold",
            Self::FocusFire => "focusFire",
            Self::RequestSupport => "requestSupport",
            Self::Evacuate => "evacuate",
            Self::SetDown => "setDown",
        }
    }
}

/// What a tick applies before it steps, in order: a command, or what the shell's title, forms and menus write into
/// the run. Each is refused where the shell would not offer it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Act {
    Command(Command),
    /// The title's start: the crossing.
    Begin,
    /// The completed commander transmats from Sol Court to the saved vessel.
    BoardVessel,
    /// The account form, confirmed with a valid alias.
    Account {
        alias: String,
    },
    /// Register the recovery vessel once the transmit finishes, or the one in service anew.
    Commission {
        name: String,
        livery: u32,
        interior: Option<u32>,
    },
    /// The vessel in service leaves for another planet of `WORLDS`.
    Warp {
        world: &'static str,
    },
    /// Buy a module of the vessel its next level.
    Module {
        module: usize,
        level: u32,
    },
    /// Unlock a piece of ordnance, by its place in the rules' list, or buy its next rank.
    Ordnance {
        ordnance: usize,
        rank: u32,
    },
    /// Ask for a piece of ordnance brought to a mission, by its number.
    Call {
        piece: u32,
    },
    /// Bring a piece of ordnance, by its place in the rules' list, to missions, in one of the four places.
    Bring {
        place: usize,
        ordnance: usize,
    },
    /// The look confirmed.
    Look {
        look: [u32; 7],
    },
    /// Fit a validated primary and sight in the paused armory.
    Armory {
        foundry: Gun,
        variant: u32,
        sight: u32,
    },
    /// Only the equipment indices of an existing Commander may change here.
    Wardrobe {
        outfit: u32,
        headset: u32,
    },
    /// Wear a title on the Commander ID, 0 for none. Whoever shows it reads whether it is earned
    /// (`shared/crew/commanderCareer.ts`).
    WearTitle {
        title: u32,
    },
    /// The history form's way back to the look, with the origin and path it shows, which it has already written.
    EditLook {
        origin: u32,
        path: u32,
    },
    /// Bind a Foundry once. The echoed origin and path never replace the commander's confirmed history.
    Pledge {
        origin: u32,
        path: u32,
        foundry: u32,
    },
    /// The pre-registry history confirmed: family origin and shelter or faith.
    History {
        origin: u32,
        path: u32,
    },
    /// A validated move or gear operation on the controlled Starfarer's pack.
    Cargo(u32),
    /// In Last Stand, go on as the squadmate of this pad.
    Take {
        slot: u32,
    },
    /// The title's vault practice and throw drill.
    PracticeVault,
    ThrowDrill,
    /// Defeat's retry, flipping reduced damage first when asked.
    Retry {
        flip_damage: bool,
    },
    /// The pause menu's settings.
    Options(Options),
    /// The drill's change of hand.
    Steel,
    /// Pause, or resume.
    Pause,
    /// Back to the title, saving first when asked, as the pause menu's way out does.
    Title {
        save: bool,
    },
}

/// What the player holds through a tick: move sideways and forward, turn and tilt, each -1 to 1 from the keys and
/// more with a stick; sprint, aim, fire and interact; and at the wheel of a vehicle, its brake.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Held {
    pub x: f64,
    pub z: f64,
    pub turn: f64,
    pub tilt: f64,
    pub sprint: bool,
    pub aim: bool,
    pub fire: bool,
    pub interact: bool,
    pub brake: bool,
    /// Reserved for previous recordings and the existing wire format. No action uses this bit.
    pub mend: bool,
    /// The orbital list is open before any piece has been chosen.
    pub orbitals: bool,
}

/// A tick's input: the controls held, the look the mouse or a finger left the player at, and what it applies first.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Input {
    pub held: Held,
    pub look: Option<(f64, f64)>,
    pub acts: Vec<Act>,
}

impl Input {
    /// Input in `json` is `{x, z, turn, tilt, sprint, aim, fire, interact, brake, mend, orbitals, look: [yaw, pitch],
    /// acts: [...]}`, every field optional and each act as `act` reads it. A number that is not finite reads as 0;
    /// anything else unknown is refused whole.
    #[must_use]
    pub fn from_json(json: &Value) -> Option<Self> {
        let Value::Object(_) = json else { return None };
        let number = |key| json.get(key).map_or(Some(0.0), Value::number).map(finite);
        let flag = |key| match json.get(key) {
            None | Some(Value::Null) => Some(false),
            Some(Value::Bool(flag)) => Some(*flag),
            Some(_) => None,
        };
        let held = Held {
            x: number("x")?,
            z: number("z")?,
            turn: number("turn")?,
            tilt: number("tilt")?,
            sprint: flag("sprint")?,
            aim: flag("aim")?,
            fire: flag("fire")?,
            interact: flag("interact")?,
            brake: flag("brake")?,
            mend: flag("mend")?,
            orbitals: flag("orbitals")?,
        };
        let look = match json.get("look") {
            None | Some(Value::Null) => None,
            Some(Value::Array(pair)) => match pair.as_slice() {
                [Value::Number(yaw), Value::Number(pitch)] => Some((*yaw, *pitch)),
                _ => return None,
            },
            Some(_) => return None,
        };
        let acts = match json.get("acts") {
            None | Some(Value::Null) => Vec::new(),
            Some(Value::Array(acts)) => acts.iter().map(act).collect::<Option<Vec<Act>>>()?,
            Some(_) => return None,
        };
        Some(Self { held, look, acts })
    }
}

fn finite(value: f64) -> f64 {
    if value.is_finite() { value } else { 0.0 }
}

/// A whole number from a value, if it is one from 0 to `top`.
// Share this validation across the manifest, equipment and AI orders in both simulators.
#[cfg_attr(target_arch = "wasm32", inline(never))]
pub(crate) fn whole(value: Option<&Value>, top: u32) -> Option<u32> {
    crate::profile::unsigned(value?).filter(|whole| *whole <= top)
}

/// The coat inside the vessel, where `value` names one; nothing at all where it names none that there is.
pub(crate) fn coat(value: &Value) -> Option<Option<u32>> {
    let coat = value.get("interior");
    if coat.is_none() { Some(None) } else { whole(coat, MAX_INTERIOR).map(Some) }
}

/// A player's settings, or nothing where one of them is missing.
pub(crate) fn options(value: &Value) -> Option<Options> {
    Some(Options {
        assist: flag(value.get("assist"))?,
        story: flag(value.get("story"))?,
        steady: flag(value.get("steady"))?,
    })
}

fn flag(value: Option<&Value>) -> Option<bool> {
    if let Some(Value::Bool(flag)) = value { Some(*flag) } else { None }
}

/// A piece of ordnance's place in the rules' list, from its id.
fn piece(id: &Value) -> Option<usize> {
    let id = id.text()?;
    ORDNANCE.iter().position(|ordnance| ordnance.id == id)
}

/// One act from its JSON: a command's name, `begin`, `boardVessel`, `practiceVault`, `throwDrill`, `steel`, `pause`,
/// or an object of one key: `{"account": alias}`, `{"look": {face, ...}}`, `{"armory": {foundry, variant, sight}}`,
/// `{"wardrobe": {outfit, headset}}`, `{"wearTitle": title}`, `{"history": {origin, path}}`,
/// `{"editLook": {origin, path}}`, `{"pledge": {origin, path, foundry}}`, `{"commission": {name, livery, interior}}`,
/// `{"module": {module, level}}`, `{"ordnance": {id, rank}}`, `{"call": id}`, `{"bring": {place, id}}`,
/// `{"warp": world}`, `{"cargo": command}`, `{"take": slot}`, `{"retry": flip}`,
/// `{"options": {assist, story, steady}}`, `{"title": save}`.
fn act(value: &Value) -> Option<Act> {
    if let Some(name) = value.text() {
        return Some(match name {
            "begin" => Act::Begin,
            "boardVessel" => Act::BoardVessel,
            "practiceVault" => Act::PracticeVault,
            "throwDrill" => Act::ThrowDrill,
            "steel" => Act::Steel,
            "pause" => Act::Pause,
            _ => Act::Command(Command::ALL.into_iter().find(|command| command.name() == name)?),
        });
    }
    let Value::Object(pairs) = value else { return None };
    let [(name, inner)] = pairs.as_slice() else { return None };
    Some(match name.as_str() {
        "commission" => {
            let Value::Object(fields) = inner else { return None };
            let interior = coat(inner)?;
            if fields.len() != 2 + usize::from(interior.is_some()) {
                return None;
            }
            let name = inner.get("name")?.text()?.trim();
            if !crate::profile::valid_vessel(name) {
                return None;
            }
            Act::Commission { name: name.into(), livery: whole(inner.get("livery"), MAX_LIVERY)?, interior }
        }
        "module" => {
            let module = whole(inner.get("module"), MODULES as u32 - 1)? as usize;
            Act::Module { module, level: whole(inner.get("level"), LEVEL_ALLOY.len() as u32)? }
        }
        "ordnance" => {
            let ordnance = piece(inner.get("id")?)?;
            Act::Ordnance { ordnance, rank: whole(inner.get("rank"), MAX_RANK)? }
        }
        "call" => Act::Call { piece: piece(inner)? as u32 + 1 },
        "bring" => Act::Bring { place: whole(inner.get("place"), 3)? as usize, ordnance: piece(inner.get("id")?)? },
        "account" => Act::Account { alias: inner.text()?.into() },
        "warp" => {
            let name = inner.text()?;
            Act::Warp { world: crate::tables::WORLDS.into_iter().find(|world| *world == name)? }
        }
        "cargo" => {
            let number = inner.number()?;
            let command = number as u32;
            if command == 0 || f64::from(command) != number {
                return None;
            }
            Act::Cargo(command)
        }
        "take" => Act::Take { slot: whole(Some(inner), 3)? },
        "look" => {
            let mut look = [0; 7];
            for ((key, count), part) in LOOK_OPTIONS.iter().zip(&mut look) {
                *part = whole(inner.get(key), count - 1)?;
            }
            Act::Look { look }
        }
        "armory" => {
            let Value::Object(fields) = inner else { return None };
            if fields.len() != 3 {
                return None;
            }
            let foundry = Gun::starter(inner.get("foundry")?.text()?)?;
            let variant = whole(inner.get("variant"), 9)?;
            let sight = whole(inner.get("sight"), 3)?;
            crate::armory::Loadout::new(foundry, variant, sight)?;
            Act::Armory { foundry, variant, sight }
        }
        "wardrobe" => {
            let Value::Object(fields) = inner else { return None };
            let outfit = whole(inner.get("outfit"), LOOK_OPTIONS[6].1 - 1)?;
            let headset = whole(inner.get("headset"), LOOK_OPTIONS[5].1 - 1)?;
            // Outfit 3 is an old save alias for Envoy. Only canonical slots can be selected.
            if fields.len() != 2 || outfit == 3 {
                return None;
            }
            Act::Wardrobe { outfit, headset }
        }
        "wearTitle" => Act::WearTitle { title: whole(Some(inner), 255)? },
        "pledge" => {
            let Value::Object(fields) = inner else { return None };
            if fields.len() != 3 {
                return None;
            }
            Act::Pledge {
                origin: whole(inner.get("origin"), MAX_ORIGIN)?,
                path: whole(inner.get("path"), MAX_PATH)?,
                foundry: whole(inner.get("foundry"), 3)?,
            }
        }
        "history" | "editLook" => {
            let origin = whole(inner.get("origin"), MAX_ORIGIN)?;
            let path = whole(inner.get("path"), MAX_PATH)?;
            if name == "history" { Act::History { origin, path } } else { Act::EditLook { origin, path } }
        }
        "retry" => Act::Retry { flip_damage: flag(Some(inner))? },
        "options" => Act::Options(options(inner)?),
        "title" => Act::Title { save: flag(Some(inner))? },
        _ => return None,
    })
}
