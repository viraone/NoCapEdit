export const SPARE_BYTES = 500 * 1024 * 1024; // free space kept besides the video, for thumbnails, waveforms and the project

export interface StorageRoom {
  usage: number;
  quota: number;
}

// True when the browser reports enough free space for the copy plus the spare bytes.
// Unknown room (null) or an unusable quota (<= 0) means "just try".
export function hasRoomForCopy(size: number, room: StorageRoom | null): boolean {
  if (room === null || room.quota <= 0) return true;
  return room.quota - room.usage >= size + SPARE_BYTES;
}

// Copy the file when there is room, otherwise link it. If the copy itself fails
// (for example the disk is full), fall back to linking.
export async function saveCopyOrLink<T>(options: {
  size: number;
  room: () => Promise<StorageRoom | null>;
  copy: () => Promise<T>;
  link: () => Promise<T>;
}): Promise<T> {
  let room: StorageRoom | null = null;
  try {
    room = await options.room();
  } catch {
    room = null;
  }
  if (!hasRoomForCopy(options.size, room)) {
    return options.link();
  }
  try {
    return await options.copy();
  } catch {
    return options.link();
  }
}
