//! The field HUD and wrist both read the room's defenses.
use super::{Bars, Hold, Phase, READY, RUNS, Run, Use};
use crate::json::Writer;
use crate::operation::{write_moment, write_outcome};

impl Hold {
    pub(crate) fn write(&self, out: &mut Writer<'_>, run: &Run) {
        out.open("hold", "{");
        out.text(
            "phase",
            match self.phase {
                Phase::Ready => "ready",
                Phase::Held => "held",
                Phase::Done => "done",
            },
        );
        out.number("t", self.t);
        out.number("clock", self.clock);
        out.number("span", if self.phase == Phase::Ready { READY } else { RUNS });
        if let Some(fort) = self.fort {
            fort.write(out, self.outage());
        }
        out.open("core", "{");
        out.number("x", self.core[0]);
        out.number("z", self.core[1]);
        out.number("hp", self.machine);
        out.number("full", self.core_full());
        write_moment(out, "struck", self.machine_struck);
        out.close("}");
        out.open("gates", "[");
        for gate in &self.gates {
            out.open("", "{");
            for (key, value) in [("x", gate.x), ("z", gate.z), ("outX", gate.out[0]), ("outZ", gate.out[1])] {
                out.number(key, value);
            }
            out.flag("inner", gate.inner);
            out.text(
                "bars",
                match gate.bars {
                    Bars::Open => "open",
                    Bars::Shut => "shut",
                    Bars::Broken => "broken",
                },
            );
            out.number("hp", gate.hp);
            out.number("full", self.gate_full(gate));
            if gate.braced {
                out.flag("braced", true);
            }
            write_moment(out, "struck", gate.struck);
            write_moment(out, "called", gate.called);
            out.close("}");
        }
        out.close("]");
        let offer = self.offers(run);
        let target = if let Some(Use::Take(id)) = offer { Some(id) } else { None };
        self.finds.write(out, run, target);
        self.exit.write(out);
        out.whole("waves", self.waves.len() as u32);
        self.hands[run.seat].write(out, offer.map(|what| (what, what.seconds())), Use::name);
        write_outcome(out, run.dead, self.outcome);
        out.close("}");
    }
}
