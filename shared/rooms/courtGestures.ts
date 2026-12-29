/** The order is shared by Walk and Person. Only the avatar uses it. */
export const gestures = ['idle', 'salute', 'wave', 'sit'] as const;
export type CourtGesture = (typeof gestures)[number];
