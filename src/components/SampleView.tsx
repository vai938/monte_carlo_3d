import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useController, usePrefersReducedMotion, useSnapshot } from '../app/context';
import { DISPLAY_CAPACITY } from '../app/controller';
import { ESTIMATORS } from '../sim/estimators';
import { SampleScene, hasWebGL } from '../scene/SampleScene';
import { formatInt } from '../lib/format';
import { FallbackCanvas } from './FallbackCanvas';

const STEP = Math.PI / 36; // 5°

export function SampleView() {
  const controller = useController();
  const snapshot = useSnapshot();
  const reducedMotion = usePrefersReducedMotion();
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SampleScene | null>(null);
  const [webgl] = useState(hasWebGL);
  const [failed, setFailed] = useState(false);
  const [rotate, setRotate] = useState(!reducedMotion);

  useEffect(() => {
    if (reducedMotion) setRotate(false);
  }, [reducedMotion]);

  useEffect(() => {
    const host = hostRef.current;
    if (!webgl || !host) return;
    try {
      sceneRef.current = new SampleScene(host, () => controller.sim, { autoRotate: rotate });
    } catch {
      setFailed(true);
      return;
    }
    return () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
    // The scene is created once; rotation is synced by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller, webgl]);

  useEffect(() => {
    sceneRef.current?.setAutoRotate(rotate);
  }, [rotate]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => scene.orbit(-STEP, 0),
      ArrowRight: () => scene.orbit(STEP, 0),
      ArrowUp: () => scene.orbit(0, -STEP),
      ArrowDown: () => scene.orbit(0, STEP),
      '+': () => scene.zoom(0.9),
      '=': () => scene.zoom(0.9),
      '-': () => scene.zoom(1.1),
    };
    const action = actions[event.key];
    if (action) {
      event.preventDefault();
      setRotate(false);
      action();
    }
  };

  const estimator = ESTIMATORS[snapshot.estimatorId];
  const useFallback = !webgl || failed;
  const truncated = snapshot.n > DISPLAY_CAPACITY;

  return (
    <figure className="viewport" aria-labelledby="fig1-caption">
      {useFallback ? (
        <FallbackCanvas />
      ) : (
        <div
          ref={hostRef}
          className="viewport-canvas"
          tabIndex={0}
          role="img"
          aria-label={`3D view of ${formatInt(Math.min(snapshot.n, DISPLAY_CAPACITY))} sampled points, ${estimator.summary.toLowerCase()}. Drag or use the arrow keys to rotate. Zoom with the zoom buttons, the plus and minus keys, or control or command with the scroll wheel.`}
          onKeyDown={onKeyDown}
          onPointerDown={() => setRotate(false)}
        />
      )}

      <div className="viewport-legend" aria-hidden="true">
        <span><i className="swatch swatch-hit" />Inside</span>
        <span><i className="swatch swatch-miss" />Outside</span>
      </div>

      {!useFallback && (
        <div className="viewport-tools">
          <button type="button" className="viewport-tool" aria-label="Zoom out" onClick={() => sceneRef.current?.zoom(1.15)}>
            −
          </button>
          <button type="button" className="viewport-tool" aria-label="Zoom in" onClick={() => sceneRef.current?.zoom(0.87)}>
            +
          </button>
          <button type="button" className="viewport-tool" aria-pressed={rotate} onClick={() => setRotate((on) => !on)}>
            {rotate ? 'Stop rotation' : 'Rotate view'}
          </button>
        </div>
      )}

      <figcaption id="fig1-caption" className="viewport-caption">
        <span className="fig-number">Fig. 1</span> {estimator.summary}.
        {useFallback && ' WebGL is not available here, so the points are drawn as a flat projection onto the x–y plane.'}
        {truncated && ` Showing the first ${formatInt(DISPLAY_CAPACITY)} of ${formatInt(snapshot.n)} points; every sample still counts.`}
      </figcaption>
    </figure>
  );
}
