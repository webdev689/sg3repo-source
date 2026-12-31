//! The pilot's file: logic.js's `newFile()` and `normalize(raw)`, every rule of it, and the JSON the reference saves,
//! key for key in its order. `practice`, `drill` and `steel` live on a practice file only, which is never saved.

use crate::haul::{Haul, Supplies};
use crate::json::{Text, Value, Writer};
use crate::maths::clamp;
use crate::refit::Refit;
use crate::tables::{FACTION_KEYS, Gun, LOOK_DEFAULTS, LOOK_OPTIONS, OFFICER, Step};
use alloc::borrow::ToOwned;
use alloc::string::String;
use alloc::vec::Vec;

/// Upper indices shared by input decoding, direct form submissions and save restoration.
pub(crate) const MAX_ORIGIN: u32 = 8;
pub(crate) const MAX_PATH: u32 = 5;
// Match client/src/platform/liveries.ts. Index = color + 12 * pattern, preserving the original 0..=3.
pub(crate) const MAX_LIVERY: u32 = 12 * 4 - 1;
// Match client/src/platform/interiors.ts. Index = colour + 8 * finish, 0 the command room's own.
pub(crate) const MAX_INTERIOR: u32 = 8 * 4 - 1;

/// What the Artillery Strike cost to unlock while it was sold.
pub const ARTILLERY_COST: u64 = 8;

/// The field soldier predates the captain. The crew generator reads this immutable seed,
/// never the commander's look, vessel, or the current encounter's random stream.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Intro {
    pub seed: u32,
    pub vessel: String,
    pub livery: u32,
    /// The coat on the steel inside the vessel.
    pub interior: u32,
    /// The levels of the vessel's modules and the ranks of its ordnance.
    pub refit: Refit,
    /// The four pieces of ordnance brought to a mission, by `ordnance.rs`'s numbers.
    pub brought: [u32; 4],
    pub commander: bool,
    /// Confirmed field kills credited to this recruit.
    pub kills: u32,
    /// Only the interval between opening the intake and committing to a mount.
    pub intake_open: bool,
    /// Impact on each weld, only used once the corresponding checkpoint has opened it.
    pub(crate) cuts: [u32; 2],
    /// The vacant mount, always the variant of the primary currently carried.
    pub rack: Option<u32>,
    /// Only returned kits whose fitting differs from what the wall originally issued.
    pub(crate) rack_fits: Vec<crate::armory::Loadout>,
}

impl Intro {
    pub(crate) fn new(seed: u32) -> Self {
        Self {
            seed,
            vessel: String::new(),
            livery: 0,
            interior: 0,
            refit: Refit::default(),
            brought: crate::ordnance::ISSUED,
            commander: false,
            kills: 0,
            intake_open: false,
            cuts: [crate::maze::breach::CENTRE; 2],
            rack: None,
            rack_fits: Vec::new(),
        }
    }

    fn read(value: &Value, held: Option<crate::armory::Loadout>) -> Option<Self> {
        let seed = unsigned(value.get("seed")?)?;
        let kills = match value.get("kills") {
            Some(count) => unsigned(count)?,
            None => 0,
        };
        let vessel = value.get("vessel")?.text()?;
        if !vessel.is_empty() && !valid_vessel(vessel) {
            return None;
        }
        let livery = crate::events::whole(value.get("livery"), MAX_LIVERY)?;
        let interior = crate::events::coat(value)?.unwrap_or(0);
        let refit = Refit::read(value)?;
        let brought = refit.read_brought(value.get("brought"));
        if vessel.is_empty() && (livery, interior, refit) != (0, 0, Refit::default()) {
            return None;
        }
        let &Value::Bool(commander) = value.get("commander")? else { return None };
        let intake_open = match value.get("intakeOpen") {
            None => false,
            Some(Value::Bool(open)) => *open,
            _ => return None,
        };
        let rack = match value.get("rack") {
            Some(slot) => Some(crate::events::whole(Some(slot), 9)?),
            None => None,
        };
        let vessel = vessel.into();
        let mut cuts = [crate::maze::breach::CENTRE; 2];
        for (code, key) in cuts.iter_mut().zip(["intakeCut", "westCut"]) {
            if let Some(raw) = value.get(key) {
                *code = unsigned(raw)?;
            }
        }
        let rack_fits = Vec::new();
        let mut intro = Self {
            seed,
            vessel,
            livery,
            interior,
            refit,
            brought,
            commander,
            kills,
            intake_open,
            cuts,
            rack,
            rack_fits,
        };
        intro.restore_rack(value.get("rackFits"), held)?;
        Some(intro)
    }

    fn write(&self, out: &mut Writer<'_>) {
        out.open("intro", "{");
        out.whole("seed", self.seed);
        out.text("vessel", &self.vessel);
        out.whole("livery", self.livery);
        if self.interior != 0 {
            out.whole("interior", self.interior);
        }
        self.refit.write(out);
        if self.brought != crate::ordnance::ISSUED {
            out.open("brought", "[");
            for piece in self.brought {
                out.text("", crate::refit::ORDNANCE[piece as usize - 1].id);
            }
            out.close("]");
        }
        out.flag("commander", self.commander);
        if self.kills > 0 {
            out.whole("kills", self.kills);
        }
        if self.intake_open {
            out.flag("intakeOpen", true);
        }
        for (code, key) in self.cuts.into_iter().zip(["intakeCut", "westCut"]) {
            if code != crate::maze::breach::CENTRE {
                out.whole(key, code);
            }
        }
        if let Some(slot) = self.rack {
            out.whole("rack", slot);
        }
        if !self.rack_fits.is_empty() {
            out.open("rackFits", "[");
            for kit in &self.rack_fits {
                out.open("", "{");
                kit.write(out);
                out.close("}");
            }
            out.close("]");
        }
        out.close("}");
    }
}

pub(crate) fn valid_vessel(name: &str) -> bool {
    (3..=20).contains(&name.len())
        && name.as_bytes().first().is_some_and(u8::is_ascii_alphanumeric)
        && name.as_bytes().last().is_some_and(u8::is_ascii_alphanumeric)
        && !name.contains("  ")
        && name.bytes().all(|byte| byte.is_ascii_alphanumeric() || b" -'".contains(&byte))
}

/// A pilot's version 3 file. The permanent pledge belongs to the commander and
/// is independent of the field soldier's weapon or the vessel's paint.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Profile {
    /// Hale has been carried to shelter and the shared Search checkpoint is now clear.
    pub rescue_done: bool,
    pub seen_vault: bool,
    pub alias: String,
    pub intro: Option<Intro>,
    /// Service recorded for the deployed soldier. Older files start at Recruit.
    pub soldier_service_points: u32,
    /// Each part of the look, in `LOOK_OPTIONS`'s order.
    pub look: [u32; 7],
    pub origin: u32,
    pub path: u32,
    /// A foundry from `FACTION_KEYS`, or none until confirmation.
    pub pledge: Option<Gun>,
    pub starter: Option<Gun>,
    pub armory: Option<crate::armory::Loadout>,
    pub planet: String,
    /// The checkpoint a load resumes at.
    pub save: Step,
    pub cleared: bool,
    pub practice: bool,
    pub drill: bool,
    /// The drill's hand: only a drill's file has one.
    pub steel: Option<bool>,
    /// The frags carried into the vault, set on entering it.
    pub vault_frags: Option<u32>,
    /// The intro relay's pack, kept only across checkpoints in the wreck and yard.
    pub boost_pack: bool,
    /// What the commander bought to wear besides what they start with: headwear, then outfits, as the look's last two
    /// parts index them, a bit each.
    pub bought: [u32; 2],
    /// The title the commander chose to wear, by its number, 0 for none.
    pub title: u32,
    /// What every soldier of theirs goes down with. The room that runs a mission says it of a commander's crew.
    pub supplies: Supplies,
    /// Personal equipment and supplies, kept separate until extraction.
    pub haul: Haul,
}

impl Profile {
    /// `newFile()`.
    #[must_use]
    pub fn new_file() -> Self {
        Self {
            rescue_done: false,
            seen_vault: false,
            alias: String::new(),
            intro: None,
            soldier_service_points: 0,
            look: LOOK_DEFAULTS,
            origin: 0,
            path: 0,
            pledge: None,
            starter: None,
            armory: None,
            planet: "Raum".to_owned(),
            save: crate::steps::NEW_FILE,
            cleared: false,
            practice: false,
            drill: false,
            steel: None,
            vault_frags: None,
            boost_pack: false,
            bought: [0; 2],
            title: 0,
            supplies: Supplies::default(),
            haul: Haul::default(),
        }
    }

    /// The Medpatches in the field pack of the grade a mission issues.
    pub(crate) fn patches(&mut self) -> &mut u32 {
        &mut self.haul.field.medkit[self.supplies.patch as usize]
    }

    /// Recruits wear the unmarked field kit throughout the wreck, including on legacy survey saves.
    pub(crate) fn recruit_kit(&mut self) {
        self.look[5..].copy_from_slice(&LOOK_DEFAULTS[5..]);
    }

    /// Whether they have this headwear: no hat, or one they bought.
    pub(crate) fn has_headwear(&self, piece: u32) -> bool {
        piece == 0 || (self.bought[0] >> piece) & 1 == 1
    }

    /// Whether they have this outfit: the one they start in, or one they bought.
    pub(crate) fn has_outfit(&self, piece: u32) -> bool {
        piece == self.uniform() || (self.bought[1] >> piece) & 1 == 1
    }

    /// The outfit they start in: the soldier's, then the officer's once the ring takes them aboard.
    fn uniform(&self) -> u32 {
        if self.intro.is_some() && crate::steps::officer(self.save) { OFFICER } else { LOOK_DEFAULTS[6] }
    }

    /// The file as JSON, as `JSON.stringify` writes the reference's object: its keys in the order they were made.
    #[must_use]
    pub fn json(&self) -> String {
        let mut text = Text::default();
        self.write(&mut Writer::new(&mut text), "");
        text.0
    }

    /// `normalize(file)` of this file, as the shell keeps the file it saves.
    #[must_use]
    pub fn normalized(&self) -> Option<Self> {
        crate::json::parse(&self.json()).and_then(|raw| normalize(&raw))
    }

    /// Writes the file as an object under `key`.
    pub fn write(&self, out: &mut Writer<'_>, key: &str) {
        self.write_worn(out, key, self.boost_pack);
    }

    /// A live snapshot shows the soldier's current pack. Only the intro carries one in the save.
    pub(crate) fn write_worn(&self, out: &mut Writer<'_>, key: &str, boost: bool) {
        out.open(key, "{");
        out.whole("version", 3);
        out.flag("seenVault", self.seen_vault);
        out.text("alias", &self.alias);
        if let Some(intro) = &self.intro {
            intro.write(out);
        }
        out.open("look", "{");
        for ((name, _), value) in LOOK_OPTIONS.iter().zip(self.look) {
            out.whole(name, value);
        }
        out.close("}");
        out.whole("origin", self.origin);
        out.whole("path", self.path);
        out.text("starter", self.starter.map_or("", Gun::name));
        if let Some(kit) = self.armory {
            out.open("armory", "{");
            kit.write(out);
            out.close("}");
        }
        if let Some(foundry) = self.pledge {
            out.text("pledge", foundry.name());
        } else {
            out.null("pledge");
        }
        out.text("planet", &self.planet);
        out.text("save", self.save.name());
        out.flag("cleared", self.cleared);
        if self.practice {
            out.flag("practice", true);
        }
        if self.drill {
            out.flag("drill", true);
        }
        if let Some(steel) = self.steel {
            out.flag("steel", steel);
        }
        if self.rescue_done {
            out.flag("rescueDone", true);
        }
        if boost {
            out.flag("boostPack", true);
        }
        if self.bought != [0; 2] {
            out.open("wardrobe", "{");
            for ((name, _), pieces) in LOOK_OPTIONS[5..].iter().zip(self.bought) {
                out.whole(name, pieces);
            }
            out.close("}");
        }
        if self.title != 0 {
            out.whole("title", self.title);
        }
        if let Some(frags) = self.vault_frags {
            out.whole("vaultFrags", frags);
        }
        if self.soldier_service_points != 0 {
            out.whole("soldierServicePoints", self.soldier_service_points);
        }
        self.supplies.write(out);
        self.haul.write(out);
        out.close("}");
    }
}

/// `alias.match(/^[A-Za-z0-9_-]{3,18}$/)`.
#[must_use]
pub fn valid_alias(alias: &str) -> bool {
    (3..=18).contains(&alias.len()) && alias.bytes().all(|byte| byte.is_ascii_alphanumeric() || b"_-".contains(&byte))
}

/// `/^[a-z0-9 -]{1,26}$/i`.
fn valid_planet(planet: &str) -> bool {
    (1..=26).contains(&planet.len()) && planet.bytes().all(|byte| byte.is_ascii_alphanumeric() || b" -".contains(&byte))
}

/// `normalize(raw)`: the file a save holds, or `None` when it is no file of this version, its alias is not one, or
/// its checkpoint is unknown. Every other field is kept within its bounds, as the reference keeps it.
#[must_use]
pub fn normalize(raw: &Value) -> Option<Profile> {
    let alias = raw.get("alias").and_then(Value::text).filter(|alias| valid_alias(alias))?;
    let save = raw.get("save").and_then(Value::text).and_then(crate::steps::saved_at)?;
    if raw.get("version").and_then(Value::number) != Some(3.0) {
        return None;
    }
    let mut file = Profile::new_file();
    alias.clone_into(&mut file.alias);
    file.soldier_service_points = raw.get("soldierServicePoints").and_then(unsigned).unwrap_or(0);
    file.origin = bounded(raw.get("origin"), MAX_ORIGIN);
    file.path = bounded(raw.get("path"), MAX_PATH);
    for ((name, count), value) in LOOK_OPTIONS.iter().zip(&mut file.look) {
        *value = bounded(raw.get("look").and_then(|look| look.get(name)), count - 1);
    }
    if let Some(planet) = raw.get("planet").and_then(Value::text).filter(|planet| valid_planet(planet)) {
        planet.clone_into(&mut file.planet);
    }
    file.starter = raw.get("starter").and_then(Value::text).and_then(Gun::starter);
    file.armory = raw.get("armory").and_then(|raw| crate::armory::Loadout::read(raw, file.starter));
    file.rescue_done = raw.get("rescueDone") == Some(&Value::Bool(true));
    file.vault_frags = raw
        .get("vaultFrags")
        .and_then(Value::number)
        .filter(|frags| is_integer(*frags))
        .map(|frags| whole(clamp(frags, 0.0, 2.0)));
    file.seen_vault = raw.get("seenVault") == Some(&Value::Bool(true));
    file.cleared = raw.get("cleared") == Some(&Value::Bool(true));
    if let Some(value) = raw.get("intro") {
        file.intro = Some(Intro::read(value, file.armory)?);
    }
    file.save = crate::steps::resume_file(save, &file)?;
    // Older profiles carried the relay pack all the way into orbit.
    file.boost_pack = crate::steps::in_field(file.save) && raw.get("boostPack") == Some(&Value::Bool(true));
    for ((name, count), pieces) in LOOK_OPTIONS[5..].iter().zip(&mut file.bought) {
        let kept = raw.get("wardrobe").and_then(|wardrobe| wardrobe.get(name)).and_then(unsigned);
        *pieces = kept.unwrap_or(0) & ((1 << count) - 1);
    }
    file.title = bounded(raw.get("title"), 255);
    // A file from when every piece was free may name one its commander does not have.
    if !file.has_headwear(file.look[5]) {
        file.look[5] = 0;
    }
    // Old commanders used two positions for Envoy. Migrate the receipt as well as the look.
    // Never clamp a faction uniform or malformed look to the last purchasable coat.
    if file.bought[1] & (1 << 3) != 0 {
        file.bought[1] = (file.bought[1] & !(1 << 3)) | (1 << 2);
    }
    file.look[6] = match raw.get("look").and_then(|look| look.get("outfit")).and_then(unsigned) {
        Some(3) => 2,
        Some(id) if id < LOOK_OPTIONS[6].1 => id,
        _ => file.uniform(),
    };
    if !file.has_outfit(file.look[6]) {
        file.look[6] = file.uniform();
    }
    // Only a confirmed, extracted commander can carry a pledge. Old saves
    // have null or no key and can register once from orbit. A damaged mark
    // cannot silently unlock another choice.
    if file.cleared {
        file.pledge = match raw.get("pledge") {
            None | Some(Value::Null) => None,
            Some(value) => Some(Gun::starter(value.text()?)?),
        };
    }
    file.supplies = raw.get("supplies").map_or_else(Supplies::default, Supplies::read);
    if let Some(haul) = raw.get("haul") {
        file.haul = Haul::read(haul, crate::steps::in_field(file.save));
    }
    // The Artillery Strike is issued now. A file that names its first rank paid to unlock it, and has that back.
    if raw.get("intro").and_then(|intro| crate::refit::bought(intro, "artillery")) == Some(1) {
        let alloy = &mut file.haul.bank.alloy;
        *alloy = (*alloy + ARTILLERY_COST).min(crate::haul::MAX_BALANCE);
    }
    Some(file)
}

/// `Number.isInteger`.
fn is_integer(number: f64) -> bool {
    number.is_finite() && libm::trunc(number) == number
}

pub(crate) fn unsigned(raw: &Value) -> Option<u32> {
    let n = raw.number()?;
    ((0.0..=f64::from(u32::MAX)).contains(&n) && is_integer(n)).then(|| whole(n))
}

/// A whole number from 0 up, as the bounds above leave it.
fn whole(number: f64) -> u32 {
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss, reason = "callers bound whole numbers to u32")]
    let value = number as u32;
    value
}

/// `Math.trunc(clamp(+raw || 0, 0, top))`.
fn bounded(raw: Option<&Value>, top: u32) -> u32 {
    let number = raw.map_or(f64::NAN, to_number);
    let number = if number.is_nan() || number == 0.0 { 0.0 } else { number };
    whole(libm::trunc(clamp(number, 0.0, f64::from(top))))
}

/// JavaScript's unary `+` on a value `JSON.parse` made: an array reads as its items joined with commas.
fn to_number(value: &Value) -> f64 {
    match value {
        Value::Null => 0.0,
        Value::Bool(flag) => f64::from(u8::from(*flag)),
        Value::Number(number) => *number,
        Value::Text(text) => text_number(text),
        Value::Object(_) => f64::NAN,
        Value::Array(items) => match items.as_slice() {
            [] | [Value::Null] => 0.0,
            // A number's text reads back as the number, but -0 is written "0".
            [Value::Number(number)] => number + 0.0,
            [only @ (Value::Text(_) | Value::Array(_))] => to_number(only),
            _ => f64::NAN,
        },
    }
}

/// JavaScript's whitespace and line ends, which a number's text may stand between.
fn blank(ch: char) -> bool {
    matches!(
        ch,
        '\t' | '\n' | '\u{b}' | '\u{c}' | '\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'
            ..='\u{200a}' | '\u{2028}' | '\u{2029}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}'
    )
}

/// JavaScript's `StringToNumber`: blank is 0; a decimal with an optional sign, `Infinity`, or a whole number in hex,
/// octal or binary; anything else is NaN.
fn text_number(text: &str) -> f64 {
    let text = text.trim_matches(blank);
    if text.is_empty() {
        return 0.0;
    }
    let radix = match text.get(..2) {
        Some("0x" | "0X") => 16,
        Some("0o" | "0O") => 8,
        Some("0b" | "0B") => 2,
        _ => 10,
    };
    if radix != 10 {
        // shortcut: past 2^53 the sum rounds at each digit, not once; every number the game reads is far smaller.
        let digits = &text[2..];
        let mut number = 0.0;
        for ch in digits.chars() {
            let Some(digit) = ch.to_digit(radix) else { return f64::NAN };
            number = number * f64::from(radix) + f64::from(digit);
        }
        return if digits.is_empty() { f64::NAN } else { number };
    }
    let unsigned = text.strip_prefix(['+', '-']).unwrap_or(text);
    if unsigned == "Infinity" {
        return if text.starts_with('-') { f64::NEG_INFINITY } else { f64::INFINITY };
    }
    let (mantissa, exponent) = unsigned.split_once(['e', 'E']).unwrap_or((unsigned, "0"));
    let (whole, fraction) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    let digits = |part: &str| part.bytes().all(|byte| byte.is_ascii_digit());
    let exponent_digits = exponent.strip_prefix(['+', '-']).unwrap_or(exponent);
    let decimal = digits(whole)
        && digits(fraction)
        && !(whole.is_empty() && fraction.is_empty())
        && !exponent_digits.is_empty()
        && digits(exponent_digits);
    if !decimal {
        return f64::NAN;
    }
    // Rust reads a decimal to the nearest double, as JavaScript does, once it has a digit either side of the point.
    let written = [
        if whole.is_empty() { "0" } else { whole },
        ".",
        if fraction.is_empty() { "0" } else { fraction },
        "e",
        exponent,
    ]
    .concat();
    let magnitude: f64 = written.parse().unwrap_or(f64::NAN);
    if text.starts_with('-') { -magnitude } else { magnitude }
}

/// The starter `history` would issue for a path, if the path names one: `factionKeys[path - 1]`.
#[must_use]
pub fn path_starter(path: u32) -> Option<Gun> {
    path.checked_sub(1).and_then(|index| FACTION_KEYS.get(index as usize).copied())
}

#[cfg(test)]
#[path = "profile_tests.rs"]
mod tests;
