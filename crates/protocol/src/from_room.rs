//! What a room writes to a browser.

use crate::PROTOCOL;
use crate::wire::from_room::{
    Arms, Body, Dressed, DressedArgs, Fighter, Flying, FlyingArgs, FromRoom, FromRoomArgs, FromRoomBody, Snapshot,
    SnapshotArgs, Welcome, WelcomeArgs, finish_from_room_buffer,
};
use combat::layout::{
    ARMS_ASKED, ARMS_CLOCK, ARMS_DRAWING, ARMS_FED, ARMS_FRAME, ARMS_HAND, ARMS_HOLDING, ARMS_KEPT, ARMS_LAST,
    ARMS_LEFT, ARMS_MOVED, ARMS_MOVING, ARMS_PITCH, ARMS_RAISED, ARMS_RESTED, ARMS_RIFLE, ARMS_SPENT, ARMS_SWINGING,
    ARMS_SWINGS, ARMS_SWUNG, ARMS_WANTED, ARMS_WAY, ARMS_YAW,
};
use flatbuffers::{FlatBufferBuilder, UnionWIPOffset, WIPOffset};
use flight::layout::HITS_AT;
use room::{PlayerId, SNAPSHOT_EVERY, Sent};

/// A player's welcome: the room's protocol, their number, and its rates.
#[must_use]
pub fn welcome_bytes(player: PlayerId) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let args = WelcomeArgs { protocol: PROTOCOL, player, tick_hz: rules::TICK_HZ, snapshot_every: SNAPSHOT_EVERY };
    let welcome = Welcome::create(&mut builder, &args).as_union_value();
    finished(builder, FromRoomBody::Welcome, welcome)
}

/// A player's snapshot, as the room built it for them.
#[must_use]
pub fn snapshot_bytes(snapshot: &room::Snapshot) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let fighters: Vec<Fighter> =
        snapshot.fighters.iter().map(|(player, fighter)| wire_fighter(*player, fighter)).collect();
    let dressed: Vec<_> = snapshot
        .dressed
        .iter()
        .map(|(player, dress)| {
            let dress = Some(builder.create_string(dress));
            Dressed::create(&mut builder, &DressedArgs { player: *player, dress })
        })
        .collect();
    let flying: Vec<_> = snapshot
        .crafts
        .iter()
        .map(|(player, craft)| {
            let (craft, changed) = match craft {
                Sent::Whole(craft) => (builder.create_vector(&craft.to_floats()), None),
                Sent::Changed(changes) => {
                    (builder.create_vector(&changes.numbers), Some(builder.create_vector(&changes.changed)))
                }
            };
            Flying::create(&mut builder, &FlyingArgs { player: *player, craft: Some(craft), changed })
        })
        .collect();
    let (world, world_changed) = match &snapshot.world {
        None => (None, None),
        Some(Sent::Whole(world)) => (Some(builder.create_vector(&world.to_floats()[..HITS_AT])), None),
        Some(Sent::Changed(changes)) => {
            (Some(builder.create_vector(&changes.numbers)), Some(builder.create_vector(&changes.changed)))
        }
    };
    let args = SnapshotArgs {
        tick: snapshot.tick,
        base: snapshot.base,
        acknowledged: snapshot.acknowledged,
        fighters: Some(builder.create_vector(&fighters)),
        gone: Some(builder.create_vector(&snapshot.gone)),
        dressed: Some(builder.create_vector(&dressed)),
        flying: Some(builder.create_vector(&flying)),
        world,
        world_changed,
    };
    let built = Snapshot::create(&mut builder, &args).as_union_value();
    finished(builder, FromRoomBody::Snapshot, built)
}

/// A player's fighter as it crosses: its arms in combat's numbers and its body's state, exact, and nothing either reads
/// as or did. Each count is one combat never takes past the size it crosses in.
fn wire_fighter(player: PlayerId, fighter: &combat::Fighter) -> Fighter {
    let arms = fighter.arms.to_floats();
    let (small, flag) = (|at: usize| arms[at] as u8, |at: usize| arms[at] > 0.5);
    let wire_arms = Arms::new(
        arms[ARMS_YAW],
        arms[ARMS_PITCH],
        arms[ARMS_SWINGS] as u32,
        arms[ARMS_CLOCK] as u16,
        small(ARMS_WANTED),
        small(ARMS_LAST),
        small(ARMS_HAND),
        small(ARMS_MOVING),
        flag(ARMS_DRAWING),
        small(ARMS_MOVED),
        small(ARMS_KEPT),
        small(ARMS_WAY),
        flag(ARMS_SWINGING),
        small(ARMS_SWUNG),
        small(ARMS_RESTED),
        small(ARMS_RIFLE),
        small(ARMS_FRAME),
        small(ARMS_FED),
        small(ARMS_LEFT),
        small(ARMS_SPENT),
        flag(ARMS_ASKED),
        flag(ARMS_HOLDING),
        small(ARMS_RAISED),
    );
    Fighter::new(player, &wire_arms, &wire_body(&fighter.body))
}

/// A body as it crosses: its state, exact, and nothing it reads as.
fn wire_body(body: &walker::Body) -> Body {
    let (over, [from_x, from_y, from_z], [to_x, to_y, to_z]) = (&body.over, body.over.from, body.over.to);
    Body::new(
        body.settled,
        body.x,
        body.y,
        body.z,
        body.vx,
        body.vy,
        body.vz,
        body.facing,
        from_x,
        from_y,
        from_z,
        to_x,
        to_y,
        to_z,
        over.lip,
        over.elapsed,
        over.ticks,
        body.mode as u8,
        body.crouched,
    )
}

fn finished(mut builder: FlatBufferBuilder, body_type: FromRoomBody, body: WIPOffset<UnionWIPOffset>) -> Vec<u8> {
    let message = FromRoom::create(&mut builder, &FromRoomArgs { body_type, body: Some(body) });
    finish_from_room_buffer(&mut builder, message);
    builder.finished_data().to_vec()
}
