import { Input, ALL_FORMATS, BlobSource, VideoSampleSink } from "mediabunny";
import type { PoseLandmarker as PoseLandmarkerT } from "@mediapipe/tasks-vision";
import { withBase } from "@/lib/basePath";
import { pickPerformer, type Picture, type PoseBox } from "./pictureReport";

const WASM_BASE = withBase("/mediapipe/wasm");
const POSE_MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

interface Landmark {
  x: number;
  y: number;
  visibility?: number;
}

export interface PoseFinder {
  find(image: HTMLCanvasElement): Landmark[][];
  close(): void;
}

export async function createPoseFinder(): Promise<PoseFinder> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const vision = await FilesetResolver.forVisionTasks(WASM_BASE);
  const landmarker: PoseLandmarkerT = await PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "CPU" },
    runningMode: "IMAGE",
    numPoses: 4,
    minPoseDetectionConfidence: 0.3,
  });
  return {
    find(image) {
      return landmarker.detect(image).landmarks as Landmark[][];
    },
    close() {
      landmarker.close();
    },
  };
}

export interface PictureResult {
  picture: Picture;
  face: string;
  frame: string;
  hdr: boolean;
  fps: number;
}

function abortError(): Error {
  return new DOMException("Aborted", "AbortError");
}

function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) throw signal.reason ?? abortError();
}

function getLow(lm: Landmark[]): "ankles" | "knees" | "hips" | "shoulders" {
  const vis = (i: number) => (lm[i]?.visibility ?? 0) >= 0.5;
  if (vis(27) || vis(28)) return "ankles";
  if (vis(25) || vis(26)) return "knees";
  if (vis(23) || vis(24)) return "hips";
  return "shoulders";
}

function landmarksToBox(lm: Landmark[], tileStart: number, span = 0.5): PoseBox | null {
  const visible = lm.filter((p) => (p.visibility ?? 0) >= 0.5);
  if (visible.length < 4) return null;
  const xs = visible.map((p) => p.x);
  const ys = visible.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  
  // Convert tile x back to whole-frame fractions
  // Tile is 50% width, starting at tileStart (0, 0.25, 0.5)
  // x in tile is 0..1, maps to tileStart .. tileStart + 0.5
  const centerX = (minX + maxX) / 2;
  const wholeX = centerX * span + tileStart;
  
  return {
    x: wholeX,
    top: minY,
    bottom: maxY,
    low: getLow(lm),
  };
}

export async function readPicture(
  id: string,
  file: File,
  times: number[],
  finder: PoseFinder,
  signal?: AbortSignal,
): Promise<PictureResult> {
  checkAbort(signal);
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) {
      return { picture: { id, width: 0, height: 0, light: 0, performer: null }, face: "", frame: "", hdr: false, fps: 0 };
    }
    if (!(await track.canDecode())) {
      return { picture: { id, width: 0, height: 0, light: 0, performer: null }, face: "", frame: "", hdr: false, fps: 0 };
    }

    // Called on the track itself: both methods need it as `this`.
    const hdr = await track.hasHighDynamicRange().catch(() => false);
    const fps = await track.computePacketStats(60).then((s) => Math.round(s.averagePacketRate)).catch(() => 0);

    const width = await track.getDisplayWidth();
    const height = await track.getDisplayHeight();
    
    const sink = new VideoSampleSink(track);
    const boxesPerFrame: PoseBox[][] = [];
    const timestamps: number[] = [];
    const lightSamples: number[] = [];
    
    // Canvas for analysis (max 1280 wide)
    const analysisWidth = Math.min(1280, width);
    const analysisHeight = Math.round(analysisWidth * (height / width));
    const analysisCanvas = document.createElement("canvas");
    analysisCanvas.width = analysisWidth;
    analysisCanvas.height = analysisHeight;
    const analysisCtx = analysisCanvas.getContext("2d");
    
    // Canvas for tiles
    const tileCanvas = document.createElement("canvas");
    tileCanvas.width = Math.round(analysisWidth * 0.5);
    tileCanvas.height = analysisHeight;
    const tileCtx = tileCanvas.getContext("2d");
    
    // Canvas for light calculation (64x36)
    const lightCanvas = document.createElement("canvas");
    lightCanvas.width = 64;
    lightCanvas.height = 36;
    const lightCtx = lightCanvas.getContext("2d", { willReadFrequently: true });
    
    let timeIndex = 0;
    for await (const sample of sink.samplesAtTimestamps(times)) {
      checkAbort(signal);
      const currentTime = times[timeIndex];
      timeIndex++;
      if (!sample) continue;
      
      try {
        if (!analysisCtx) continue;
        
        // Draw sample to analysis canvas
        analysisCtx.clearRect(0, 0, analysisWidth, analysisHeight);
        sample.draw(analysisCtx, 0, 0, analysisWidth, analysisHeight);
        
        timestamps.push(currentTime);
        
        // Calculate light
        if (lightCtx) {
          lightCtx.clearRect(0, 0, 64, 36);
          lightCtx.drawImage(analysisCanvas, 0, 0, 64, 36);
          const imgData = lightCtx.getImageData(0, 0, 64, 36).data;
          let sum = 0;
          for (let p = 0; p < imgData.length; p += 4) {
            sum += (imgData[p] * 0.299 + imgData[p + 1] * 0.587 + imgData[p + 2] * 0.114);
          }
          lightSamples.push(sum / (64 * 36));
        }
        
        // Find poses in whole frame and 3 tiles
        const frameBoxes: PoseBox[] = [];
        
        // Whole frame
        const wholeLandmarks = finder.find(analysisCanvas);
        for (const lm of wholeLandmarks) {
          const box = landmarksToBox(lm, 0, 1);
          if (box) frameBoxes.push(box);
        }
        
        // Tiles
        if (tileCtx) {
          const tileWidth = Math.round(analysisWidth * 0.5);
          const starts = [0, 0.25, 0.5];
          for (const start of starts) {
            const sx = Math.round(start * analysisWidth);
            tileCtx.clearRect(0, 0, tileWidth, analysisHeight);
            tileCtx.drawImage(analysisCanvas, sx, 0, tileWidth, analysisHeight, 0, 0, tileWidth, analysisHeight);
            
            const tileLandmarks = finder.find(tileCanvas);
            for (const lm of tileLandmarks) {
              const box = landmarksToBox(lm, start);
              if (box) frameBoxes.push(box);
            }
          }
        }
        
        boxesPerFrame.push(frameBoxes);
      } finally {
        sample.close();
      }
      
      // Yield to keep page responsive
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    
    const light = lightSamples.length > 0 ? lightSamples.reduce((a, b) => a + b, 0) / lightSamples.length : 0;
    const performer = pickPerformer(boxesPerFrame);
    
    let frame = "";
    let face = "";
    
    if (boxesPerFrame.length > 0) {
      let targetIndex = performer ? performer.frame : Math.floor(boxesPerFrame.length / 2);
      if (targetIndex < 0 || targetIndex >= timestamps.length) {
        targetIndex = Math.floor(timestamps.length / 2);
      }
      
      const targetTime = timestamps[targetIndex];
      const fullSample = await sink.getSample(targetTime);
      
      if (fullSample) {
        try {
          const fullCanvas = document.createElement("canvas");
          fullCanvas.width = width;
          fullCanvas.height = height;
          const fullCtx = fullCanvas.getContext("2d");
          
          if (fullCtx) {
            fullSample.draw(fullCtx, 0, 0, width, height);
            
            // Frame: scaled to 640 wide
            const frameCanvas = document.createElement("canvas");
            const frameWidth = 640;
            const frameHeight = Math.round(640 * (height / width));
            frameCanvas.width = frameWidth;
            frameCanvas.height = frameHeight;
            const frameCtx = frameCanvas.getContext("2d");
            if (frameCtx) {
              frameCtx.drawImage(fullCanvas, 0, 0, frameWidth, frameHeight);
              frame = frameCanvas.toDataURL("image/jpeg", 0.7);
            }
            
            // Face: only when performer is not null
            if (performer) {
              const side = 0.4 * performer.height * height;
              const centerX = performer.x * width;
              const topY = performer.top * height - 0.15 * side;
              
              // Clamp to stay inside picture
              let cropX = centerX - side / 2;
              let cropY = topY;
              
              if (cropX < 0) cropX = 0;
              if (cropX + side > width) cropX = width - side;
              if (cropY < 0) cropY = 0;
              if (cropY + side > height) cropY = height - side;
              
              const faceCanvas = document.createElement("canvas");
              faceCanvas.width = 160;
              faceCanvas.height = 160;
              const faceCtx = faceCanvas.getContext("2d");
              if (faceCtx) {
                faceCtx.drawImage(fullCanvas, cropX, cropY, side, side, 0, 0, 160, 160);
                face = faceCanvas.toDataURL("image/jpeg", 0.85);
              }
            }
          }
        } finally {
          fullSample.close();
        }
      }
    }
    
    return {
      picture: { id, width, height, light, performer },
      face,
      frame,
      hdr,
      fps,
    };
  } finally {
    await input.dispose();
  }
}
