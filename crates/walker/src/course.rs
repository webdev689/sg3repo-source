//! The testground's course, north of where a body starts on an open field: steps to walk up, a wall to vault, a block
//! to mantle onto, one too high to mantle, and a row of crates. Its heights are set by the walker's reach: a step
//! under the walker's step, a vault under its vault's height and depth, a mantle within its reach from the ground, and
//! the high block past what a jump's reach catches. The room steps every body on it, and `cargo xtask schema` writes
//! it out for the page, which draws it and predicts on it.

use crate::blocks::Block;
use crate::body::{Body, standing};

/// Where a body starts, metres, facing north toward the course.
pub const START: Body = standing(0.0, 8.0, 0.0, 0.0);

/// A block standing on the ground: its footprint's west, north, east and south edges, and its top.
const fn block(min_x: f64, min_y: f64, max_x: f64, max_y: f64, top: f64) -> Block {
    Block { min_x, min_y, max_x, max_y, top, bottom: 0.0 }
}

/// The course's blocks, west to east.
pub const COURSE: [Block; 10] = [
    // Steps up, each a quarter of a metre higher than the last.
    block(-12.0, 0.0, -9.0, 2.0, 0.25),
    block(-12.0, -2.0, -9.0, 0.0, 0.5),
    block(-12.0, -4.0, -9.0, -2.0, 0.75),
    // A thin wall, waist high, to vault.
    block(-7.0, -1.3, -4.0, -1.0, 1.0),
    // A block, chest high, to mantle onto.
    block(-2.0, -3.0, 0.0, -1.0, 1.4),
    // A block too high to mantle.
    block(2.0, -3.0, 4.0, -1.0, 2.6),
    // A row of crates, a metre each way and a metre apart.
    block(6.0, -2.0, 7.0, -1.0, 1.0),
    block(8.0, -2.0, 9.0, -1.0, 1.0),
    block(10.0, -2.0, 11.0, -1.0, 1.0),
    block(12.0, -2.0, 13.0, -1.0, 1.0),
];
