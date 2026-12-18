//! The Bulwark's v3.3 sprite as the rules read it, `hostiles/player.js`'s `pointsAt` and `contactsAt`: which cell of
//! its two pages an action shows at an age and a damage mask, that cell's three organ sites and its two middle hooks.
//! The cells are `tools/stargrim/bulwark-poses.tsv`, which `check_enemies.py` holds to the package, read at build
//! time, so the table and the rules cannot part.

use crate::tables::POINTS;

/// The table: a header, then a row a cell of `page, index0, mask, clip, frame0, left_xy, right_xy, core_xy,
/// left_hook_xywr, right_hook_xywr`.
const TABLE: &[u8] = include_bytes!("../../../tools/stargrim/bulwark-poses.tsv");

/// A cell's size on its page, pixels.
pub const CELL: [f64; 2] = [208.0, 172.0];

/// A cell of the two pages: its organs' centres (the screen-left shoulder, the screen-right one, the chest) and its
/// two middle hooks (`contactsAt` rows 5 and 8), pixels from the top left.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Cell {
    pub sites: [[f64; 2]; 3],
    pub hooks: [[f64; 2]; 2],
}

/// Every cell, by page (`bulwark`, then `bulwark-open`) and its index there.
pub static CELLS: [[Cell; 396]; 2] = cells();

/// A clip each variant has, in the order its cells lie on its page: its name, frames, length and whether it loops.
const CLIPS: [(&str, usize, f64, bool); 6] = [
    ("idle", 44, 2.2, true),
    ("walk", 32, 1.6, true),
    ("windup", 16, 0.8, false),
    ("attack", 25, 1.22, false),
    ("hit", 7, 0.28, false),
    ("rage", 32, 1.6, false),
];
/// The cells a variant holds; two variants share a page, then its ending.
const VARIANT: usize = 156;
/// The two endings, `death` on the first page and `deathR` on the second, after both variants: frames and length.
const ENDING: (usize, f64) = (84, 4.2);

/// The number at `at`, as JavaScript reads the decimal, and the place of the byte that ends it.
const fn number(start: usize) -> (f64, usize) {
    let negative = TABLE[start] == b'-';
    let mut at = if negative { start + 1 } else { start };
    let (mut whole, mut scale, mut point) = (0_u64, 1.0, false);
    while at < TABLE.len() {
        let byte = TABLE[at];
        if byte == b'.' {
            point = true;
        } else if byte.is_ascii_digit() {
            whole = whole * 10 + (byte - b'0') as u64;
            if point {
                scale *= 10.0;
            }
        } else {
            break;
        }
        at += 1;
    }
    // Both are exact, so the quotient is the decimal's nearest double, as parsing it is.
    #[allow(clippy::cast_precision_loss, reason = "the table's numbers have at most six digits")]
    let value = whole as f64 / scale;
    (if negative { -value } else { value }, at)
}

/// The place after the tab that ends the field at `at`.
const fn skip(start: usize) -> usize {
    let mut at = start;
    while TABLE[at] != b'\t' {
        at += 1;
    }
    at + 1
}

const fn cells() -> [[Cell; 396]; 2] {
    let mut cells = [[Cell { sites: [[f64::NAN; 2]; 3], hooks: [[f64::NAN; 2]; 2] }; 396]; 2];
    let mut at = 0;
    while TABLE[at] != b'\n' {
        at += 1;
    }
    at += 1;
    while at < TABLE.len() {
        let page = if TABLE[at + 7] == b'-' { 1 } else { 0 };
        let (index, end) = number(skip(at));
        at = skip(skip(skip(end + 1)));
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss, reason = "a cell's index, under 396")]
        let cell = &mut cells[page][index as usize];
        // Six numbers of sites, then each hook's x, y, weight and radius, of which the rules read x and y.
        let mut k = 0;
        while k < 14 {
            let (value, end) = number(at);
            if k < 6 {
                cell.sites[k / 2][k % 2] = value;
            } else if k < 8 || k >= 10 && k < 12 {
                cell.hooks[(k - 6) / 4][k % 2] = value;
            }
            at = end + 1;
            k += 1;
        }
    }
    cells
}

/// `locate('bulwark', action, age, mask)`: the page and cell the action shows `age` seconds in. An ending ignores
/// the mask; any other action shows the variant of the mask's shoulders, idling where it has no such clip.
#[must_use]
pub fn locate(action: &str, age: f64, mask: u32) -> (usize, usize) {
    let (page, base, count, duration, looped) = match action {
        "death" => (0, 2 * VARIANT, ENDING.0, ENDING.1, false),
        "deathR" => (1, 2 * VARIANT, ENDING.0, ENDING.1, false),
        _ => {
            let at = CLIPS.iter().position(|clip| clip.0 == action).unwrap_or(0);
            let offset: usize = CLIPS[..at].iter().map(|clip| clip.1).sum();
            let (_, count, duration, looped) = CLIPS[at];
            ((mask as usize & 3) >> 1, (mask as usize & 1) * VARIANT + offset, count, duration, looped)
        }
    };
    // `Math.max(0, age || 0)`: NaN and anything under zero sample the first frame.
    let age = if age > 0.0 { age } else { 0.0 };
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss, clippy::cast_precision_loss, reason = "a frame")]
    let sample = libm::floor(age * count as f64 / duration + 1e-9) as usize;
    (page, base + if looped { sample % count } else { sample.min(count - 1) })
}

/// `Hostiles.pointsAt(action, age, mask)`: each organ's horizontal fraction from the left edge, vertical fraction
/// from the lower edge and radius as a fraction of height, in the cell the sprite shows.
#[must_use]
pub fn points_at(action: &str, age: f64, mask: u32) -> [[f64; 3]; 3] {
    let (page, index) = locate(action, age, mask);
    let sites = CELLS[page][index].sites;
    core::array::from_fn(|k| [sites[k][0] / CELL[0], 1.0 - sites[k][1] / CELL[1], POINTS[k][2]])
}

/// The middle hooks of `Hostiles.contactsAt(action, age, mask)`, rows 5 and 8: where each hand's central claw is,
/// pixels from the cell's top left.
#[must_use]
pub fn hooks_at(action: &str, age: f64, mask: u32) -> [[f64; 2]; 2] {
    let (page, index) = locate(action, age, mask);
    CELLS[page][index].hooks
}
