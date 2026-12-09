import { useEffect, useRef } from 'react';
import { cn } from '../../utils/cn';
import { FEELINGS, hexToRgb, seeded, stabWave, type AnimOut, type FeelingMotion, type InwardPulse, type Point } from './feelings';

/** Ziel eines Partikels in einer bestimmten Gefühlsstufe */
interface LevelTarget {
  x: number;
  y: number;
  rain: boolean;
  sparkle: boolean;
  r: number;
  g: number;
  b: number;
  /** Gruppe (Stachel-Nr.) und Tiefe 0 = außen … 1 = Spitze */
  group: number;
  depth: number;
  /** Größenfaktor */
  size: number;
  /** Zusatzwert für zeitabhängige Formen */
  aux: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  g: number;
  b: number;
  size: number;
  phase: number;
  phase2: number;
  /** Fester Zufallswert je Partikel (0…1) */
  rand: number;
  /** Ziel je Stufe (Index = Stufe) – zwischen zwei Stufen wird gemischt */
  levels: LevelTarget[];
  /** 0…1: vom Mauszeiger angestoßen → kehrt schneller in die Form zurück */
  kick: number;
}

const TAU = Math.PI * 2;
const DAMPING = 0.9;
/** Gesamttempo der Federkraft – klein = langsam, ruhig */
const SPRING_SCALE = 0.35;
const POINTER_RADIUS = 70;
const RAIN_SPEED = 0.16;
/** Wie viel schneller angestoßene Partikel zurückkehren (Vielfaches der Federkraft) */
const KICK_RETURN = 7;
/** Wie schnell dieser Effekt nach dem Anstoßen abklingt (pro Sekunde) */
const KICK_DECAY = 0.9;

/** Ziele aller Stufen für Partikel i vorberechnen (deterministisch) */
function buildLevels(i: number, n: number): LevelTarget[] {
  return FEELINGS.map((f, level) => {
    const rnd = seeded(i * 7919 + level * 104_729 + 17);
    const rain = rnd() < f.motion.rain;
    const sparkle = rnd() < f.motion.sparkle;
    const pt: Point = rain ? { x: -0.55 + rnd() * 1.15, y: 0 } : f.shape(i, n, rnd);
    const colors = f.colors;
    // Feste Farbe aus der Form (z. B. Verlauf Basis → Spitze) oder gewichtet zufällig aus der Palette
    const [r, g, b] =
      pt.rgb ?? hexToRgb(colors[Math.min(colors.length - 1, Math.floor(rnd() ** 1.4 * colors.length))]);
    return {
      x: pt.x,
      y: pt.y,
      rain,
      sparkle,
      r,
      g,
      b,
      group: pt.group ?? 0,
      depth: pt.depth ?? 0,
      size: pt.size ?? 1,
      aux: pt.aux ?? 0,
    };
  });
}

/** Größe der Gruppen beim Abgleich: innerhalb gleicher Winkel wird nach Radius zugeordnet */
const MATCH_CHUNK = 24;

/**
 * Ziele benachbarter Stufen räumlich zuordnen: Partikel i bekommt in Stufe L+1 das Ziel, das seinem
 * Ziel in Stufe L am ehesten entspricht (gleicher Winkel-Rang, darin gleicher Radius-Rang).
 * Ohne das wären die Paare zufällig und Zwischenstufen fielen zu einem Klumpen in der Mitte zusammen.
 */
function matchLevels(particles: Particle[]) {
  const n = particles.length;
  const angle = (t: LevelTarget) => Math.atan2(t.y, t.x);
  const radius = (t: LevelTarget) => Math.hypot(t.x, t.y);
  /** Reihenfolge: nach Winkel sortiert, je Block nach Radius */
  const order = (targets: LevelTarget[]) => {
    const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => angle(targets[a]) - angle(targets[b]));
    for (let s = 0; s < n; s += MATCH_CHUNK) {
      const chunk = idx.slice(s, s + MATCH_CHUNK).sort((a, b) => radius(targets[a]) - radius(targets[b]));
      for (let j = 0; j < chunk.length; j++) idx[s + j] = chunk[j];
    }
    return idx;
  };
  for (let level = 1; level < FEELINGS.length; level++) {
    const prev = order(particles.map((p) => p.levels[level - 1]));
    const cur = particles.map((p) => p.levels[level]);
    const next = order(cur);
    for (let r = 0; r < n; r++) particles[prev[r]].levels[level] = cur[next[r]];
  }
}

/** Zwischen zwei Punkten über Winkel und Radius mischen → Zwischenformen bleiben gefüllt statt einzuschrumpfen */
function polarLerp(ax: number, ay: number, bx: number, by: number, f: number, out: { x: number; y: number }) {
  const ra = Math.hypot(ax, ay);
  const rb = Math.hypot(bx, by);
  if (ra < 0.02 || rb < 0.02) {
    out.x = ax + (bx - ax) * f;
    out.y = ay + (by - ay) * f;
    return;
  }
  const pa = Math.atan2(ay, ax);
  let d = Math.atan2(by, bx) - pa;
  if (d > Math.PI) d -= TAU;
  else if (d < -Math.PI) d += TAU;
  const r = ra + (rb - ra) * f;
  const p = pa + d * f;
  out.x = Math.cos(p) * r;
  out.y = Math.sin(p) * r;
}

/** Weiche Kurve, damit Zwischenformen nicht „matschig“ wirken */
const smooth = (f: number) => f * f * (3 - 2 * f);

/**
 * Radialer Faktor eines Stichs (<1 = nach innen) inkl. Zittern.
 * `rand` (0…1, je Partikel fest) lässt Partikel unterschiedlich weit mitzucken → zackig statt geometrisch.
 */
function stabFactor(pulse: InwardPulse, stab: number, t: number, rand: number, depth: number, calm: number): number {
  if (stab <= 0) return 1;
  const reach = (1 + (pulse.tipReach - 1) * depth) * (1 - pulse.jag / 2 + rand * pulse.jag);
  const tremor = Math.sin(t * (55 + rand * 40) + rand * 40) * pulse.tremor * stab * calm;
  return 1 - pulse.amplitude * stab * reach * calm + tremor;
}

/**
 * Partikel-Morphing auf Canvas. `value` ist stufenlos (0 … FEELINGS.length-1):
 * Zwischen zwei Stufen werden Form, Farbe und Bewegung fließend gemischt.
 */
export function ParticleMorph({ value, className }: { value: number; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const maxLevel = FEELINGS.length - 1;
    let w = 0;
    let h = 0;
    const pointer = { x: -9999, y: -9999 };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Partikel anlegen (zufällig verstreut → fließen langsam in die erste Form)
    const count = w < 520 ? 1600 : 3200;
    // Deckkraft an die Partikelzahl anpassen (glow-Werte sind auf ~1700 Partikel abgestimmt)
    const density = Math.sqrt(1700 / count);
    const rnd = seeded(42);
    const particles: Particle[] = Array.from({ length: count }, (_, i) => {
      const levels = buildLevels(i, count);
      const start = levels[Math.round(valueRef.current)];
      return {
        x: rnd() * w,
        y: rnd() * h,
        vx: 0,
        vy: 0,
        r: start.r,
        g: start.g,
        b: start.b,
        size: 0.7 + rnd() ** 2 * 1.6,
        phase: rnd() * TAU,
        phase2: rnd() * TAU,
        rand: rnd(),
        levels,
        kick: 0,
      };
    });
    matchLevels(particles);
    // Farbe der Startstufe nach dem Abgleich übernehmen
    for (const p of particles) {
      const start = p.levels[Math.round(valueRef.current)];
      p.r = start.r;
      p.g = start.g;
      p.b = start.b;
    }

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
    };
    const onLeave = () => {
      pointer.x = pointer.y = -9999;
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);

    // Eigener Drehwinkel je Stufe → Wolke/Träne bleiben gerade, Blüte/Sonne drehen sich
    const angles = FEELINGS.map(() => 0);
    let raf = 0;
    let last = performance.now();
    const scratch: AnimOut = { x: 0, y: 0 };
    const mixed = { x: 0, y: 0 };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const calm = reduced ? 0.3 : 1;

      // Stufenloser Wert → zwei Nachbarstufen + Mischanteil
      const v = Math.max(0, Math.min(maxLevel, valueRef.current));
      const i0 = Math.min(maxLevel - 1, Math.floor(v));
      const i1 = i0 + 1;
      const f = smooth(v - i0);
      const m0 = FEELINGS[i0].motion;
      const m1 = FEELINGS[i1].motion;
      const mix = (k: keyof FeelingMotion) => m0[k] + (m1[k] - m0[k]) * f;
      const wobble = mix('wobble') * calm * 6;
      const wobbleSpeed = mix('wobbleSpeed');
      const glow = mix('glow') * density;
      const k = mix('spring') * SPRING_SCALE * (dt * 60);

      FEELINGS.forEach((fl, idx) => (angles[idx] += fl.motion.rotation * calm * dt));
      const pulseOf = (m: FeelingMotion) => 1 + Math.sin(t * m.pulseSpeed * TAU * 0.25) * m.pulse * calm;
      const p0 = pulseOf(m0);
      const p1 = pulseOf(m1);
      const gf0 = m0.groupFloat * calm;
      const gf1 = m1.groupFloat * calm;
      // Zeitabhängige Formen (z. B. wabernde Formen bei „Ok“)
      const anim0 = FEELINGS[i0].animate;
      const anim1 = FEELINGS[i1].animate;
      const direct0 = !!FEELINGS[i0].animateDirect;
      const direct1 = !!FEELINGS[i1].animateDirect;
      const inward0 = FEELINGS[i0].inwardPulse;
      const inward1 = FEELINGS[i1].inwardPulse;
      const stabCache0 = new Map<number, number>();
      const stabCache1 = new Map<number, number>();
      const stabOf = (pulse: InwardPulse, cache: Map<number, number>, group: number) => {
        let v = cache.get(group);
        if (v === undefined) cache.set(group, (v = stabWave(pulse, t, group)));
        return v;
      };
      const c0 = Math.cos(angles[i0]);
      const s0 = Math.sin(angles[i0]);
      const c1 = Math.cos(angles[i1]);
      const s1 = Math.sin(angles[i1]);

      const cx = w / 2;
      const cy = h / 2;
      // Formen so groß wie möglich: senkrecht reichen sie bis ±0,86, waagrecht (Schmetterling) bis ±0,99 –
      // mit etwas Rand für Pulsieren/Stechen bleibt alles innerhalb der Fläche
      const S = Math.min(h * 0.53, w * 0.47);
      const colorLerp = 1 - Math.pow(0.25, dt);

      // Leichte Nachzieh-Spur statt hartem Löschen
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';


      for (const p of particles) {
        const a = p.levels[i0];
        const b = p.levels[i1];

        // Position je Stufe (Regen fällt, sonst gedrehte/pulsierende Form)
        let stab0 = 0;
        let stab1 = 0;
        let ip0 = 1;
        let ip1 = 1;
        let rainAlpha0 = 1;
        let rainAlpha1 = 1;
        let shade0 = 1;
        let shade1 = 1;
        let move0x = 0;
        let move0y = 0;
        let move1x = 0;
        let move1y = 0;
        let ax: number, ay: number, bx: number, by: number;
        const fall = (t * RAIN_SPEED * calm + p.phase / TAU) % 1;
        if (a.rain) {
          ax = a.x;
          ay = -0.04 + fall * 0.92;
          rainAlpha0 = Math.sin(fall * Math.PI);
        } else {
          stab0 = inward0 ? stabOf(inward0, stabCache0, a.group) : 0;
          ip0 = inward0 ? stabFactor(inward0, stab0, t, p.rand, a.depth, calm) : 1;
          let sx = a.x;
          let sy = a.y;
          if (anim0) {
            scratch.shade = undefined;
            anim0(a, t * calm, scratch);
            sx = scratch.x;
            sy = scratch.y;
            shade0 = scratch.shade ?? 1;
          }
          if (direct0) {
            // Feder zielt auf die ruhende Form, die Bewegung wird beim Zeichnen direkt addiert
            const mx = sx - a.x;
            const my = sy - a.y;
            move0x = (mx * c0 - my * s0) * p0;
            move0y = (mx * s0 + my * c0) * p0;
            sx = a.x;
            sy = a.y;
          }
          ax = (sx * c0 - sy * s0) * p0;
          ay = (sx * s0 + sy * c0) * p0;
        }
        if (b.rain) {
          bx = b.x;
          by = -0.04 + fall * 0.92;
          rainAlpha1 = Math.sin(fall * Math.PI);
        } else {
          stab1 = inward1 ? stabOf(inward1, stabCache1, b.group) : 0;
          ip1 = inward1 ? stabFactor(inward1, stab1, t, p.rand, b.depth, calm) : 1;
          let sx = b.x;
          let sy = b.y;
          if (anim1) {
            scratch.shade = undefined;
            anim1(b, t * calm, scratch);
            sx = scratch.x;
            sy = scratch.y;
            shade1 = scratch.shade ?? 1;
          }
          if (direct1) {
            // Feder zielt auf die ruhende Form, die Bewegung wird beim Zeichnen direkt addiert
            const mx = sx - b.x;
            const my = sy - b.y;
            move1x = (mx * c1 - my * s1) * p1;
            move1y = (mx * s1 + my * c1) * p1;
            sx = b.x;
            sy = b.y;
          }
          bx = (sx * c1 - sy * s1) * p1;
          by = (sx * s1 + sy * c1) * p1;
        }

        // Teilstücke schweben als Ganzes (je Gruppe eigene, langsame Bahn)
        if (gf0 > 0 && !a.rain) {
          ax += Math.sin(t * 0.31 + a.group * 2.1) * gf0;
          ay += Math.cos(t * 0.23 + a.group * 1.7) * gf0;
        }
        if (gf1 > 0 && !b.rain) {
          bx += Math.sin(t * 0.31 + b.group * 2.1) * gf1;
          by += Math.cos(t * 0.23 + b.group * 1.7) * gf1;
        }

        polarLerp(ax, ay, bx, by, f, mixed);
        const nx = mixed.x + Math.sin(t * wobbleSpeed + p.phase) * wobble;
        const ny = mixed.y + Math.cos(t * wobbleSpeed * 1.3 + p.phase2) * wobble;
        const gx = cx + nx * S;
        const gy = cy + ny * S;

        // Regentropfen, die unten neu beginnen, springen direkt nach oben (kein Hochfliegen)
        const isRain = (f < 0.5 ? a : b).rain;
        if (isRain && fall < 0.02 && Math.abs(gy - p.y) > 40) {
          p.x = gx;
          p.y = gy;
          p.vx = p.vy = 0;
        }

        // Vom Zeiger angestoßene Partikel ziehen sich zügig wieder zusammen
        p.kick = Math.max(0, p.kick - KICK_DECAY * dt);
        const kp = (isRain ? k * 4 : k) * (1 + p.kick * KICK_RETURN);
        p.vx += (gx - p.x) * kp;
        p.vy += (gy - p.y) * kp;

        // Zeiger schiebt Partikel sanft weg
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < POINTER_RADIUS * POINTER_RADIUS && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const force = (1 - d / POINTER_RADIUS) * 0.9;
          p.vx += (dx / d) * force;
          p.vy += (dy / d) * force;
          p.kick = 1;
        }

        p.vx *= DAMPING;
        p.vy *= DAMPING;
        p.x += p.vx;
        p.y += p.vy;

        // Farbe: Mischung der beiden Stufen, weich nachgezogen
        p.r += (a.r + (b.r - a.r) * f - p.r) * colorLerp;
        p.g += (a.g + (b.g - a.g) * f - p.g) * colorLerp;
        p.b += (a.b + (b.b - a.b) * f - p.b) * colorLerp;

        // Tiefe (3D-Formen): Rückseite dunkler und kleiner
        const shade = shade0 + (shade1 - shade0) * f;
        let alpha = glow * (rainAlpha0 + (rainAlpha1 - rainAlpha0) * f) * shade;
        let size = p.size * (a.size + (b.size - a.size) * f) * (0.55 + 0.45 * shade);
        // Beim Stich glüht die Spitze schmerzhaft auf
        const flash =
          (inward0 ? stab0 * a.depth * inward0.flash * (1 - f) : 0) + (inward1 ? stab1 * b.depth * inward1.flash * f : 0);
        if (flash > 0) {
          size += flash * 1.4;
          alpha = Math.min(1, alpha + flash * 0.6);
        }
        const sparkle = (a.sparkle ? 1 - f : 0) + (b.sparkle ? f : 0);
        if (sparkle > 0) {
          const s = Math.max(0, Math.sin(t * 1.1 + p.phase)) ** 10 * sparkle;
          size += s * 1.6;
          alpha = Math.min(1, alpha + s * 0.5);
        }

        ctx.fillStyle = `rgba(${p.r | 0},${p.g | 0},${p.b | 0},${alpha})`;
        // Stich wirkt direkt (an der weichen Feder vorbei) → ruckartig statt verschliffen
        // Direkt gezeichnete Bewegung (animateDirect), nach Mischanteil der Stufen
        const offX = (ax * (ip0 - 1) * (1 - f) + bx * (ip1 - 1) * f + move0x * (1 - f) + move1x * f) * S;
        const offY = (ay * (ip0 - 1) * (1 - f) + by * (ip1 - 1) * f + move0y * (1 - f) + move1y * f) * S;
        ctx.beginPath();
        ctx.arc(p.x + offX, p.y + offY, size, 0, TAU);
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return <canvas ref={canvasRef} className={cn('block h-full w-full touch-pan-y', className)} aria-hidden />;
}
