//! A snapshot taken at launch. The accounts keep the memories. Both simulations
//! get exactly the same small set of preferences, and never read a clock or a save.
use crate::json::{Value, Writer};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Style {
    Guard,
    Flank,
    Support,
    Press,
    Steady,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Tactics {
    pub style: Style,
    pub resolve: u8,
    pub caution: u8,
    pub rescue: u8,
    pub focus: u8,
}

impl Tactics {
    pub(super) fn read(raw: &Value) -> Option<Self> {
        let style = match raw.get("style")?.text()? {
            "Guard" => Style::Guard,
            "Flank" => Style::Flank,
            "Support" => Style::Support,
            "Press" => Style::Press,
            "Steady" => Style::Steady,
            _ => return None,
        };
        let score = |key| {
            let value = raw.get(key)?.number()?;
            let score = value as u8;
            (score <= 100 && f64::from(score) == value).then_some(score)
        };
        Some(Self {
            style,
            resolve: score("resolve")?,
            caution: score("caution")?,
            rescue: score("rescue")?,
            focus: score("focus")?,
        })
    }

    pub(super) fn write(self, out: &mut Writer<'_>) {
        out.whole("style", self.style as u32);
        out.whole("resolve", self.resolve.into());
        out.whole("caution", self.caution.into());
        out.whole("rescue", self.rescue.into());
        out.whole("focus", self.focus.into());
    }

    /// Offset from the assigned file. Try the usual file next if the ground isn't clear.
    pub(crate) fn formation(self, turn: f64, out: f64) -> (f64, f64) {
        let side = if turn < 0. { -1. } else { 1. };
        let (angle, scale) = match self.style {
            Style::Guard => (turn, 0.75),
            Style::Support => (turn + side * 0.54, 0.83),
            Style::Flank => (turn + side * 0.52, 1.26),
            Style::Press => (turn * 0.85, 1.25),
            Style::Steady => (turn, 1.),
        };
        (angle, out * scale * self.initiative())
    }

    pub(crate) fn initiative(self) -> f64 {
        1. + (f64::from(self.resolve) - f64::from(self.caution)) * 0.0025
    }

    pub(crate) fn reach(self) -> f64 {
        self.initiative()
            * match self.style {
                Style::Guard => 0.42,
                Style::Support => 0.70,
                Style::Flank => 1.1,
                Style::Press => 1.2,
                Style::Steady => 1.,
            }
    }
}
