/**
 * InnerFeeling – Gefühlsstufen mit passender Partikel-Form, Farbe und Bewegung.
 *
 * Bildsprache: von scharfen, nach innen stechenden Stacheln (Stufe „Schlecht“)
 * über ineinanderliegende, wabernde Formen und einen ruhigen Ring aus Partikeln zu einem weichen, abgerundeten Dreieck (gut) und zum Schmetterling (sehr gut).
 *
 * Koordinaten der Formen: normiert auf ca. [-1, 1], y zeigt nach unten (Canvas).
 */

export interface Point {
  x: number;
  y: number;
  /** Optional: Gruppe (z. B. Stachel-Nr.) – für gruppenweise versetzte Animation */
  group?: number;
  /** Optional: 0 = Außenkante/Basis … 1 = Spitze */
  depth?: number;
  /** Optional: Größenfaktor des Partikels (1 = normal) */
  size?: number;
  /** Optional: feste Farbe (überschreibt `colors`) */
  rgb?: [number, number, number];
  /** Optional: freier Zusatzwert je Partikel (z. B. Linien-Versatz für `animate`) */
  aux?: number;
}

/** Eingabe für zeitabhängige Formen (Werte, die `shape` für das Partikel geliefert hat) */
export interface AnimPoint {
  x: number;
  y: number;
  group: number;
  depth: number;
  aux: number;
}

/** Ausgabe zeitabhängiger Formen; `shade` (0…1) dimmt Partikel, z. B. auf der Rückseite einer 3D-Form */
export interface AnimOut {
  x: number;
  y: number;
  shade?: number;
}

/**
 * Schmerzhaftes Stechen nach innen (nur „Schlecht“, unterste Stufe): jeder Stachel sticht zu zufälligen
 * Zeitpunkten ruckartig zu (kein Takt), verharrt zitternd und zieht sich langsam zurück.
 */
export interface InwardPulse {
  /** Wie weit ein Stich nach innen zieht (Anteil des Radius) */
  amplitude: number;
  /** Spitzen stechen um diesen Faktor weiter nach innen als die Basis */
  tipReach: number;
  /** Durchschnittliche Stiche pro Sekunde je Stachel (zufällig verteilt) */
  eventRate: number;
  /** Zittern während des Stichs (Anteil des Radius) */
  tremor: number;
  /** Aufglühen der Spitze beim Stich (0…1) */
  flash: number;
  /** Wie ungleichmäßig die Partikel eines Stachels mitzucken (0 = alle gleich) */
  jag: number;
}

const easeOutCubic = (x: number) => 1 - (1 - Math.min(1, x)) ** 3;
const easeInOutSine = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;

/** Zeitraster, in dem zufällig Stiche ausgelöst werden (s) */
const STAB_SLOT = 0.15;
/** So viele Raster zurückblicken (deckt die längste Stich-Dauer ab) */
const STAB_LOOKBACK = 14;

/**
 * Stärke der Stiche (0 … ~1.4) für Stachel `group` zur Zeit t.
 * Stiche entstehen zufällig (wie Regentropfen): in jedem Zeitraster mit Wahrscheinlichkeit
 * eventRate·STAB_SLOT, mit zufälligem Startversatz, Stärke, Haltezeit und Rückzugsdauer.
 * Überlappende Stiche addieren sich (Doppelstiche).
 */
export function stabWave(pulse: InwardPulse, t: number, group: number): number {
  const chance = pulse.eventRate * STAB_SLOT;
  const slot = Math.floor(t / STAB_SLOT);
  let v = 0;
  for (let k = 0; k < STAB_LOOKBACK; k++) {
    const sl = slot - k;
    const r = seeded(sl * 7919 + group * 104_729 + 11);
    if (r() > chance) continue;
    const start = (sl + r()) * STAB_SLOT;
    const dt = t - start;
    if (dt < 0) continue;
    const attack = 0.32 + r() * 0.22;
    const hold = 0.03 + r() * 0.14;
    const recoil = 0.45 + r() * 1.1;
    const intensity = 0.45 + r() ** 0.7 * 0.95;
    let e: number;
    if (dt < attack) e = easeOutCubic(dt / attack);
    else if (dt < attack + hold) e = 1;
    else if (dt < attack + hold + recoil) e = 1 - easeInOutSine((dt - attack - hold) / recoil);
    else continue;
    v += e * intensity;
  }
  return Math.min(1.4, v);
}

export interface FeelingMotion {
  /** Zittern/Schweben um den Zielpunkt (normierte Einheiten) */
  wobble: number;
  /** Tempo des Schwebens */
  wobbleSpeed: number;
  /** Drehung der Form (rad/s) */
  rotation: number;
  /** Atmen/Pulsieren der Größe (Anteil) */
  pulse: number;
  pulseSpeed: number;
  /** Federkraft zum Zielpunkt – höher = lebendiger, schneller */
  spring: number;
  /** Anteil der Partikel, die als Regen fallen (nur Wolke) */
  rain: number;
  /** Anteil der Partikel, die funkeln (aufblitzen) */
  sparkle: number;
  /** Deckkraft der Partikel – dichte Formen niedriger, sonst überstrahlen sie ins Weiße */
  glow: number;
  /** Ganze Teilstücke (z. B. Splitter) schweben als Einheit leicht umher (Anteil des Radius) */
  groupFloat: number;
}

export interface Feeling {
  label: string;
  /** Kurzer, freundlicher Satz unter dem Label */
  caption: string;
  /** Partikelfarben – jedes Partikel bekommt eine davon (gewichtet nach Reihenfolge) */
  colors: string[];
  /** Akzentfarbe für Slider & Label */
  accent: string;
  /** Erzeugt einen Punkt der Form für Partikel i von n (rnd = deterministischer Zufall 0..1) */
  shape: (i: number, n: number, rnd: () => number) => Point;
  motion: FeelingMotion;
  inwardPulse?: InwardPulse;
  /**
   * Optional: zeitabhängige Form. Berechnet den Zielpunkt zur Zeit t neu (schreibt in `out`).
   * Damit können sich Formen ständig verändern statt nur zu atmen/drehen.
   */
  animate?: (pt: AnimPoint, t: number, out: AnimOut) => void;
  /**
   * Optional: die Bewegung aus `animate` direkt zeichnen statt über die Feder (z. B. Flügelschlag).
   * Die Partikel federn dann nur zur ruhenden Form – Übergänge bleiben so weich wie bei den anderen
   * Stufen, die Bewegung selbst trotzdem scharf (kein Verschmieren, kein Nachfedern).
   */
  animateDirect?: boolean;
}

const TAU = Math.PI * 2;

/* ---------------- Formen ---------------- */

/*
 * Stacheln nach innen: zufällig erzeugte, jeweils andere Dreiecke (fester Seed → immer gleich).
 * - unregelmäßige Abstände und Breiten
 * - Basisecken auf unterschiedlichen Radien → Außenkontur nicht rund, schiefe Basis
 * - teils schmale, spitze Stacheln, teils gedrungene, stumpfwinklige Dreiecke
 */
type Vec = { x: number; y: number };
interface Spike {
  /** Ecken: Basis links, Basis rechts, Spitze (innen) */
  a: Vec;
  b: Vec;
  tip: Vec;
  /** Radien für die Tiefe (0 = Basis … 1 = Spitze) */
  baseR: number;
  tipR: number;
}

const SPIKE_COUNT = 15;
const SPIKE_SCALE = 0.9;

const polar = (angle: number, r: number): Vec => ({ x: Math.cos(angle) * r * SPIKE_SCALE, y: Math.sin(angle) * r * SPIKE_SCALE });

const SPIKES: Spike[] = (() => {
  const rnd = seeded(20_251_208);
  const deg = Math.PI / 180;
  // Kreis zufällig in Sektoren teilen
  const weights = Array.from({ length: SPIKE_COUNT }, () => 0.45 + rnd() * 1.4);
  const total = weights.reduce((x, y) => x + y, 0);
  let angle = rnd() * Math.PI * 2;
  return weights.map((w, i) => {
    const sector = (w / total) * Math.PI * 2;
    const gap = (3 + rnd() * 6) * deg;
    const left = angle + gap / 2;
    const right = angle + sector - gap / 2;
    angle += sector;

    const rL = 0.58 + rnd() * 0.42;
    const rR = 0.58 + rnd() * 0.42;
    // Stumpfe Dreiecke gleichmäßig über den Kreis verteilt (jedes dritte) → überall auch lange Stacheln
    const obtuse = i % 3 === 1;
    // Stumpf: Spitze bleibt weit außen und sitzt nah an einer Basisecke
    const tipR = obtuse ? 0.36 + rnd() * 0.18 : 0.1 + rnd() * 0.22;
    const lean = obtuse ? (rnd() < 0.5 ? 0.08 + rnd() * 0.12 : 0.8 + rnd() * 0.12) : 0.2 + rnd() * 0.6;
    const tipAngle = left + (right - left) * lean;
    return {
      a: polar(left, rL),
      b: polar(right, rR),
      tip: polar(tipAngle, tipR),
      baseR: Math.max(rL, rR) * SPIKE_SCALE,
      tipR: tipR * SPIKE_SCALE,
    };
  });
})();

const triArea = (s: Spike) => Math.abs((s.b.x - s.a.x) * (s.tip.y - s.a.y) - (s.tip.x - s.a.x) * (s.b.y - s.a.y)) / 2;

/** Partikel nach Fläche auf die Stacheln verteilen (große Stacheln bekommen mehr) */
const SPIKE_WEIGHTS = (() => {
  const areas = SPIKES.map(triArea);
  const total = areas.reduce((a, b) => a + b, 0);
  let acc = 0;
  return areas.map((a) => (acc += a / total));
})();

const SPIKE_COLORS = {
  base: hexToRgb('#6E0000'),
  mid: hexToRgb('#C80000'),
  tip: hexToRgb('#FF0000'),
};

function lerpRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

const lerpVec = (p: Vec, q: Vec, t: number): Vec => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });

/**
 * Punkt in einem Stachel-Dreieck: dicht an den Kanten und an der Spitze, sonst flächig gefüllt.
 */
function spikes(_i: number, _n: number, rnd: () => number): Point {
  const pickSpike = rnd();
  const group = Math.max(0, SPIKE_WEIGHTS.findIndex((w) => pickSpike <= w));
  const sp = SPIKES[group];

  let pt: Vec;
  const pick = rnd();
  if (pick < 0.42) {
    // Kanten (Spitze–Basis links, Spitze–Basis rechts, Basis), leicht nach innen versetzt
    const e = rnd();
    const [p, q] = e < 0.4 ? [sp.tip, sp.a] : e < 0.8 ? [sp.tip, sp.b] : [sp.a, sp.b];
    const onEdge = lerpVec(p, q, rnd());
    const centroid = { x: (sp.a.x + sp.b.x + sp.tip.x) / 3, y: (sp.a.y + sp.b.y + sp.tip.y) / 3 };
    pt = lerpVec(onEdge, centroid, rnd() ** 3 * 0.12);
  } else if (pick < 0.56) {
    // Spitze verdichten
    const base = lerpVec(sp.a, sp.b, rnd());
    pt = lerpVec(sp.tip, base, rnd() ** 2 * 0.3);
  } else {
    // Flächig (gleichverteilt im Dreieck)
    let u = rnd();
    let v = rnd();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    pt = { x: sp.a.x + (sp.b.x - sp.a.x) * u + (sp.tip.x - sp.a.x) * v, y: sp.a.y + (sp.b.y - sp.a.y) * u + (sp.tip.y - sp.a.y) * v };
  }

  const r = Math.hypot(pt.x, pt.y);
  const depth = Math.max(0, Math.min(1, (sp.baseR - r) / Math.max(0.01, sp.baseR - sp.tipR)));
  const rgb = depth < 0.5 ? lerpRgb(SPIKE_COLORS.base, SPIKE_COLORS.mid, depth * 2) : lerpRgb(SPIKE_COLORS.mid, SPIKE_COLORS.tip, (depth - 0.5) * 2);
  return { x: pt.x, y: pt.y, group, depth, size: 1 - depth * 0.45, rgb };
}

/*
 * „Ok“ – Ring aus Partikeln: die meisten liegen dicht am Rand (nach innen weich auslaufend),
 * einige wenige lösen sich, wandern langsam nach innen und verblassen dabei.
 * Licht von unten links: dort ist der Ring etwas heller. Der Ring dreht sich sehr langsam.
 */
const RING_RADIUS = 0.8;
/** Wie weit der Ring nach innen reicht (Anteil des Radius) */
const RING_THICKNESS = 0.38;
/** Anteil der dickeren Partikel */
const RING_BIG = 0.14;
/** Anteil der Partikel, die nach innen wandern */
const RING_DRIFTERS = 0.12;
/** Richtung des Lichts (Bildschirm: y nach unten) → unten links */
const RING_LIGHT_ANGLE = (135 * Math.PI) / 180;

/** Startpunkt: group 0 = Ring, 1 = wandert nach innen; depth = Abstand vom Rand bzw. Phase; aux = Winkel 0…1 */
function ring(_i: number, _n: number, rnd: () => number): Point {
  const drifter = rnd() < RING_DRIFTERS;
  const group = drifter ? 1 : 0;
  // Ring: dicht am Rand, wenige weiter innen (Potenz → langer, dünner Auslauf nach innen)
  const depth = drifter ? rnd() : rnd() ** 2.4 * RING_THICKNESS;
  const aux = rnd();
  const out: AnimOut = { x: 0, y: 0 };
  animateRing({ x: 0, y: 0, group, depth, aux }, 0, out);
  // Überwiegend feine Punkte, dazwischen einige dickere (wie bei den anderen Formen)
  const size = rnd() < RING_BIG ? 1.25 + rnd() * 0.45 : drifter ? 0.7 : 0.6;
  return { x: out.x, y: out.y, group, depth, aux, size };
}

function animateRing(pt: AnimPoint, t: number, out: AnimOut) {
  const a = pt.aux * TAU + t * 0.03;
  // Licht: unten links heller, gegenüber gedämpft
  const light = 0.45 + 0.55 * ((1 + Math.cos(a - RING_LIGHT_ANGLE)) / 2);
  let inset: number;
  let fade: number;
  if (pt.group === 1) {
    // Wandert in ~14 s vom Rand bis etwa zur Hälfte des Radius, blendet ein und verblasst
    const u = (t / 14 + pt.depth) % 1;
    inset = u * 0.55;
    fade = Math.min(1, u / 0.12) * (1 - u) ** 1.6;
  } else {
    inset = pt.depth;
    fade = 1 - (pt.depth / RING_THICKNESS) * 0.75;
  }
  const r = RING_RADIUS * (1 - inset);
  out.x = Math.cos(a) * r;
  out.y = Math.sin(a) * r;
  out.shade = Math.max(0.02, Math.min(1, fade * light));
}

/*
 * „Schlecht“: drei ineinanderliegende, organisch abgerundete Formen (keine reinen Kreise),
 * die ständig langsam wabern – Kontur verformt sich, Formen drehen gegeneinander, Mitten driften.
 * Unten bleiben sie rund, nach oben links werden sie zunehmend verformt (DEFORM_ANGLE).
 * Jede Form: Radius r(θ, t) = R · (1 + Σ Wellen), Wellen mit eigener Frequenz, Phase und Tempo.
 */
interface Blob {
  /** Grundradius und Mittelpunkt */
  r: number;
  cx: number;
  cy: number;
  /** Wellen der Kontur: [Anzahl Ausbuchtungen, Stärke, Phase, Tempo rad/s] */
  waves: Array<[number, number, number, number]>;
  /** Eigene Drehung (rad/s) und Drift der Mitte */
  spin: number;
  drift: number;
  /** Partikel-Anteil */
  weight: number;
  /** Max. Ausbeulung (±) – weich begrenzt, damit sich die Formen nicht berühren */
  span: number;
}

const BLOBS: Blob[] = [
  { r: 0.8, cx: 0, cy: 0, waves: [[2, 0.025, 0.3, 0.18], [3, 0.018, 1.7, -0.22]], spin: 0.03, drift: 0.006, weight: 0.4, span: 0.07 },
  { r: 0.55, cx: -0.02, cy: 0.02, waves: [[2, 0.06, 2.1, -0.26], [3, 0.035, 0.4, 0.31], [5, 0.012, 1.1, 0.4]], spin: -0.05, drift: 0.01, weight: 0.33, span: 0.08 },
  { r: 0.3, cx: 0.02, cy: -0.02, waves: [[2, 0.09, 4.0, 0.34], [3, 0.055, 2.6, -0.29], [4, 0.02, 0.9, 0.45]], spin: 0.07, drift: 0.014, weight: 0.27, span: 0.07 },
];

const BLOB_WEIGHTS = (() => {
  let acc = 0;
  return BLOBS.map((b) => (acc += b.weight));
})();

/** Startpunkte: Form-Nr. (group), Winkel 0…1 (depth), Linien-Versatz (aux) */
function blobs(_i: number, _n: number, rnd: () => number): Point {
  const pick = rnd() * BLOB_WEIGHTS[BLOB_WEIGHTS.length - 1];
  const group = Math.max(0, BLOB_WEIGHTS.findIndex((w) => pick <= w));
  const depth = rnd();
  // Kräftige Linien (Außenform etwas dicker)
  const aux = (rnd() - 0.5) * (group === 0 ? 0.055 : 0.045);
  const out = { x: 0, y: 0 };
  animateBlobs({ x: 0, y: 0, group, depth, aux }, 0, out);
  return { x: out.x, y: out.y, group, depth, aux };
}

/** Richtung der stärksten Verformung: oben links (Canvas: y nach unten) */
const DEFORM_ANGLE = (-135 * Math.PI) / 180;
/** Verstärkung der Wellen, da sie unten fast ganz ausgeblendet werden */
const DEFORM_BOOST = 2.6;

/**
 * Unregelmäßiger, beklemmender „Herzschlag“ (0 … ~1.3) je Form: kein fester Takt, mal ein
 * einzelner, mal ein doppelter Schlag, mal eine Pause – ruckartiges Zusammenziehen, zähes Lösen.
 */
const BEAT_SLOT = 1.05;
function beatWave(t: number, seed: number): number {
  const slot = Math.floor(t / BEAT_SLOT);
  let v = 0;
  for (let k = 0; k < 3; k++) {
    const sl = slot - k;
    const r = seeded(sl * 6_151 + seed * 92_821 + 3);
    if (r() > 0.78) continue; // Aussetzer
    const start = (sl + r() * 0.45) * BEAT_SLOT;
    const strength = 0.6 + r() * 0.5;
    const double = r() < 0.45;
    const gap = 0.2 + r() * 0.12;
    for (const [s0, amp] of double ? [[start, strength], [start + gap, strength * 0.75]] : [[start, strength]]) {
      const dt = t - s0;
      if (dt < 0) continue;
      // Schneller Anstieg (~70 ms), langsames Abklingen
      v += amp * (dt < 0.07 ? dt / 0.07 : Math.exp(-(dt - 0.07) * 3.2));
    }
  }
  return Math.min(1.3, v);
}

/** Tempo der Wellen – schneller als ruhiges Wabern → unruhig */
const BLOB_TEMPO = 1.8;

function animateBlobs(pt: AnimPoint, t: number, out: AnimOut) {
  const b = BLOBS[pt.group] ?? BLOBS[0];
  const th = pt.depth * TAU;
  const a = th + t * b.spin;
  // Jede Form schlägt in ihrem eigenen Rhythmus → nie im Gleichklang
  const beat = beatWave(t, pt.group);
  // Maske: 1 oben links … ~0 unten → unten rund, oben links verformt (am Bildschirmwinkel, dreht nicht mit)
  const mask = ((1 + Math.cos(a - DEFORM_ANGLE)) / 2) ** 2 * DEFORM_BOOST;
  // Beim Schlag verformt sich die Kontur rundum (nicht nur oben links) und deutlich stärker – Helligkeit bleibt gleich
  const warp = mask * (1 + beat * 0.8) + beat * 0.9;
  let k = 1;
  for (const [n, amp, phase, speed] of b.waves) k += amp * warp * Math.sin(n * th + phase + t * speed * BLOB_TEMPO);
  // Feines, nervöses Kräuseln, das beim Schlag aufflackert
  k += (0.006 + beat * 0.02) * Math.sin(9 * th + t * 2.3 + pt.group * 1.3);
  // Weich begrenzen (tanh): große Ausbeulungen werden sanft gestaucht statt abgeschnitten
  const span = b.span * (1 + beat * 0.5);
  const base = b.r * (1 - beat * 0.09);
  const r = base + span * Math.tanh((b.r * k - b.r) / span) + pt.aux;
  const cx = b.cx + Math.sin(t * 0.21 + pt.group * 1.9) * b.drift;
  const cy = b.cy + Math.cos(t * 0.17 + pt.group * 2.3) * b.drift;
  out.x = cx + Math.cos(a) * r;
  out.y = cy + Math.sin(a) * r;
}

/*
 * „Sehr gut“ – Schmetterling in der Pose der Vorlage: große, spitz nach oben außen zeigende Oberflügel,
 * kleinere, schräg nach unten zeigende Unterflügel, dazwischen eine Kerbe; schmaler, langer Körper.
 * Flügel als zusammenhängende, abgerundete Fläche (keine Einzelflächen) mit weichem Rand, nach außen heller.
 * Bewegung: ruhiger Flügelschlag (Flügel klappen um die Körperachse) und leichtes Schweben.
 */

/** Umriss des rechten Flügels in Bild-Koordinaten der Vorlage (Mitte x = 243, y = 195), im Uhrzeigersinn */
const WING_OUTLINE_PX: Array<[number, number]> = [
  [252, 200], // Ansatz oben am Körper
  [380, 58], // Oberflügel: Spitze oben
  [458, 64],
  [462, 165], // Außenkante
  [448, 192],
  [392, 224], // Kerbe zwischen Ober- und Unterflügel
  [420, 236],
  [438, 292], // Unterflügel: Spitze außen
  [388, 334],
  [326, 344], // Unterflügel: Spitze unten
  [262, 300],
  [250, 240], // Ansatz unten am Körper
];
const BUTTERFLY_SCALE = 230;
/** Abstand der Flügel vom Körper (normiert) */
const WING_GAP = 0.025;

/** Geschlossenen Umriss abrunden (Chaikin): jede Ecke wird durch zwei Punkte ersetzt → weiche Bögen */
function roundOutline(pts: Vec[], iterations: number): Vec[] {
  let out = pts;
  for (let it = 0; it < iterations; it++) {
    out = out.flatMap((p, i) => {
      const q = out[(i + 1) % out.length];
      return [lerpVec(p, q, 0.25), lerpVec(p, q, 0.75)];
    });
  }
  return out;
}

const WING: Vec[] = roundOutline(
  WING_OUTLINE_PX.map(([px, py]) => ({ x: (px - 243) / BUTTERFLY_SCALE + WING_GAP, y: (py - 195) / BUTTERFLY_SCALE })),
  4,
);
const WING_EDGES = WING.map((p, i) => [p, WING[(i + 1) % WING.length]] as const);
const WING_EDGE_WEIGHTS = (() => {
  const lens = WING_EDGES.map(([a, b]) => Math.hypot(b.x - a.x, b.y - a.y));
  const total = lens.reduce((a, b) => a + b, 0);
  let acc = 0;
  return lens.map((l) => (acc += l / total));
})();
const WING_BOUNDS = {
  minX: Math.min(...WING.map((p) => p.x)),
  maxX: Math.max(...WING.map((p) => p.x)),
  minY: Math.min(...WING.map((p) => p.y)),
  maxY: Math.max(...WING.map((p) => p.y)),
};

/** Punkt-in-Polygon (Strahl-Test) – der Flügel ist nicht konvex */
function insideWing(x: number, y: number): boolean {
  let inside = false;
  for (const [a, b] of WING_EDGES) {
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

const BUTTERFLY_COLORS = { dark: hexToRgb('#1f7a3e'), mid: hexToRgb('#45b862'), light: hexToRgb('#b8eea0') };
/** Farbe nach Abstand vom Körper: innen kräftig grün, zu den Flügelspitzen heller */
function wingRgb(x: number, rnd: () => number): [number, number, number] {
  const k = Math.max(0, Math.min(1, Math.abs(x) / WING_BOUNDS.maxX + (rnd() - 0.5) * 0.25));
  return k < 0.5 ? lerpRgb(BUTTERFLY_COLORS.dark, BUTTERFLY_COLORS.mid, k * 2) : lerpRgb(BUTTERFLY_COLORS.mid, BUTTERFLY_COLORS.light, (k - 0.5) * 2);
}

/** Startpunkt (ungeflattert): group −1 = Körper, 0 = Flügel */
function butterfly(_i: number, _n: number, rnd: () => number): Point {
  // Einige dickere Partikel zwischen den feinen (wie bei den anderen Formen)
  const size = rnd() < 0.14 ? 1.25 + rnd() * 0.45 : 0.75;

  // Körper: kleiner Kopf, schmaler Leib, der unten lang und spitz ausläuft
  if (rnd() < 0.06) {
    if (rnd() < 0.25) {
      const a = rnd() * TAU;
      const r = Math.sqrt(rnd()) * 0.022;
      return { x: Math.cos(a) * r, y: (203 - 195) / BUTTERFLY_SCALE + Math.sin(a) * r, group: -1, rgb: BUTTERFLY_COLORS.mid, size };
    }
    const v = rnd();
    const width = 0.017 * (1 - v ** 1.5 * 0.85);
    return { x: (rnd() * 2 - 1) * width, y: (214 - 195 + v * 140) / BUTTERFLY_SCALE, group: -1, rgb: BUTTERFLY_COLORS.mid, size };
  }

  let pt: Vec;
  if (rnd() < 0.12) {
    // Umriss nur leicht betonen und weich streuen → Silhouette erkennbar, aber ohne harte Kante
    const pick = rnd();
    const [a, b] = WING_EDGES[Math.max(0, WING_EDGE_WEIGHTS.findIndex((w) => pick <= w))];
    const onEdge = lerpVec(a, b, rnd());
    const ang = rnd() * TAU;
    const spread = (rnd() + rnd() - 1) * 0.05;
    pt = { x: onEdge.x + Math.cos(ang) * spread, y: onEdge.y + Math.sin(ang) * spread };
  } else {
    // Fläche: Zufallspunkt im Flügel (Verwerfungsverfahren)
    do {
      pt = {
        x: WING_BOUNDS.minX + rnd() * (WING_BOUNDS.maxX - WING_BOUNDS.minX),
        y: WING_BOUNDS.minY + rnd() * (WING_BOUNDS.maxY - WING_BOUNDS.minY),
      };
    } while (!insideWing(pt.x, pt.y));
  }
  const side = rnd() < 0.5 ? -1 : 1;
  return { x: pt.x * side, y: pt.y, group: 0, rgb: wingRgb(pt.x, rnd), size };
}

function animateButterfly(pt: AnimPoint, t: number, out: AnimOut) {
  // Flügelschlag: Flügel klappen um die Körperachse (Breite schwankt zwischen 100 % und ~78 %)
  const flap = (Math.sin(t * 0.8) * 0.5 + 0.5) * 0.6;
  const fold = Math.cos(flap);
  // Spitzen leicht nach oben ziehen, wenn die Flügel hochklappen (Perspektive)
  const lift = Math.sin(flap) * Math.abs(pt.x) * 0.12;
  const bob = Math.sin(t * 0.8 + 0.9) * 0.015;
  out.x = pt.x * fold;
  out.y = pt.y - lift + bob;
  // Hochgeklappte Flügel etwas dunkler (weniger Licht)
  out.shade = pt.group < 0 ? 1 : 0.82 + 0.18 * fold;
}

/*
 * „Gut“ – genau zwischen zwei Entwürfen: einem weichen, abgerundeten Dreieck (Band ohne klare Ränder)
 * und einem verdrillten Band aus feinen Linien (Kurven mit drei weichen Ecken, die sich zu Schlaufen falten).
 * Jedes Partikel liegt in der Mitte zwischen seiner Position in beiden Formen (TRI_MIX = 0.5):
 * Dreieck/Kreis-Zwischending mit angedeuteter Verdrillung und weichen Rändern.
 * Bewegung: Atmen zwischen rund und dreieckig, langsames Drehen, fließende Verdrillung,
 * Wellen in der Bandbreite, Partikel wandern am Band entlang.
 */
/** 0 = nur weiches Dreieck, 1 = nur verdrilltes Band */
const TRI_MIX = 0.5;
const TRI_RADIUS = 0.7;
/** Bandbreite des weichen Dreiecks (Streuung quer zum Band) */
const TRI_WIDTH = 0.11;
/** Wie dreieckig die Form ist (0 = Kreis), schwankt beim Atmen um ± TRI_BREATH */
const TRI_CORNER = 0.12;
const TRI_BREATH = 0.035;
/** Linien und Kantenanteil des verdrillten Bands */
const TRI_LINES = 30;
const TRI_EDGE = 0.06;
const TRI_RIBBON_RADIUS = 0.66;
/** Anteil der dickeren Partikel */
const TRI_BIG = 0.1;
const TRI_COLORS = { dark: hexToRgb('#23968a'), mid: hexToRgb('#3fc6b3'), light: hexToRgb('#a3eee5') };

/**
 * Startpunkt: depth = Lage im Band (0…1; 0/1 = Kante), aux = Position am Band (0…1),
 * group = Fließtempo (0…4) + 10, wenn Kante
 */
function softTriangle(_i: number, _n: number, rnd: () => number): Point {
  const edge = rnd() < TRI_EDGE;
  const depth = edge
    ? rnd() < 0.5 ? 0 : 1
    : Math.max(0, Math.min(1, (Math.floor(rnd() * TRI_LINES) + (rnd() - 0.5) * 0.25) / (TRI_LINES - 1)));
  const group = Math.floor(rnd() * 5) + (edge ? 10 : 0);
  const pt: AnimPoint = { x: 0, y: 0, group, depth, aux: rnd() };
  const out: AnimOut = { x: 0, y: 0 };
  animateSoftTriangle(pt, 0, out);
  const size = rnd() < TRI_BIG ? 1.2 + rnd() * 0.45 : edge ? 0.7 : 0.62;
  const k = Math.max(0, Math.min(1, depth + (rnd() - 0.5) * 0.35));
  const rgb = k < 0.5 ? lerpRgb(TRI_COLORS.dark, TRI_COLORS.mid, k * 2) : lerpRgb(TRI_COLORS.mid, TRI_COLORS.light, (k - 0.5) * 2);
  return { x: out.x, y: out.y, group, depth, aux: pt.aux, size, rgb };
}

function animateSoftTriangle(pt: AnimPoint, t: number, out: AnimOut) {
  const s = pt.depth;
  const edge = pt.group >= 10;
  const speed = pt.group % 10;
  // Partikel wandern am Band entlang, je nach Gruppe etwas unterschiedlich schnell
  const a = (pt.aux + t * (0.005 + speed * 0.002)) * TAU;

  // Weiches Dreieck: Lage im Band glockenförmig (dicht in der Mitte, weich auslaufend)
  const u = s * 2 - 1;
  const soft = Math.sign(u) * Math.abs(u) ** 1.6 * 1.5;
  const corner = TRI_CORNER + Math.sin(t * 0.5) * TRI_BREATH;
  const r0 = TRI_RADIUS * (1 + corner * Math.cos(3 * (a + Math.PI / 2))) * (1 + Math.sin(t * 0.5 + 1) * 0.02);
  const width = TRI_WIDTH * (1 + 0.35 * Math.sin(2 * a - t * 0.7) + 0.2 * Math.sin(5 * a + t * 0.45));
  const rs = r0 + soft * width;
  const sx = Math.cos(a) * rs;
  const sy = Math.sin(a) * rs;

  // Verdrilltes Band: Kreis + gegenläufiger Kreis (drei weiche Ecken), Verdrehung je Linie
  const flow = t * 0.045 + 3.6;
  const phi = s * Math.PI * 1.6 + Math.sin(s * TAU + flow) * 0.5;
  const d = 0.06 + 0.15 * (0.5 + 0.5 * Math.sin(s * Math.PI * 2.4 - flow));
  const th = a + Math.PI; // um 180° gedreht → Ecke oben, wie beim weichen Dreieck
  const R = TRI_RIBBON_RADIUS * (1 + 0.08 * Math.sin(th * 3 + flow)) - d * 0.4;
  const rx = -(Math.cos(th) * R + Math.cos(-2 * th + phi) * d);
  const ry = -(Math.sin(th) * R + Math.sin(-2 * th + phi) * d);

  // Mischen, dann gemeinsam langsam drehen und leicht wiegen
  const x = sx + (rx - sx) * TRI_MIX;
  const y = sy + (ry - sy) * TRI_MIX;
  const rot = t * 0.03 + Math.sin(t * 0.23) * 0.1;
  const c = Math.cos(rot);
  const sn = Math.sin(rot);
  out.x = x * c - y * sn;
  out.y = x * sn + y * c + 0.04;

  // Licht von unten links (wie beim Ring), Kanten heller, äußere Streuung blasser
  const light = 0.5 + 0.5 * ((1 + Math.cos(Math.atan2(out.y, out.x) - RING_LIGHT_ANGLE)) / 2);
  const band = 0.75 + 0.25 * Math.cos(th * 3 - phi * 2 + s * 2);
  out.shade = Math.max(0.05, light * band * (edge ? 1 : 1 - Math.abs(u) * 0.3));
}

/* ---------------- Stufen ---------------- */

/*
 * Farbverlauf über den Slider: Rot (links) → Violett → Blau (Mitte) → Türkis → Grün (rechts).
 * Bewegung bewusst langsam und ruhig („chillig“).
 */
export const FEELINGS: Feeling[] = [
  {
    label: 'Schlecht',
    caption: 'Es ist gerade schwer – und das darf es sein.',
    colors: ['#C80000', '#FF0000', '#6E0000'],
    accent: '#F01010',
    shape: spikes,
    // Splitter schweben ruhig (wie „Ok“), dazwischen seltene Stiche nach innen
    motion: { wobble: 0.0018, wobbleSpeed: 0.35, rotation: 0, pulse: 0.02, pulseSpeed: 0.25, spring: 0.008, rain: 0, sparkle: 0, glow: 0.95, groupFloat: 0.028 },
    inwardPulse: { amplitude: 0.12, tipReach: 1.4, eventRate: 0.22, tremor: 0.008, flash: 0.45, jag: 0.8 },
  },
  {
    label: 'Unwohl',
    caption: 'Nicht dein Tag. Atme kurz durch.',
    colors: ['#a65fc4', '#c27ad6', '#7d45a8', '#dcb3ec'],
    accent: '#b46ad0',
    shape: blobs,
    animate: animateBlobs,
    // Unruhig: unregelmäßiger Herzschlag in der Form (beatWave), schnelleres Wabern, leichtes Zittern
    motion: { wobble: 0.003, wobbleSpeed: 0.6, rotation: 0, pulse: 0.02, pulseSpeed: 0.3, spring: 0.016, rain: 0, sparkle: 0, glow: 0.53, groupFloat: 0 },
  },
  {
    label: 'Ok',
    caption: 'Irgendwo dazwischen – ganz in Ordnung.',
    colors: ['#4f86e6', '#6fa3f0', '#3563c4', '#a8c8ff'],
    accent: '#5b93ec',
    shape: ring,
    animate: animateRing,
    // Ruhig: Bewegung steckt im langsam drehenden Ring und den nach innen wandernden Partikeln
    motion: { wobble: 0.0003, wobbleSpeed: 0.3, rotation: 0, pulse: 0, pulseSpeed: 0.2, spring: 0.012, rain: 0, sparkle: 0, glow: 1, groupFloat: 0 },
  },
  {
    label: 'Gut',
    caption: 'Schön! Halte das fest.',
    colors: ['#2fb5a8', '#4fd1c5', '#23968a', '#a3eee5'],
    accent: '#38c2b4',
    shape: softTriangle,
    animate: animateSoftTriangle,
    // Bewegung steckt im Atmen, Drehen und Fließen des Bands
    motion: { wobble: 0.0005, wobbleSpeed: 0.35, rotation: 0, pulse: 0, pulseSpeed: 0.25, spring: 0.011, rain: 0, sparkle: 0.05, glow: 0.8, groupFloat: 0 },
  },
  {
    label: 'Sehr gut',
    caption: 'Du blühst auf – genieß den Moment!',
    colors: ['#4cc46a', '#7ddc6f', '#2fa65a', '#c8f2a6'],
    accent: '#5fd16f',
    shape: butterfly,
    animate: animateButterfly,
    // Flügelschlag direkt gezeichnet → normale Feder wie bei den anderen Stufen (gleich weiche Übergänge)
    animateDirect: true,
    // Bewegung steckt im Flügelschlag; keine Drehung, damit der Schmetterling aufrecht bleibt
    motion: { wobble: 0.0008, wobbleSpeed: 0.45, rotation: 0, pulse: 0, pulseSpeed: 0.3, spring: 0.011, rain: 0, sparkle: 0.08, glow: 0.6, groupFloat: 0 },
  },
];

/** Stufe, die einem stufenlosen Slider-Wert am nächsten liegt */
export function nearestFeeling(value: number): Feeling {
  return FEELINGS[Math.max(0, Math.min(FEELINGS.length - 1, Math.round(value)))];
}

/** Akzentfarbe für einen stufenlosen Slider-Wert (zwischen den Stufen gemischt) */
export function accentAt(value: number): string {
  const v = Math.max(0, Math.min(FEELINGS.length - 1, value));
  const i = Math.min(FEELINGS.length - 2, Math.floor(v));
  const f = v - i;
  const a = hexToRgb(FEELINGS[i].accent);
  const b = hexToRgb(FEELINGS[i + 1].accent);
  const mix = a.map((c, k) => Math.round(c + (b[k] - c) * f));
  return `#${mix.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** Deterministischer Zufall (mulberry32) – stabile Formen pro Partikel */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
