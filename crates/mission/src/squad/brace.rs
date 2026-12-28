//! A crouched soldier braces a nearby ledge, including while another carries a casualty.
//! Nothing changes the reach of a grab, so assistance cannot bypass a closed door.
use super::Run;
use crate::operation::Operation;
use crate::traversal::Travel;
impl Run {
    pub(crate) fn braced_at(&self, [x, y, z]: [f64; 3]) -> bool {
        if !matches!(self.operation.as_deref(), Some(Operation::Expedition(_))) {
            return false;
        }
        let (Some(squad), Some(land)) = (&self.squad, &self.land) else {
            return false;
        };
        squad.mates.iter().any(|mate| {
            let feet = &mate.body.motion;
            let at = mate.at();
            mate.up()
                && !mate.out
                && feet.kind == Travel::Ground
                && feet.low
                && (mate.own.is_none() || squad.played(mate))
                && !squad.busy(mate.slot)
                && !squad.carries(mate.slot)
                && (feet.height - y).abs() < 0.85
                && (at[0] - x) * (at[0] - x) + (at[1] - z) * (at[1] - z) < 2.5 * 2.5
                && land.sees(&self.damage, [at[0], feet.height + 0.65, at[1]], [x, y + 0.65, z])
        })
    }
}
