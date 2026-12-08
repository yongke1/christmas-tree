import { useEffect, useRef } from 'react';

export type GestureStatus = 'off' | 'loading' | 'camera' | 'ready' | 'blocked';

type Landmark = { x: number; y: number; z: number };
type HandResults = {
  gestures: { categoryName: string; score: number }[][];
  landmarks: Landmark[][];
};
type Recognizer = {
  recognizeForVideo: (video: HTMLVideoElement, timestamp: number) => HandResults;
  close: () => void;
};
type DrawingUtilsCtor = {
  HAND_CONNECTIONS: unknown;
  new (ctx: CanvasRenderingContext2D): {
    drawConnectors: (landmarks: Landmark[], connections: unknown, style: object) => void;
    drawLandmarks: (landmarks: Landmark[], style: object) => void;
  };
};

type Props = {
  enabled: boolean;
  debug: boolean;
  onStatus: (status: GestureStatus) => void;
  onGesture: (assembled: boolean) => void;
  onRotate: (speed: number) => void;
  /** true while thumb and index finger are pinched together */
  onPinch: (active: boolean) => void;
};

export default function GestureController({ enabled, debug, onStatus, onGesture, onRotate, onPinch }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const debugRef = useRef(debug);
  debugRef.current = debug;

  useEffect(() => {
    if (!enabled) {
      onStatus('off');
      onRotate(0);
      return;
    }

    let cancelled = false;
    let videoEl: HTMLVideoElement | null = null;
    let recognizer: Recognizer | null = null;
    let stream: MediaStream | null = null;
    let raf = 0;
    let GestureDrawingUtils: DrawingUtilsCtor | null = null;
    let lastVideoTime = -1;

    // --- pinch state ---
    let pinchSmooth = 0;
    let pinching = false;
    let pinchEnterFrames = 0;
    let pinchExitFrames = 0;

    // --- palm / fist state ---
    let candidate: 'open' | 'fist' | null = null;
    let candidateSince = 0;
    let lastFireAt = 0;

    // --- misc ---
    let lastHandAt = performance.now();
    let pinchReleasedAt = 0;
    let rotation = 0;

    const drawDebug = (
      ctx: CanvasRenderingContext2D,
      video: HTMLVideoElement,
      landmarks: Landmark[][],
      DrawingUtils: DrawingUtilsCtor,
    ) => {
      if (canvasRef.current!.width !== video.videoWidth) {
        canvasRef.current!.width = video.videoWidth;
        canvasRef.current!.height = video.videoHeight;
      }
      ctx.clearRect(0, 0, canvasRef.current!.width, canvasRef.current!.height);
      if (!landmarks?.length) return;
      const utils = new DrawingUtils(ctx);
      for (const hand of landmarks) {
        utils.drawConnectors(hand, DrawingUtils.HAND_CONNECTIONS, { color: '#ffd27a', lineWidth: 2 });
        utils.drawLandmarks(hand, { color: '#fff3d6', lineWidth: 1 });
      }
    };

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const video = videoRef.current;
      if (!recognizer || !video || !canvasRef.current || video.readyState < 2) return;
      if (video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;

      try {
        const results = recognizer.recognizeForVideo(video, performance.now());
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
          if (debugRef.current && GestureDrawingUtils) drawDebug(ctx, video, results.landmarks, GestureDrawingUtils);
          else ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        }

        const now = performance.now();
        const hand = results.landmarks?.[0];
        const category = results.gestures?.[0]?.[0];

        if (!hand) {
          // hand left the frame: stop turning, release the photo shortly after
          onRotate(0);
          rotation = 0;
          if (pinching && now - lastHandAt > 400) {
            pinching = false;
            pinchReleasedAt = now;
            onPinch(false);
          }
          candidate = null;
          return;
        }

        lastHandAt = now;
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 480;
        const dist = (a: Landmark, b: Landmark) => Math.hypot((a.x - b.x) * vw, (a.y - b.y) * vh);
        const palm = Math.max(1, dist(hand[0], hand[9]));

        // how many fingers point away from the wrist
        const extended = (tip: number, pip: number) => dist(hand[tip], hand[0]) > dist(hand[pip], hand[0]) * 1.12;
        const fingers = [
          extended(8, 6), // index
          extended(12, 10), // middle
          extended(16, 14), // ring
          extended(20, 18), // pinky
        ];
        const extendedCount = fingers.filter(Boolean).length;
        const thumbOut = dist(hand[4], hand[2]) > dist(hand[3], hand[2]) * 1.25;
        // the thumb–index ratio only counts as a pinch when the rest of the hand
        // is at least half open, so making a fist never opens a photo
        const pinchRatio = dist(hand[4], hand[8]) / palm;
        pinchSmooth = pinchSmooth ? pinchSmooth * 0.55 + pinchRatio * 0.45 : pinchRatio;
        const pinchPossible = extendedCount >= 2 || fingers[1] || fingers[2];

        if (!pinching) {
          if (pinchSmooth < 0.29 && pinchPossible) {
            if (++pinchEnterFrames >= 1) {
              pinching = true;
              pinchEnterFrames = 0;
              pinchExitFrames = 0;
              onPinch(true);
            }
          } else {
            pinchEnterFrames = 0;
          }
        } else if (pinchSmooth > 0.44 || !pinchPossible) {
          if (++pinchExitFrames >= 2) {
            pinching = false;
            pinchExitFrames = 0;
            pinchReleasedAt = now;
            onPinch(false);
          }
        } else {
          pinchExitFrames = 0;
        }

        if (!pinching && now - pinchReleasedAt > 260) {
          let next: 'open' | 'fist' | null = null;
          if (extendedCount >= 4 && thumbOut) next = 'open';
          else if (extendedCount <= 1) next = 'fist';
          else if (category && category.score > 0.72 && category.categoryName === 'Open_Palm') next = 'open';
          else if (category && category.score > 0.72 && category.categoryName === 'Closed_Fist') next = 'fist';

          if (next !== candidate) {
            candidate = next;
            candidateSince = now;
          } else if (next && now - candidateSince > 190 && now - lastFireAt > 1100) {
            lastFireAt = now;
            onGesture(next === 'fist');
          }
        } else {
          candidate = null;
        }

        // hand position turns the tree — open palm or closed fist both steer it,
        // smoothed and dead-zoned so it never jitters while the photo is open
        if (!pinching) {
          const target = (0.5 - hand[0].x) * 0.032;
          const beyondDeadZone = Math.abs(hand[0].x - 0.5) > 0.04 ? target : 0;
          rotation += (beyondDeadZone - rotation) * 0.18;
          onRotate(Math.abs(rotation) > 0.0012 ? rotation : 0);
        } else {
          rotation *= 0.8;
          onRotate(Math.abs(rotation) > 0.0012 ? rotation : 0);
        }
      } catch {
        /* a dropped frame is not fatal */
      }
    };

    (async () => {
      onStatus('loading');
      try {
        const vision = await import('@mediapipe/tasks-vision');
        GestureDrawingUtils = vision.DrawingUtils as unknown as DrawingUtilsCtor;
        const fileset = await vision.FilesetResolver.forVisionTasks(`${import.meta.env.BASE_URL}mediapipe/wasm`);
        if (cancelled) return;

        const build = (delegate: 'GPU' | 'CPU') =>
          vision.GestureRecognizer.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: `${import.meta.env.BASE_URL}mediapipe/gesture_recognizer.task`,
              delegate,
            },
            runningMode: 'VIDEO',
            numHands: 1,
          });

        try {
          recognizer = await build('GPU');
        } catch {
          recognizer = await build('CPU');
        }
        if (cancelled) {
          recognizer.close();
          return;
        }

        onStatus('camera');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = videoRef.current;
        if (!video) return;
        videoEl = video;
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        onStatus('ready');
        loop();
      } catch {
        if (!cancelled) onStatus('blocked');
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      onRotate(0);
      if (pinching) onPinch(false);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (videoEl) videoEl.srcObject = null;
      try {
        recognizer?.close();
      } catch {
        /* already closed */
      }
    };
  }, [enabled, onGesture, onRotate, onStatus, onPinch]);

  return (
    <>
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        style={{
          position: 'fixed',
          right: 16,
          bottom: 88,
          width: debug ? 260 : 1,
          height: debug ? 'auto' : 1,
          opacity: debug ? 0.85 : 0,
          transform: 'scaleX(-1)',
          borderRadius: 10,
          border: debug ? '1px solid rgba(255,210,122,0.35)' : 'none',
          pointerEvents: 'none',
          zIndex: 20,
        }}
      />
      <canvas
        ref={canvasRef}
        style={{
          position: 'fixed',
          right: 16,
          bottom: 88,
          width: debug ? 260 : 1,
          height: 'auto',
          opacity: debug ? 0.9 : 0,
          transform: 'scaleX(-1)',
          pointerEvents: 'none',
          zIndex: 21,
        }}
      />
    </>
  );
}
