import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { Delegate } from '../types';
import { withDelegate, type VisionAssets } from './vision';

/** Jumlah titik Face Landmarker (468 mesh + 10 iris). */
export const FACE_POINT_COUNT = 478;

export interface FaceSample {
  found: boolean;
  /** x0,y0,x1,y1,... dalam piksel video (origin kiri-atas). Valid hanya bila `found`. */
  points: Float32Array;
}

export class FaceTracker {
  private readonly points = new Float32Array(FACE_POINT_COUNT * 2);

  private constructor(private readonly lm: FaceLandmarker, readonly delegate: Delegate) {}

  /** `mode` IMAGE untuk foto diam (alat ekstraksi aset); VIDEO untuk kamera. */
  static async create(assets: VisionAssets, mode: 'VIDEO' | 'IMAGE' = 'VIDEO'): Promise<FaceTracker> {
    const { FaceLandmarker } = await import('@mediapipe/tasks-vision');
    const { task, delegate } = await withDelegate((d) =>
      FaceLandmarker.createFromOptions(assets.fileset, {
        baseOptions: { modelAssetBuffer: assets.faceModel, delegate: d },
        runningMode: mode,
        numFaces: 1,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      }),
    );
    return new FaceTracker(task, delegate);
  }

  /** `tMs` harus naik monoton (aturan mode VIDEO MediaPipe). Array `points` dipakai ulang antar panggilan. */
  detect(video: HTMLVideoElement, tMs: number): FaceSample {
    return this.toSample(this.lm.detectForVideo(video, tMs).faceLandmarks[0], video.videoWidth, video.videoHeight);
  }

  /** Hanya untuk tracker mode IMAGE. */
  detectImage(image: HTMLCanvasElement): FaceSample {
    return this.toSample(this.lm.detect(image).faceLandmarks[0], image.width, image.height);
  }

  private toSample(face: { x: number; y: number }[] | undefined, w: number, h: number): FaceSample {
    if (!face || face.length < FACE_POINT_COUNT) return { found: false, points: this.points };
    for (let i = 0; i < FACE_POINT_COUNT; i++) {
      const p = face[i]!;
      this.points[i * 2] = p.x * w;
      this.points[i * 2 + 1] = p.y * h;
    }
    return { found: true, points: this.points };
  }

  close(): void {
    this.lm.close();
  }
}
