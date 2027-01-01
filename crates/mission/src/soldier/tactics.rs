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
pub(crate) enum Signal {
    Down,
    Pinned,
    Separated,
    Extract,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Response {
    Rescue,
    Cover,
    Regroup,
    Flank,
    Hold,
    Push,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Responder {
    Any,
    Nearest,
    Medic,
}

/// Only instructions the field can carry out. Keep the grammar in validDrill in step with this.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Drill {
    pub when: Signal,
    pub act: Response,
    pub by: Responder,
    pub first: Option<Response>,
}

impl Drill {
    fn read(raw: &Value) -> Option<Self> {
        let Value::Object(pairs) = raw else { return None };
        if pairs.len() != 4 {
            return None;
        }
        let when = match raw.get("when")?.text()? {
            "down" => Signal::Down,
            "pinned" => Signal::Pinned,
            "separated" => Signal::Separated,
            "extract" => Signal::Extract,
            _ => return None,
        };
        let act = match raw.get("act")?.text()? {
            "rescue" if when == Signal::Down => Response::Rescue,
            "cover" => Response::Cover,
            "regroup" => Response::Regroup,
            "flank" if when != Signal::Down => Response::Flank,
            "hold" => Response::Hold,
            "push" if when != Signal::Down => Response::Push,
            _ => return None,
        };
        let by = match raw.get("by")?.text()? {
            "any" => Responder::Any,
            "nearest" if act == Response::Rescue => Responder::Nearest,
            "medic" if act == Response::Rescue => Responder::Medic,
            _ => return None,
        };
        let first = match raw.get("then")?.text()? {
            "none" => None,
            "cover" if act == Response::Rescue => Some(Response::Cover),
            "regroup" if act == Response::Rescue => Some(Response::Regroup),
            _ => return None,
        };
        Some(Self { when, act, by, first })
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Tactics {
    pub style: Style,
    pub resolve: u8,
    pub caution: u8,
    pub rescue: u8,
    pub focus: u8,
    pub drill: Option<Drill>,
    /// First matching gate wins. Zero marks the end of the eligible rules.
    pub plans: [u32; 3],
    /// A tie-breaker for already eligible targets.
    pub priority: u8,
}

const PLANS: [&str; 3] = ["plan", "backup", "reserve"];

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
        let mut plans = [0; 3];
        for (slot, key) in PLANS.iter().enumerate() {
            let Some(encoded) = raw.get(key) else { continue };
            let rule = crate::events::whole(Some(encoded), (1 << 18) - 1)?;
            let mask = rule & 63;
            if mask == 0
                || (rule >> 6) & 63 & !mask != 0
                || !(1..=5).contains(&((rule >> 12) & 7))
                || !(1..=5).contains(&(rule >> 15))
                || raw.get("drill").is_some()
                || plans[..slot].iter().any(|&prior| prior == 0 || (prior ^ rule) & 4095 == 0)
            {
                return None;
            }
            plans[slot] = rule;
        }
        let score = |key| u8::try_from(crate::events::whole(raw.get(key), 100)?).ok();
        Some(Self {
            style,
            plans,
            priority: match raw.get("priority") {
                None => 0,
                raw => crate::events::whole(raw, 7).filter(|&index| index != 0)? as u8,
            },
            resolve: score("resolve")?,
            caution: score("caution")?,
            rescue: score("rescue")?,
            focus: score("focus")?,
            drill: match raw.get("drill") {
                Some(raw) => Some(Drill::read(raw)?),
                None => None,
            },
        })
    }

    pub(super) fn write(self, out: &mut Writer<'_>) {
        out.whole("style", self.style as u32);
        out.whole("resolve", self.resolve.into());
        out.whole("caution", self.caution.into());
        out.whole("rescue", self.rescue.into());
        out.whole("focus", self.focus.into());
        if self.priority != 0 {
            out.whole("priority", self.priority.into());
        }
        for (key, plan) in PLANS.iter().zip(self.plans) {
            if plan != 0 {
                out.whole(key, plan);
            }
        }
        if let Some(rule) = self.drill {
            out.whole("when", rule.when as u32);
            out.whole("act", rule.act as u32);
            out.whole("by", rule.by as u32);
            if let Some(first) = rule.first {
                out.whole("first", first as u32);
            }
        }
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
