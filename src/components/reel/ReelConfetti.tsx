"use client";

// The summit's optional confetti (config.confetti, off by default): a short burst of CSS
// particles. Positions are a pure function of the summit pulse, not a CSS animation, so
// scrubbing and frame-by-frame export show exactly what playback shows.
import { useImperativeHandle, useRef, type Ref } from "react";
import type { ReelFrame } from "@/lib/reel/types";

export type ReelConfettiHandle = { paint(frame: ReelFrame): void };

const COUNT = 28;
const GOLDEN = 2.39996; // radians: spreads the particles evenly without a random source
const PARTICLES = Array.from({ length: COUNT }, (_, i) => ({
  angle: -Math.PI / 2 + Math.sin(i * GOLDEN) * 1.2, // mostly upwards
  speed: 22 + ((i * 37) % 17), // cqw over the burst
  spin: ((i * 53) % 360) - 180,
  hue: i % 3, // accent, lamp white, sky pink
}));

export default function ReelConfetti({ ref }: { ref: Ref<ReelConfettiHandle> }) {
  const box = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    paint(f) {
      const el = box.current;
      if (!el) return;
      const u = f.summit?.pulse ?? 0;
      const live = u > 0 && u < 1;
      el.style.opacity = live ? "1" : "0";
      if (!live) return;
      Array.from(el.children).forEach((child, i) => {
        const p = PARTICLES[i], s = child as HTMLElement;
        const x = Math.cos(p.angle) * p.speed * u, y = Math.sin(p.angle) * p.speed * u + 30 * u * u; // thrown, then falling
        s.style.transform = `translate(${x.toFixed(2)}cqw, ${y.toFixed(2)}cqw) rotate(${(p.spin * u).toFixed(1)}deg)`;
        s.style.opacity = String(1 - u * u);
      });
    },
  }), []);
  return (
    <div className="reel-confetti" ref={box} aria-hidden="true" style={{ opacity: 0 }}>
      {PARTICLES.map((p, i) => <i key={i} className={`reel-confetti-${p.hue}`} />)}
    </div>
  );
}
