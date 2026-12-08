import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import './App.css';
import TreeScene from './scene/TreeScene';
import GestureController, { type GestureStatus } from './GestureController';
import { CONFIG, PHOTO_ORDER, PHOTO_PATHS } from './config';

// ?photo=3 opens a print without a camera (handy for screenshots)
const DEBUG_PHOTO = (() => {
  if (typeof location === 'undefined' || window.__SINGLE_FILE__) return null;
  const raw = new URLSearchParams(location.search).get('photo');
  if (raw === null) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? Math.abs(n) % PHOTO_PATHS.length : 0;
})();

const STATUS_TEXT: Record<GestureStatus, string> = {
  off: '',
  loading: 'LOADING GESTURE AI…',
  camera: 'WAITING FOR CAMERA PERMISSION…',
  ready: '张开手散开 · 握拳聚合 · 捏合看照片',
  blocked: '没有拿到摄像头 · 检查浏览器权限（需要 http://127.0.0.1 打开）',
};

export default function App() {
  const [assembled, setAssembled] = useState(false);
  const [gestureOn, setGestureOn] = useState(false);
  const [debug, setDebug] = useState(false);
  const [status, setStatus] = useState<GestureStatus>('off');
  const [intro, setIntro] = useState(true);
  const [pinching, setPinching] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const photoCursor = useRef(-1);
  const [fullscreen, setFullscreen] = useState(false);
  const [showcase, setShowcase] = useState(false);
  const idleTimer = useRef<number | undefined>(undefined);
  const fullscreenSupported =
    typeof document !== 'undefined' && Boolean(document.documentElement.requestFullscreen);

  const handRotation = useRef(0);
  const autoTimer = useRef<number | undefined>(undefined);

  // the tree builds itself once the first frame is on screen
  useEffect(() => {
    autoTimer.current = window.setTimeout(() => setAssembled(true), 1100);
    const introTimer = window.setTimeout(() => setIntro(false), 2400);

    return () => {
      window.clearTimeout(autoTimer.current);
      window.clearTimeout(introTimer);
    };
  }, []);

  const toggleTree = useCallback(() => {
    window.clearTimeout(autoTimer.current);
    setAssembled((v) => !v);
  }, []);

  const setTree = useCallback((value: boolean) => {
    window.clearTimeout(autoTimer.current);
    setAssembled(value);
  }, []);

  const rotate = useCallback((speed: number) => {
    handRotation.current = speed;
  }, []);

  // pinch opens one print (a new one each time), releasing shrinks it away
  const onPinch = useCallback((active: boolean) => {
    setPinching(active);
    setPhotoOpen(active);
    if (active) {
      photoCursor.current = (photoCursor.current + 1) % PHOTO_ORDER.length;
      setPhotoIndex(PHOTO_ORDER[photoCursor.current]);
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch {
      /* the browser refused (iframe / permission) — nothing to do */
    }
  }, []);

  // idle for a few seconds -> the camera starts its own guided tour
  useEffect(() => {
    window.clearTimeout(idleTimer.current);
    if (gestureOn) {
      setShowcase(false);
      return;
    }

    const arm = () => {
      setShowcase(false);
      window.clearTimeout(idleTimer.current);
      idleTimer.current = window.setTimeout(() => setShowcase(true), 5000);
    };

    let lastX = 0;
    let lastY = 0;
    let primed = false;
    const onMove = (event: PointerEvent) => {
      if (!primed) {
        lastX = event.clientX;
        lastY = event.clientY;
        primed = true;
        return;
      }
      if (Math.hypot(event.clientX - lastX, event.clientY - lastY) < 10) return;
      lastX = event.clientX;
      lastY = event.clientY;
      arm();
    };

    window.addEventListener('pointerdown', arm);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('wheel', arm, { passive: true });
    window.addEventListener('touchstart', arm, { passive: true });
    window.addEventListener('keydown', arm);
    arm();

    return () => {
      window.clearTimeout(idleTimer.current);
      window.removeEventListener('pointerdown', arm);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('wheel', arm);
      window.removeEventListener('touchstart', arm);
      window.removeEventListener('keydown', arm);
    };
  }, [gestureOn]);

  useEffect(() => {
    if (DEBUG_PHOTO === null) return;
    setPhotoIndex(DEBUG_PHOTO);
    setPhotoOpen(true);
    // the debug switch is one-shot: drop it so a refresh starts on the tree
    const url = new URL(location.href);
    url.searchParams.delete('photo');
    history.replaceState(null, '', url.toString());
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // keep the launcher's tiny local server alive while this tab is open
  useEffect(() => {
    if (location.protocol !== 'http:') return;
    const id = window.setInterval(() => {
      fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }).catch(() => undefined);
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        toggleTree();
      } else if (e.key.toLowerCase() === 'g' && !window.__SINGLE_FILE__) {
        setGestureOn((v) => !v);
      } else if (e.key.toLowerCase() === 'd') {
        setDebug((v) => !v);
      } else if (e.key.toLowerCase() === 'f') {
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleTree, toggleFullscreen]);

  useEffect(() => {
    if (!gestureOn) {
      setDebug(false);
      setStatus('off');
    }
  }, [gestureOn]);

  const singleFile = Boolean(window.__SINGLE_FILE__);
  const photosCount = Math.round(CONFIG.counts.photos / 10) * 10;
  const foliage = `${Math.round(CONFIG.counts.foliage / 1000)}K`;

  return (
    <div className="app">
      <div className="canvas-wrap">
        <Canvas
          dpr={[1, 1.75]}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          camera={{ position: [0, 1.2, 44], fov: 38, near: 0.5, far: 260 }}
        >
          <TreeScene
            assembled={assembled}
            handRotation={handRotation}
            lifted={pinching}
            focused={photoOpen}
            showcase={showcase}
          />
        </Canvas>
      </div>

      <GestureController
        enabled={gestureOn}
        debug={debug}
        onStatus={setStatus}
        onGesture={setTree}
        onRotate={rotate}
        onPinch={onPinch}
      />

      <div className={`intro ${intro ? '' : 'intro--gone'}`} aria-hidden={!intro}>
        <div className="intro__rule" />
        <h1>Merry Christmas</h1>
        <p>a tree of memories</p>
        <div className="intro__rule" />
      </div>

      {(gestureOn || DEBUG_PHOTO !== null) && (
        <div className={`photo-view ${photoOpen ? 'is-open' : ''}`} aria-hidden={!photoOpen}>
          <figure className="photo-card">
            <img src={PHOTO_PATHS[photoIndex % PHOTO_PATHS.length]} alt="" draggable={false} />
            <figcaption>
              <span className="photo-card__no">No. {String(photoIndex + 1).padStart(2, '0')}</span>
              <span className="photo-card__meta">a tree of memories</span>
            </figcaption>
          </figure>
        </div>
      )}

      {gestureOn && status !== 'off' && (
        <div className={`status status--${status}`}>{STATUS_TEXT[status]}</div>
      )}

      <header className="brand">
        <span className="brand__mark">★</span>
        <span>No. 25 · Grand Tree</span>
      </header>

      <section className="stats">
        <div className="stat">
          <span className="stat__label">Memories</span>
          <span className="stat__value">{photosCount}</span>
          <span className="stat__unit">Polaroids</span>
        </div>
        <div className="stat">
          <span className="stat__label">Foliage</span>
          <span className="stat__value stat__value--green">{foliage}</span>
          <span className="stat__unit">Emerald needles</span>
        </div>
      </section>

      {showcase && <div className="showcase-hint">自动展示 · 移动鼠标继续</div>}

      <div className="hint">
        <span>{gestureOn ? '张开手掌 · 散开' : '拖拽旋转'}</span>
        <i />
        <span>{gestureOn ? '握拳 · 聚合' : '滚轮缩放'}</span>
        <i />
        <span>{gestureOn ? '捏合 · 看照片' : '空格聚合 / 散开'}</span>
      </div>

      <footer className="controls">
        {fullscreenSupported && (
          <button
            type="button"
            className={`btn btn--ghost btn--icon ${fullscreen ? 'is-on' : ''}`}
            onClick={() => void toggleFullscreen()}
            title="全屏 (F)"
            aria-label={fullscreen ? '退出全屏' : '全屏'}
            aria-pressed={fullscreen}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              {fullscreen ? (
                <>
                  <path d="M9 3v6H3" />
                  <path d="M15 3v6h6" />
                  <path d="M9 21v-6H3" />
                  <path d="M15 21v-6h6" />
                </>
              ) : (
                <>
                  <path d="M3 9V3h6" />
                  <path d="M21 9V3h-6" />
                  <path d="M3 15v6h6" />
                  <path d="M21 15v6h-6" />
                </>
              )}
            </svg>
          </button>
        )}
        {!singleFile && (
          <button
            type="button"
            className={`btn btn--ghost ${gestureOn ? 'is-on' : ''}`}
            onClick={() => setGestureOn((v) => !v)}
            title="用摄像头手势控制 (G)"
          >
            <span className="btn__dot" />
            Gesture
          </button>
        )}
        {gestureOn && (status === 'ready' || status === 'camera') && (
          <button
            type="button"
            className={`btn btn--ghost ${debug ? 'is-on' : ''}`}
            onClick={() => setDebug((v) => !v)}
            title="查看摄像头画面 (D)"
          >
            Debug
          </button>
        )}
        <button type="button" className="btn btn--solid" onClick={toggleTree}>
          {assembled ? 'Disperse' : 'Assemble'}
        </button>
      </footer>
    </div>
  );
}
