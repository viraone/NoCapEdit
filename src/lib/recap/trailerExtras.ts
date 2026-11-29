import { decodeAudio } from "@/lib/ffmpeg/waveform";
import { encodeStereoWav, gatedLevel, musicBed, type Level, type Span } from "@/lib/recap/audioPolish";

export async function clipLevel(blob: Blob, from: number, to: number): Promise<Level | null> {
  const decoded = await decodeAudio(blob).catch(() => null);
  if (!decoded) return null;
  const { samples, sampleRate } = decoded;
  const start = Math.floor(from * sampleRate);
  const end = Math.ceil(to * sampleRate);
  const slice = samples.subarray(start, end);
  return gatedLevel(slice, sampleRate);
}

export async function musicTrackFile(song: Blob, seconds: number, loud: Span[]): Promise<File> {
  const ctx = new OfflineAudioContext(2, 1, 44100);
  let buffer: AudioBuffer;
  try {
    buffer = await ctx.decodeAudioData(await song.arrayBuffer());
  } catch {
    throw new Error("The song could not be read. Try an MP3, M4A or WAV file.");
  }
  const channels: Float32Array[] = [];
  for (let i = 0; i < buffer.numberOfChannels; i++) {
    channels.push(buffer.getChannelData(i));
  }
  const [l, r] = musicBed(channels, buffer.sampleRate, seconds, loud);
  return new File([encodeStereoWav(l, r, buffer.sampleRate)], "trailer-music.wav", { type: "audio/wav" });
}

export async function endCardPicture(width: number, height: number, photo?: Blob): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  if (photo) {
    const bmp = await createImageBitmap(photo);
    const k = Math.max(width / bmp.width, height / bmp.height);
    ctx.drawImage(bmp, (width - bmp.width * k) / 2, (height - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
    bmp.close();
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, 0, width, height);
  } else {
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, "#2a0a3d");
    gradient.addColorStop(0.55, "#12061f");
    gradient.addColorStop(1, "#3a0b16");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height * 0.45;
    const radius = width * 0.8;
    const radial = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    radial.addColorStop(0, "rgba(236,72,153,0.28)");
    radial.addColorStop(1, "rgba(236,72,153,0)");
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, width, height);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Failed to create image blob"));
    }, "image/png");
  });

  return new File([blob], "end-card.png", { type: "image/png" });
}
