export const PHOTO_SECONDS = 2;
export const MAX_PHOTOS = 3;

export function panFor(
  imageWidth: number,
  imageHeight: number,
  frameWidth: number,
  frameHeight: number,
  seconds: number,
): { t: number; x: number; y: number }[] {
  if (imageWidth <= 0 || imageHeight <= 0 || frameWidth <= 0 || frameHeight <= 0) {
    return [{ t: 0, x: 0, y: 0 }];
  }

  const scale = Math.max(frameWidth / imageWidth, frameHeight / imageHeight);
  const spare = (imageWidth * scale - frameWidth) / 2 / frameWidth;

  if (spare < 0.02) {
    return [{ t: 0, x: 0, y: 0 }];
  }

  const reach = spare * 0.85;

  return [
    { t: 0, x: reach, y: 0 },
    { t: seconds, x: -reach, y: 0 },
  ];
}
