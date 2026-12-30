//! The terrain changes shared by the mission and the free survey.
use super::{Field, Kind, SOUND};
use crate::json::{Text, Writer};
use crate::maths::clamp;
use alloc::string::String;

impl Field {
    /// A sparse snapshot. Unlisted parts retain their initial four hit points.
    #[must_use]
    pub fn state(&self) -> String {
        let mut text = Text::default();
        let mut out = Writer::new(&mut text);
        out.open("", "{");
        self.write(&mut out);
        out.open("craters", "[");
        for pit in &self.pits {
            out.open("", "{");
            out.number("x", pit.x);
            out.number("z", pit.z);
            out.number("radius", pit.radius);
            out.number("depth", pit.depth);
            out.close("}");
        }
        out.close("]");
        out.close("}");
        text.0
    }
    /// The last part struck and every part no longer whole.
    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        if let Some((id, [x, y, z])) = self.contact {
            out.open("contact", "{");
            out.whole("id", u32::try_from(id).unwrap_or_default());
            out.number("x", x);
            out.number("y", y);
            out.number("z", z);
            out.close("}");
        }
        out.open("parts", "[");
        let mut openings = self.openings.as_slice();
        for &id in self.fragile.iter() {
            let part = &self.parts[usize::from(id)];
            let state = part.state;
            if state.hp == SOUND.hp || matches!(part.kind, Kind::Gate | Kind::Nest | Kind::Piece | Kind::Bulkhead) {
                continue;
            }
            out.open("", "{");
            out.whole("id", u32::from(id));
            out.whole("hp", u32::from(state.hp));
            if let [(key, opening), rest @ ..] = openings
                && *key == id
            {
                opening.write(out);
                openings = rest;
            }
            for (key, value) in [
                ("at", state.at),
                ("dx", state.dx),
                ("dz", state.dz),
                ("scar", clamp(state.scar, 0., part.bounds.high)),
            ] {
                out.number(key, value);
            }
            out.close("}");
        }
        out.close("]");
        self.write_buildings(out);
    }
}
