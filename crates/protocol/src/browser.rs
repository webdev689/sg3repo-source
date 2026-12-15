//! A browser's side of the messages, in Rust: what a page writes to its room and reads back, as the TypeScript does
//! it, so tests in Rust speak to a room as a page does.

use crate::wire::from_room::{self, FROM_ROOM_IDENTIFIER, root_as_from_room};
use crate::wire::to_room::{
    self, Dress, DressArgs, Hello, HelloArgs, Inputs, InputsArgs, ToRoom, ToRoomArgs, ToRoomBody, finish_to_room_buffer,
};
use combat::layout::{
    ARMS_ASKED, ARMS_CLOCK, ARMS_DRAWING, ARMS_FED, ARMS_FLOATS, ARMS_FRAME, ARMS_HAND, ARMS_HOLDING, ARMS_KEPT,
    ARMS_LAST, ARMS_LEFT, ARMS_MOVED, ARMS_MOVING, ARMS_PITCH, ARMS_RAISED, ARMS_RESTED, ARMS_RIFLE, ARMS_SPENT,
    ARMS_SWINGING, ARMS_SWINGS, ARMS_SWUNG, ARMS_WANTED, ARMS_WAY, ARMS_YAW,
};
use flatbuffers::{FlatBufferBuilder, UnionWIPOffset, WIPOffset};
use flight::layout::{CRAFT_FLOATS, HITS_AT, WORLD_FLOATS};
use room::{Changes, PlayerId, Sent};
use to_room::{Buttons, ShipButtons};
use walker::{Mode, Over};

/// A welcome, as read.
#[derive(Debug, PartialEq, Eq)]
pub struct Welcome {
    pub protocol: u32,
    pub player: PlayerId,
    pub tick_hz: u32,
    pub snapshot_every: u32,
}

/// A message from a room, as read.
#[derive(Debug, PartialEq)]
pub enum FromRoom {
    Welcome(Welcome),
    Snapshot(room::Snapshot),
}

/// The handshake: the protocol the page was built with, its ticket to join the room and whether it joins flying.
#[must_use]
pub fn hello_bytes(protocol: u32, ticket: &str, flies: bool) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let ticket = Some(builder.create_string(ticket));
    let hello = Hello::create(&mut builder, &HelloArgs { protocol, ticket, flies }).as_union_value();
    finished(builder, ToRoomBody::Hello, hello)
}

/// Inputs, oldest first.
#[must_use]
pub fn inputs_bytes(inputs: &[room::Input]) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let walking = inputs.iter().filter_map(|input| match input.controls {
        room::Held::Walk(controls) => Some((input, controls)),
        room::Held::Fly(_) => None,
    });
    let flying = inputs.iter().filter_map(|input| match input.controls {
        room::Held::Fly(controls) => Some((input, controls)),
        room::Held::Walk(_) => None,
    });
    let ships: Vec<to_room::ShipInput> = flying
        .map(|(input, held)| {
            let buttons = [
                (held.boost, ShipButtons::Boost),
                (held.gear, ShipButtons::Gear),
                (held.blaster, ShipButtons::Blaster),
                (held.missile, ShipButtons::Missile),
                (held.phaser, ShipButtons::Phaser),
            ];
            let buttons =
                buttons.into_iter().filter(|(on, _)| *on).fold(ShipButtons::empty(), |all, (_, bit)| all | bit);
            let (forward, strafe, lift, yaw, pitch, roll) =
                (held.forward, held.strafe, held.lift, held.yaw, held.pitch, held.roll);
            let controls = to_room::ShipControls::new(forward, strafe, lift, yaw, pitch, roll, buttons);
            to_room::ShipInput::new(input.sequence, input.seen, &controls)
        })
        .collect();
    let wire: Vec<to_room::Input> = walking
        .map(|(input, controls)| {
            let (held, arms) = (&controls.walker, &controls.arms);
            let buttons = [
                (arms.swing.pressed, Buttons::SwingPressed),
                (arms.swing.held, Buttons::SwingHeld),
                (arms.fire.pressed, Buttons::FirePressed),
                (arms.fire.held, Buttons::FireHeld),
                (arms.aim, Buttons::Aim),
                (arms.reload, Buttons::Reload),
            ];
            let buttons = buttons.into_iter().filter(|(on, _)| *on).fold(Buttons::empty(), |all, (_, bit)| all | bit);
            let (ask, forward, sideways, yaw) = (arms.ask.number(), held.forward, held.sideways, held.yaw);
            let (run, crouch, jump) = (held.run, held.crouch, held.jump);
            let controls = to_room::Controls::new(forward, sideways, yaw, arms.pitch, run, crouch, jump, ask, buttons);
            to_room::Input::new(input.sequence, input.seen, &controls)
        })
        .collect();
    // A page sends one kind, so the other's vector is left out rather than sent empty.
    let inputs = (!wire.is_empty() || ships.is_empty()).then(|| builder.create_vector(&wire));
    let ships = (!ships.is_empty()).then(|| builder.create_vector(&ships));
    let args = InputsArgs { inputs, ships };
    let built = Inputs::create(&mut builder, &args).as_union_value();
    finished(builder, ToRoomBody::Inputs, built)
}

/// What the player wears, as the page writes it.
#[must_use]
pub fn dress_bytes(dress: &str) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let dress = Some(builder.create_string(dress));
    let built = Dress::create(&mut builder, &DressArgs { dress }).as_union_value();
    finished(builder, ToRoomBody::Dress, built)
}

fn finished(mut builder: FlatBufferBuilder, body_type: ToRoomBody, body: WIPOffset<UnionWIPOffset>) -> Vec<u8> {
    let message = ToRoom::create(&mut builder, &ToRoomArgs { body_type, body: Some(body) });
    finish_to_room_buffer(&mut builder, message);
    builder.finished_data().to_vec()
}

/// A fighter as it crossed; `None` when it is none: its body's or its arms'.
fn fighter_of(fighter: &from_room::Fighter) -> Option<combat::Fighter> {
    Some(combat::Fighter { body: body_of(fighter.body())?, arms: arms_of(fighter.arms())? })
}

/// Arms as they crossed, read as combat reads its numbers; `None` when one is no number its place can be.
fn arms_of(arms: &from_room::Arms) -> Option<combat::Arms> {
    let mut floats = [0.0; ARMS_FLOATS];
    for (at, number) in [
        (ARMS_WANTED, arms.wanted()),
        (ARMS_LAST, arms.last()),
        (ARMS_HAND, arms.hand()),
        (ARMS_MOVING, arms.moving()),
        (ARMS_MOVED, arms.moved()),
        (ARMS_KEPT, arms.kept()),
        (ARMS_WAY, arms.way()),
        (ARMS_SWUNG, arms.swung()),
        (ARMS_RESTED, arms.rested()),
        (ARMS_RIFLE, arms.rifle()),
        (ARMS_FRAME, arms.frame()),
        (ARMS_FED, arms.fed()),
        (ARMS_LEFT, arms.left()),
        (ARMS_SPENT, arms.spent()),
        (ARMS_RAISED, arms.raised()),
        (ARMS_DRAWING, u8::from(arms.drawing())),
        (ARMS_SWINGING, u8::from(arms.swinging())),
        (ARMS_ASKED, u8::from(arms.asked())),
        (ARMS_HOLDING, u8::from(arms.holding())),
    ] {
        floats[at] = f64::from(number);
    }
    (floats[ARMS_SWINGS], floats[ARMS_CLOCK]) = (f64::from(arms.swings()), f64::from(arms.clock()));
    (floats[ARMS_YAW], floats[ARMS_PITCH]) = (arms.yaw(), arms.pitch());
    combat::Arms::from_floats(&floats)
}

/// A body as it crossed; `None` when it is none: its mode none of the walker's, or a number of it not finite.
fn body_of(body: &from_room::Body) -> Option<walker::Body> {
    let mode = Mode::ALL.into_iter().find(|mode| *mode as u8 == body.mode())?;
    let over = Over {
        from: [body.from_x(), body.from_y(), body.from_z()],
        to: [body.to_x(), body.to_y(), body.to_z()],
        lip: body.lip(),
        elapsed: body.elapsed(),
        ticks: body.ticks(),
    };
    let read = walker::Body {
        x: body.x(),
        y: body.y(),
        z: body.z(),
        vx: body.vx(),
        vy: body.vy(),
        vz: body.vz(),
        facing: body.facing(),
        mode,
        crouched: body.crouched(),
        settled: body.settled(),
        over,
    };
    read.is_finite().then_some(read)
}

/// The numbers that changed in `count` of them, as many as the bits set and none past the last, each finite.
fn changes(changed: &[u8], numbers: Vec<f64>, count: usize) -> Option<Changes> {
    if changed.len() != count.div_ceil(8) {
        return None;
    }
    let set: u32 = changed.iter().map(|byte| byte.count_ones()).sum();
    let past = changed.last().is_some_and(|last| u32::from(*last) >> (count - 8 * (changed.len() - 1)) != 0);
    let fits = usize::try_from(set).ok() == Some(numbers.len()) && !past;
    (fits && numbers.iter().all(|number| number.is_finite())).then(|| Changes { changed: changed.to_vec(), numbers })
}

/// Reads a room's message; `None` when it is not one this page reads, or holds a fighter that is none.
#[must_use]
pub fn read_from_room(bytes: &[u8]) -> Option<FromRoom> {
    if bytes.get(4..8) != Some(FROM_ROOM_IDENTIFIER.as_bytes()) {
        return None;
    }
    let message = root_as_from_room(bytes).ok()?;
    if let Some(welcome) = message.body_as_welcome() {
        return Some(FromRoom::Welcome(Welcome {
            protocol: welcome.protocol(),
            player: welcome.player(),
            tick_hz: welcome.tick_hz(),
            snapshot_every: welcome.snapshot_every(),
        }));
    }
    let snapshot = message.body_as_snapshot()?;
    let fighters =
        snapshot.fighters().into_iter().flatten().map(|fighter| Some((fighter.player(), fighter_of(fighter)?)));
    let crafts = snapshot.flying().into_iter().flatten().map(|flying| {
        let floats: Vec<f64> = flying.craft()?.iter().collect();
        let sent = match flying.changed() {
            None => Sent::Whole(flight::Craft::from_floats(floats.as_slice().try_into().ok()?)?),
            Some(changed) => Sent::Changed(changes(changed.bytes(), floats, CRAFT_FLOATS)?),
        };
        Some((flying.player(), sent))
    });
    let world = match (snapshot.world(), snapshot.world_changed()) {
        (None, _) => None,
        (Some(numbers), None) => {
            let mut floats = [0.0; WORLD_FLOATS];
            let sent = floats.get_mut(..HITS_AT).filter(|_| numbers.len() == HITS_AT)?;
            sent.iter_mut().zip(numbers.iter()).for_each(|(float, number)| *float = number);
            Some(Sent::Whole(Box::new(flight::World::from_floats(&floats)?)))
        }
        (Some(numbers), Some(changed)) => {
            Some(Sent::Changed(changes(changed.bytes(), numbers.iter().collect(), HITS_AT)?))
        }
    };
    Some(FromRoom::Snapshot(room::Snapshot {
        tick: snapshot.tick(),
        base: snapshot.base(),
        acknowledged: snapshot.acknowledged(),
        fighters: fighters.collect::<Option<_>>()?,
        crafts: crafts.collect::<Option<_>>()?,
        world,
        gone: snapshot.gone().into_iter().flatten().collect(),
        dressed: snapshot
            .dressed()
            .into_iter()
            .flatten()
            .map(|dressed| (dressed.player(), dressed.dress().unwrap_or_default().into()))
            .collect(),
    }))
}
