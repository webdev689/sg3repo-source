// Conquest's table is the origin of the bridge mesh. The passage and the
// room's walk stay in vessel coordinates, with the bow towards negative Z.
export const BRIDGE_Z = -11.8;
export const BRIDGE_MOUTH = -6.6;
/** The middle of the same table's foot on a Union frigate's deck, its long side to port. */
export const FRIGATE_TABLE = { x: 14.15, z: 0 } as const;

/** The emitter and pointer share the dimensions of the baked glass.
 *  Port offsets are relative to the centre of its 768 by 480 artwork. */
export const CHART_GLASS = { height: 1.03, halfWidth: 1.3, halfDepth: 0.8125, port: 307, slit: 131 } as const;
