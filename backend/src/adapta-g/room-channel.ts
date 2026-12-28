/** Private Pusher channel of a room: subscribing needs a signature. */
export const ROOM_CHANNEL_PREFIX = 'private-room-';

export const roomChannel = (pin: string): string =>
  `${ROOM_CHANNEL_PREFIX}${pin}`;
