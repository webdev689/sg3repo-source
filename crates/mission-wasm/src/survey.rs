//! The Operations survey's private run. A moving local ground packet keeps its footprint independent of planet size.
use mission::land::Land;
use mission::{Held, Run};
use std::cell::RefCell;

thread_local! {
    static WALK: RefCell<Option<Box<Run>>> = const { RefCell::new(None) };
}

/// Replace the terrain without interrupting a traversal or a turn. A new view starts a fresh run.
///
/// # Safety
/// The address and length must name bytes from reserve that are not changed during this call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn survey_ground(address: *const u8, length: usize, start: u32, x: f64, z: f64) -> u32 {
    // SAFETY: the caller's promise is door::bytes_at's.
    let Some(land) = Land::read(unsafe { door::bytes_at(address, length) }) else { return 0 };
    if !x.is_finite() || !z.is_finite() {
        return 0;
    }
    WALK.with(|cell| {
        let mut run = cell.borrow_mut();
        if let Some(walk) = run.as_deref_mut().filter(|_| start == 0) {
            walk.stand_on(land);
        } else {
            *run = Some(Box::new(Run::survey(land, x, z)));
        }
    });
    1
}

#[unsafe(no_mangle)]
pub extern "C" fn survey_panther(x: f64, z: f64, yaw: f64) -> u32 {
    let finite = [x, z, yaw].into_iter().all(f64::is_finite);
    u32::from(
        finite && WALK.with(|cell| cell.borrow_mut().as_deref_mut().is_some_and(|run| run.survey_panther(x, z, yaw))),
    )
}

#[unsafe(no_mangle)]
pub extern "C" fn survey_motion(x: f64, z: f64, yaw: f64, pitch: f64, buttons: u32, ticks: u32) -> u64 {
    if ![x, z, yaw, pitch].into_iter().all(f64::is_finite) {
        return 0;
    }
    WALK.with(|cell| {
        let mut run = cell.borrow_mut();
        let Some(walk) = run.as_deref_mut() else { return 0 };
        let held = Held {
            x: x.clamp(-1., 1.),
            z: z.clamp(-1., 1.),
            sprint: buttons & 16 != 0,
            brake: buttons & 32 != 0,
            aim: buttons & 64 != 0,
            ..Held::default()
        };
        walk.survey_motion(&held, [yaw, pitch], buttons, ticks);
        door::hand_over(walk.survey_view().into_bytes())
    })
}
