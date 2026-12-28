//! A browser's side of the messages, in Rust: what a page writes to its room and reads back, as the TypeScript does
//! it, so tests in Rust speak to a room as a page does.

use crate::wire::from_room::{FROM_ROOM_IDENTIFIER, root_as_from_room};
use crate::wire::to_room::{
    self, Acts, ActsArgs, Flags, Hello, HelloArgs, Inputs, InputsArgs, ToRoom, ToRoomArgs, ToRoomBody,
    finish_to_room_buffer,
};
use flatbuffers::{FlatBufferBuilder, UnionWIPOffset, WIPOffset};
use mission::tables::LOOK_OPTIONS;
use mission::{Act, Options};
use room::PlayerId;

/// A welcome, as read.
#[derive(Debug, PartialEq, Eq)]
pub struct Welcome {
    pub protocol: u32,
    pub player: PlayerId,
    pub tick_hz: u32,
    pub saved: Option<String>,
    pub seed: u32,
}

/// A message from a room, as read.
#[derive(Debug, PartialEq, Eq)]
pub enum FromRoom {
    Welcome(Welcome),
    Stepped(room::Stepped),
}

/// The handshake: the protocol the page was built with, its ticket to join the room, and its player's settings.
#[must_use]
pub fn hello_bytes(protocol: u32, ticket: &str, options: Options) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let ticket = Some(builder.create_string(ticket));
    let wanted = [(options.assist, to_room::Options::Assist), (options.story, to_room::Options::Story)]
        .into_iter()
        .chain([(options.steady, to_room::Options::Steady)])
        .filter(|(on, _)| *on)
        .fold(to_room::Options::empty(), |all, (_, bit)| all | bit);
    let hello = Hello::create(&mut builder, &HelloArgs { protocol, ticket, options: wanted }).as_union_value();
    finished(builder, ToRoomBody::Hello, hello)
}

/// Inputs, oldest first, each with its acts as JSON when it has any.
#[must_use]
pub fn inputs_bytes(inputs: &[room::Input]) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let wire: Vec<to_room::Input> = inputs.iter().map(wire_input).collect();
    let inputs_made = Some(builder.create_vector(&wire));
    let acts: Vec<_> = inputs
        .iter()
        .filter(|input| !input.tick.acts.is_empty())
        .map(|input| {
            let json = format!("[{}]", input.tick.acts.iter().map(act_json).collect::<Vec<_>>().join(","));
            let json = Some(builder.create_string(&json));
            Acts::create(&mut builder, &ActsArgs { sequence: input.sequence, json })
        })
        .collect();
    let acts = Some(builder.create_vector(&acts));
    let built = Inputs::create(&mut builder, &InputsArgs { inputs: inputs_made, acts }).as_union_value();
    finished(builder, ToRoomBody::Inputs, built)
}

/// An input's numbers as they cross; its acts cross apart.
pub(crate) fn wire_input(input: &room::Input) -> to_room::Input {
    let (held, (yaw, pitch)) = (&input.tick.held, input.tick.look.unwrap_or_default());
    let flags = [(held.sprint, Flags::Sprint), (held.aim, Flags::Aim), (held.fire, Flags::Fire)]
        .into_iter()
        .chain([(input.tick.look.is_some(), Flags::Look), (held.interact, Flags::Interact)])
        .chain([(held.brake, Flags::Brake), (held.mend, Flags::Mend), (held.orbitals, Flags::Orbitals)])
        .filter(|(on, _)| *on)
        .fold(Flags::empty(), |all, (_, bit)| all | bit);
    let wire = to_room::Held::new(held.x, held.z, held.turn, held.tilt, yaw, pitch, flags);
    to_room::Input::new(input.sequence, input.fingerprint, &wire)
}

/// An act as the page's `JSON.stringify` writes it.
fn act_json(act: &Act) -> String {
    let named = |name: &str, inner: String| format!("{{\"{name}\":{inner}}}");
    let pair = |origin: u32, path: u32| format!("{{\"origin\":{origin},\"path\":{path}}}");
    match act {
        Act::Command(command) => format!("\"{}\"", command.name()),
        Act::Armory { foundry, variant, sight } => {
            named("armory", format!(r#"{{"foundry":"{}","variant":{variant},"sight":{sight}}}"#, foundry.name()))
        }
        Act::Begin => "\"begin\"".into(),
        Act::BoardVessel => "\"boardVessel\"".into(),
        Act::PracticeVault => "\"practiceVault\"".into(),
        Act::ThrowDrill => "\"throwDrill\"".into(),
        Act::Steel => "\"steel\"".into(),
        Act::Pause => "\"pause\"".into(),
        Act::Account { alias } => named("account", format!("\"{}\"", alias.replace('\\', "\\\\").replace('"', "\\\""))),
        Act::Commission { name, livery, interior } => {
            let escaped = name.replace('\\', "\\\\").replace('"', "\\\"");
            let interior = interior.map_or_else(String::new, |coat| format!(r#","interior":{coat}"#));
            named("commission", format!(r#"{{"name":"{escaped}","livery":{livery}{interior}}}"#))
        }
        Act::Warp { world } => named("warp", format!("\"{world}\"")),
        Act::Module { module, level } => named("module", format!(r#"{{"module":{module},"level":{level}}}"#)),
        Act::Ordnance { ordnance, rank } => {
            let id = mission::refit::ORDNANCE[*ordnance].id;
            named("ordnance", format!(r#"{{"id":"{id}","rank":{rank}}}"#))
        }
        Act::Call { piece } => named("call", format!("\"{}\"", mission::refit::ORDNANCE[*piece as usize - 1].id)),
        Act::Bring { place, ordnance } => {
            let id = mission::refit::ORDNANCE[*ordnance].id;
            named("bring", format!(r#"{{"place":{place},"id":"{id}"}}"#))
        }
        Act::Look { look } => {
            let parts: Vec<String> =
                LOOK_OPTIONS.iter().zip(look).map(|((key, _), part)| format!("\"{key}\":{part}")).collect();
            named("look", format!("{{{}}}", parts.join(",")))
        }
        Act::Wardrobe { outfit, headset } => {
            named("wardrobe", format!("{{\"outfit\":{outfit},\"headset\":{headset}}}"))
        }
        Act::WearTitle { title } => named("wearTitle", title.to_string()),
        Act::EditLook { origin, path } => named("editLook", pair(*origin, *path)),
        Act::History { origin, path } => named("history", pair(*origin, *path)),
        Act::Pledge { origin, path, foundry } => {
            named("pledge", format!(r#"{{"origin":{origin},"path":{path},"foundry":{foundry}}}"#))
        }
        Act::Retry { flip_damage } => named("retry", flip_damage.to_string()),
        Act::Options(Options { assist, story, steady }) => {
            named("options", format!("{{\"assist\":{assist},\"story\":{story},\"steady\":{steady}}}"))
        }
        Act::Cargo(command) => named("cargo", command.to_string()),
        Act::Take { slot } => named("take", slot.to_string()),
        Act::Title { save } => named("title", save.to_string()),
    }
}

fn finished(mut builder: FlatBufferBuilder, body_type: ToRoomBody, body: WIPOffset<UnionWIPOffset>) -> Vec<u8> {
    let message = ToRoom::create(&mut builder, &ToRoomArgs { body_type, body: Some(body) });
    finish_to_room_buffer(&mut builder, message);
    builder.finished_data().to_vec()
}

/// Reads a room's message; `None` when it is not one this page reads.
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
            saved: welcome.saved().map(String::from),
            seed: welcome.seed(),
        }));
    }
    let stepped = message.body_as_stepped()?;
    Some(FromRoom::Stepped(room::Stepped { sequence: stepped.sequence(), fingerprint: stepped.fingerprint() }))
}
