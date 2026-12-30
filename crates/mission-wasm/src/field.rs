//! Optional exports for the Operations environment survey. Never change the
//! active campaign Run. Instantiate one module per independently owned region.
use mission::destruction::field::{Action, Field, Kind};
use std::cell::RefCell;
thread_local! { static AREA: RefCell<Field> = RefCell::new(Field::default()); }

#[unsafe(no_mangle)]
pub extern "C" fn field_clear() {
    AREA.with(|area| *area.borrow_mut() = Field::default());
}
#[unsafe(no_mangle)]
pub extern "C" fn field_part(x: f64, y: f64, z: f64, width: f64, height: f64, depth: f64, yaw: f64, kind: u32) -> u32 {
    let (kind, stair) = match kind {
        0 => (Kind::Shell, 0),
        1 => (Kind::Bay, 0),
        2 => (Kind::Rail, 0),
        4 => (Kind::Shell, 1),
        5 => (Kind::Shell, -1),
        8 => (Kind::Deck, 0),
        10 => (Kind::Overpass, 0),
        _ => return 0,
    };
    AREA.with(|area| u32::from(area.borrow_mut().shape([x, y, z], [width, height, depth], yaw, kind, stair)))
}
#[unsafe(no_mangle)]
pub extern "C" fn field_blocked(x: f64, y: f64, z: f64, radius: f64, height: f64) -> u32 {
    AREA.with(|area| u32::from(area.borrow().blocked([x, y, z], radius, height)))
}
#[unsafe(no_mangle)]
pub extern "C" fn field_fire(
    x: f64,
    y: f64,
    z: f64,
    dx: f64,
    dy: f64,
    dz: f64,
    limit: f64,
    action: u32,
    at: f64,
    soil: u32,
) -> u32 {
    let action = match action {
        0 => Action::Shot,
        1 => Action::Blast,
        2 => Action::Ram,
        _ => return 0,
    };
    AREA.with(|area| u32::from(area.borrow_mut().fire([x, y, z], [dx, dy, dz], limit, action, at, soil != 0)))
}
#[unsafe(no_mangle)]
pub extern "C" fn field_state() -> u64 {
    AREA.with(|area| door::hand_over(area.borrow().state().into_bytes()))
}

/// A survey tap may mark an unbreakable shell without changing the simulated field.
#[unsafe(no_mangle)]
pub extern "C" fn field_contact(x: f64, y: f64, z: f64, dx: f64, dy: f64, dz: f64, limit: f64) -> f64 {
    let dir = [dx, dy, dz];
    if !(0.001..=2500.).contains(&limit)
        || ![x, y, z, dx, dy, dz].into_iter().all(f64::is_finite)
        || (dx * dx + dy * dy + dz * dz - 1.).abs() > 0.0001
    {
        return -1.;
    }
    AREA.with(|area| area.borrow().nearest([x, y, z], dir, limit).map_or(-1., |(_, distance)| distance))
}
