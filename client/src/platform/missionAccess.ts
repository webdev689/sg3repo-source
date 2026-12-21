// Both the simulation and the pause UI use the same deployment boundary.
// Combat transitions keep the current Starfarer. A practice run can reuse
// a combat step without ever deploying a crew.
const fieldSteps = new Set([
  'search',
  'breach',
  'survivors',
  'throw',
  'inbound',
  'heavy',
  'vault',
  'awaken',
  'boss',
  'exit',
  'emerge',
  'pad',
  'siege',
  'strafe',
  'extract',
]);

export function inMission(step: string, practice = false, drill = false): boolean {
  return !practice && !drill && fieldSteps.has(step);
}
