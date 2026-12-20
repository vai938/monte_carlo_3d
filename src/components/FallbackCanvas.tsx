import { useEffect, useRef } from 'react';
import { useController } from '../app/context';
import type { Simulation } from '../sim/engine';
import { palette } from '../lib/palette';

/**
 * Orthographic projection of the samples onto the x–y plane, for browsers
 * without WebGL. Draws incrementally and redraws fully on resize or a new run.
 */
export function FallbackCanvas() {
  const controller = useController();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let sim: Simulation | null = null;
    let drawn = 0;
    let size = 0;
    let raf = 0;

    const frame = () => {
      const s = Math.min(canvas.clientWidth, canvas.clientHeight) * 0.42;
      return { cx: canvas.clientWidth / 2, cy: canvas.clientHeight / 2, s };
    };

    const redraw = () => {
      const dpr = Math.min(window.devicePixelRatio, 2);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
      const { cx, cy, s } = frame();
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.6;
      if (sim?.estimator.bounding === 'cube') ctx.strokeRect(cx - s, cy - s, 2 * s, 2 * s);
      ctx.beginPath();
      ctx.arc(cx, cy, s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      drawn = 0;
    };

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const current = controller.sim;
      const width = canvas.clientWidth;
      if (current !== sim || width !== size) {
        sim = current;
        size = width;
        redraw();
      }
      const stored = current.stored;
      if (stored === drawn) return;
      const { cx, cy, s } = frame();
      const { positions, insideFlags } = current;
      for (let i = drawn; i < stored; i++) {
        ctx.fillStyle = insideFlags[i] ? palette.hit : palette.miss;
        ctx.fillRect(cx + positions[i * 3] * s - 0.75, cy - positions[i * 3 + 1] * s - 0.75, 1.5, 1.5);
      }
      drawn = stored;
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [controller]);

  return <canvas ref={canvasRef} className="viewport-canvas" aria-hidden="true" />;
}
