//! Ground fit for comparing routes through one scene. Only a movement controller can grant a jump, a vault,
//! or a drive. These profiles add no crossings or live behaviours.

use super::AGENT;
use crate::foes::bulwark::{BULWARK_ADVANCE, BULWARK_WOUND_GAIN};
use crate::foes::{HUSK_SWAY, SKITTER_PACE};
use crate::navigation::Agent;
use crate::tables::{BULWARK_ASPECT, Kind};
use crate::{deck, faction};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Body {
    Soldier,
    Civilian,
    Skitterling,
    Husk,
    Bulwark,
    Panther,
}

impl Body {
    /// Heights are the mission's enemy sizes. The two gallery pursuers share their live shoulder clearance and
    /// ledge approach. Other step and grade limits are conservative planning estimates in metres and rise/run.
    /// Paces describe nominal motion for costing, never a speed order to the actor.
    #[must_use]
    pub const fn agent(self) -> Agent {
        let walking = Agent { climb: 0.2, max_slope: 0.5, ..AGENT };
        match self {
            Self::Soldier => Agent {
                radius: faction::RADIUS,
                height: Kind::Soldier.size(),
                walk_pace: faction::WALK_PACE,
                run_pace: faction::STRAFE_PACE,
                ..walking
            },
            // Use an unarmed deck walker's clearance and a crew billboard for headroom.
            Self::Civilian => Agent { radius: deck::RADIUS, height: 1.96, run_pace: walking.walk_pace, ..walking },
            Self::Skitterling => Agent { height: Kind::Skitter.size(), walk_pace: SKITTER_PACE, ..AGENT },
            Self::Husk => Agent { height: Kind::Husk.size(), run_pace: AGENT.walk_pace + HUSK_SWAY, ..AGENT },
            // Reserve the sprite's entire width, including both shoulders.
            Self::Bulwark => Agent {
                radius: Kind::Bulwark.size() * BULWARK_ASPECT * 0.5,
                height: Kind::Bulwark.size(),
                walk_pace: BULWARK_ADVANCE,
                run_pace: BULWARK_ADVANCE * (1. + 2. * BULWARK_WOUND_GAIN),
                ..walking
            },
            // Panther-Driving-v6's upright truck has vertices 2.8904 m from centre and a turret probe at 2.87 m.
            // Round outwards for any yaw. A disc cannot certify steering, suspension or a tilted hull.
            Self::Panther => Agent {
                radius: 2.9,
                height: 2.9,
                climb: 0.1,
                max_slope: 0.35,
                walk_pace: 10.7,
                run_pace: 11.2,
                ..AGENT
            },
        }
    }
}
