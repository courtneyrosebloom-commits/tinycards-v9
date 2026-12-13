import { useEffect, useState } from 'react';

interface Particle {
  id: number;
  x: number; // -50..50 (% offset from center)
  drift: number; // horizontal drift
  delay: number;
  duration: number;
  color: string;
  size: number;
  shape: 'circle' | 'square' | 'star';
}

const COLORS = ['#fbbf24', '#f59e0b', '#34d399', '#38bdf8', '#f472b6', '#a3e635'];
const SHAPES: Particle['shape'][] = ['circle', 'square', 'star'];

let nextId = 1;

function makeParticles(count: number): Particle[] {
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      id: nextId++,
      x: (Math.random() - 0.5) * 90,
      drift: (Math.random() - 0.5) * 60,
      delay: Math.random() * 0.35,
      duration: 1.1 + Math.random() * 1.1,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      size: 7 + Math.random() * 9,
      shape: SHAPES[Math.floor(Math.random() * SHAPES.length)],
    });
  }
  return out;
}

/**
 * Full-screen celebratory sparkle/confetti burst. Renders for ~2.4s then
 * removes itself. Pure CSS animation — no canvas, no dependencies.
 */
export function Sparkles() {
  const [particles, setParticles] = useState<Particle[]>([]);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setParticles(makeParticles(36));
    setVisible(true);
    const t = setTimeout(() => {
      setVisible(false);
      setParticles([]);
    }, 2600);
    return () => clearTimeout(t);
  }, []);

  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      {particles.map((p) => (
        <span
          key={p.id}
          className="absolute left-1/2 top-1/3 block sparkle-fall"
          style={{
            marginLeft: `${p.x}%`,
            width: p.size,
            height: p.size,
            background: p.shape === 'circle' ? p.color : 'transparent',
            borderRadius: p.shape === 'circle' ? '50%' : undefined,
            border: p.shape === 'square' ? `3px solid ${p.color}` : undefined,
            color: p.shape === 'star' ? p.color : undefined,
            fontSize: p.shape === 'star' ? p.size + 6 : undefined,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            ['--drift' as string]: `${p.drift}px`,
          }}
        >
          {p.shape === 'star' ? '★' : ''}
        </span>
      ))}
    </div>
  );
}
