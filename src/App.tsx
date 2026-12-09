/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, RotateCcw, Copy, Check, ArrowRight, ArrowLeft, Sparkles } from 'lucide-react';

type GameStage =
  | 'STAGE_1_GLASS'
  | 'STAGE_2_CLEAN'
  | 'STAGE_2_ALIGN'
  | 'TRANSITION_PROTECTOR'
  | 'STAGE_3_BUBBLES'
  | 'FINALE_REVEAL'
  | 'RESULT';

type GlassTool = 'suction' | 'spudger' | 'tweezers';
type CleanTool = 'tape' | 'blower' | 'alcohol';

interface Point {
  x: number;
  y: number;
}

interface Shard {
  id: number;
  poly: Point[];
  centroid: Point;
  tint: number;
  cracks: [Point, Point][];
  maxPressure: number; // 1 = light, 2 = medium, 3 = heavy
  pressure: number;
  removed: boolean;
  hover: boolean;
  shake: number;
}

interface PeelingShard {
  poly: Point[];
  centroid: Point;
  xOffset: number;
  yOffset: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  scale: number;
  alpha: number;
  isThick: boolean;
}

interface DustSpeck {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  kind: 'speck' | 'fiber';
  angle: number;
  alpha: number;
  removed: boolean;
}

interface AlcoholSmudge {
  id: number;
  x: number;
  y: number;
  rx: number;
  ry: number;
  angle: number;
  cleanProgress: number; // 0 -> 1
  removed: boolean;
}

interface AlcoholTrail {
  x: number;
  y: number;
  r: number;
  age: number;
  maxAge: number;
}

interface AirBubble {
  id: number;
  x: number;
  y: number;
  radius: number;
  areaWeight: number;
  vx: number;
  vy: number;
  squish: number;
  squishAngle: number;
  mergePulse: number;
  exiting: boolean;
  exitProgress: number;
  edgeSide: 'left' | 'right' | 'top' | 'bottom' | null;
  removed: boolean;
}

interface AdhesionWave {
  x: number;
  y: number;
  width: number;
  angle: number;
  age: number;
  maxAge: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'sparkle' | 'glass' | 'shimmer' | 'airpuff';
  angle: number;
  spin: number;
  color: string;
}

interface FloatingFeedback {
  x: number;
  y: number;
  text: string;
  alpha: number;
  vy: number;
  color: string;
}

interface ScuffMark {
  x: number;
  y: number;
  angle: number;
  len: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

interface RepairSummary {
  stars: 1 | 2 | 3;
  label: string;
  quote: string;
  cleanliness: number;
  scuffs: number;
  trappedDust: number;
  leftoverSmudges: number;
  trappedBubbles: number;
  misaligned: boolean;
  seconds: number;
  score: number;
}

interface PhoneFinish {
  name: string;
  frameLight: string;
  frameDark: string;
  rim: string;
  wallTop: string;
  wallMid: string;
  wallBot: string;
  orbA: string;
  orbB: string;
}

const PHONE_FINISHES: PhoneFinish[] = [
  {
    name: 'Black',
    frameLight: '#3F3F46',
    frameDark: '#09090B',
    rim: '#52525B',
    wallTop: '#0F172A',
    wallMid: '#1E3A5F',
    wallBot: '#0B1324',
    orbA: 'rgba(56, 189, 248, 0.48)',
    orbB: 'rgba(99, 102, 241, 0.34)',
  },
  {
    name: 'Silver',
    frameLight: '#F1F5F9',
    frameDark: '#94A3B8',
    rim: '#FFFFFF',
    wallTop: '#0F2942',
    wallMid: '#0284C7',
    wallBot: '#0F172A',
    orbA: 'rgba(186, 230, 253, 0.45)',
    orbB: 'rgba(14, 165, 233, 0.35)',
  },
  {
    name: 'Gold',
    frameLight: '#FDE68A',
    frameDark: '#B45309',
    rim: '#FEF3C7',
    wallTop: '#291D0F',
    wallMid: '#78350F',
    wallBot: '#1C1917',
    orbA: 'rgba(251, 191, 36, 0.45)',
    orbB: 'rgba(245, 158, 11, 0.32)',
  },
  {
    name: 'Mint',
    frameLight: '#A7F3D0',
    frameDark: '#047857',
    rim: '#D1FAE5',
    wallTop: '#042F2E',
    wallMid: '#0F766E',
    wallBot: '#064E3B',
    orbA: 'rgba(52, 211, 153, 0.48)',
    orbB: 'rgba(45, 212, 191, 0.36)',
  },
  {
    name: 'Coral',
    frameLight: '#FDA4AF',
    frameDark: '#BE123C',
    rim: '#FFE4E6',
    wallTop: '#2E1023',
    wallMid: '#9F1239',
    wallBot: '#1F122B',
    orbA: 'rgba(251, 113, 133, 0.48)',
    orbB: 'rgba(244, 114, 182, 0.34)',
  },
];

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [stage, setStage] = useState<GameStage>('STAGE_1_GLASS');
  const [stage1Cleared, setStage1Cleared] = useState<boolean>(false);
  const [protectorAligned, setProtectorAligned] = useState<boolean>(false);
  const [protectorTiltDeg, setProtectorTiltDeg] = useState<number>(0);
  const [glassTool, setGlassTool] = useState<GlassTool>('suction');
  const [cleanTool, setCleanTool] = useState<CleanTool>('tape');
  const [muted, setMuted] = useState<boolean>(false);
  const [repairCount, setRepairCount] = useState<number>(0);
  const [chassisName, setChassisName] = useState<string>(PHONE_FINISHES[0].name);
  const [copied, setCopied] = useState<boolean>(false);
  const [summary, setSummary] = useState<RepairSummary>({
    stars: 3,
    label: 'Flawless Repair!',
    quote: 'Not a single speck—did you just swap in a brand-new phone?',
    cleanliness: 100,
    scuffs: 0,
    trappedDust: 0,
    leftoverSmudges: 0,
    trappedBubbles: 0,
    misaligned: false,
    seconds: 0,
    score: 100,
  });

  const mutedRef = useRef<boolean>(false);
  mutedRef.current = muted;

  const glassToolRef = useRef<GlassTool>('suction');
  glassToolRef.current = glassTool;

  const cleanToolRef = useRef<CleanTool>('tape');
  cleanToolRef.current = cleanTool;

  const protectorTiltDegRef = useRef<number>(0);
  const setTiltSignalRef = useRef<((deg: number) => void) | null>(null);
  const backToCleanSignalRef = useRef<(() => void) | null>(null);

  const resetSignalRef = useRef<(() => void) | null>(null);
  const advanceStageSignalRef = useRef<(() => void) | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // --- Web Audio API Synthesizer ---
    let audioCtx: AudioContext | null = null;
    const ensureAudio = (): AudioContext | null => {
      if (mutedRef.current) return null;
      if (!audioCtx) {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) {
          audioCtx = new AudioCtor();
        }
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    };

    const playGlassClink = (pitchOffset = 0, toughness = 1) => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;

      const baseFreq = 2050 + pitchOffset * 85 - toughness * 160 + (Math.random() - 0.5) * 200;
      const ratios = [1, 1.48, 2.31];
      ratios.forEach((ratio, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(baseFreq * ratio, now);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * ratio * 0.94, now + 0.09);

        const peak = idx === 0 ? 0.075 : 0.03 / idx;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085 + idx * 0.02);

        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + 0.14);
      });

      const bufferSize = Math.floor(ac.sampleRate * 0.025);
      const noiseBuf = ac.createBuffer(1, bufferSize, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
      }
      const noise = ac.createBufferSource();
      noise.buffer = noiseBuf;
      const filter = ac.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(3200, now);
      const nGain = ac.createGain();
      nGain.gain.setValueAtTime(0.045, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ac.destination);
      noise.start(now);
    };

    let lastCreakTime = 0;
    const playPressureCreak = () => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;
      if (now - lastCreakTime < 0.09) return;
      lastCreakTime = now;

      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(680 + Math.random() * 240, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.025, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    };

    const playTapeDab = () => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;

      const bufferSize = Math.floor(ac.sampleRate * 0.045);
      const noiseBuf = ac.createBuffer(1, bufferSize, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
      }
      const noise = ac.createBufferSource();
      noise.buffer = noiseBuf;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1900 + Math.random() * 500, now);
      filter.Q.setValueAtTime(1.8, now);

      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      noise.start(now);
    };

    let lastPuffTime = 0;
    const playAirPuff = () => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;
      if (now - lastPuffTime < 0.11) return;
      lastPuffTime = now;

      const bufferSize = Math.floor(ac.sampleRate * 0.09);
      const noiseBuf = ac.createBuffer(1, bufferSize, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.4));
      }
      const noise = ac.createBufferSource();
      noise.buffer = noiseBuf;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(550, now + 0.09);

      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      noise.start(now);
    };

    let lastRubTime = 0;
    const playAlcoholRub = (speed: number) => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;
      if (now - lastRubTime < 0.085 || speed < 2.5) return;
      lastRubTime = now;

      const bufferSize = Math.floor(ac.sampleRate * 0.065);
      const noiseBuf = ac.createBuffer(1, bufferSize, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
      }
      const noise = ac.createBufferSource();
      noise.buffer = noiseBuf;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400 + Math.min(speed * 25, 1100), now);
      filter.Q.setValueAtTime(1.4, now);

      const gain = ac.createGain();
      gain.gain.setValueAtTime(Math.min(0.032, speed * 0.0016), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      noise.start(now);
    };

    const playAlignLock = () => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.06);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    };

    const playGlassDrop = () => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(115, now + 0.16);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    };

    const playBubbleMerge = () => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(460, now + 0.065);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.085);
    };

    const playThwipPop = () => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;

      // Crisp upward "thwip" air zip
      const thwipOsc = ac.createOscillator();
      const thwipGain = ac.createGain();
      thwipOsc.type = 'triangle';
      thwipOsc.frequency.setValueAtTime(340, now);
      thwipOsc.frequency.exponentialRampToValueAtTime(1180, now + 0.042);
      thwipGain.gain.setValueAtTime(0.0001, now);
      thwipGain.gain.linearRampToValueAtTime(0.055, now + 0.008);
      thwipGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);
      thwipOsc.connect(thwipGain);
      thwipGain.connect(ac.destination);
      thwipOsc.start(now);
      thwipOsc.stop(now + 0.058);

      // Crisp outward "pop" snap
      const popOsc = ac.createOscillator();
      const popGain = ac.createGain();
      popOsc.type = 'sine';
      popOsc.frequency.setValueAtTime(920, now + 0.032);
      popOsc.frequency.exponentialRampToValueAtTime(210, now + 0.088);
      popGain.gain.setValueAtTime(0.0001, now + 0.03);
      popGain.gain.linearRampToValueAtTime(0.075, now + 0.036);
      popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      popOsc.connect(popGain);
      popGain.connect(ac.destination);
      popOsc.start(now + 0.03);
      popOsc.stop(now + 0.1);

      // Brief air-escape hiss
      const bufferSize = Math.floor(ac.sampleRate * 0.075);
      const noiseBuf = ac.createBuffer(1, bufferSize, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.32));
      }
      const noise = ac.createBufferSource();
      noise.buffer = noiseBuf;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2800, now + 0.02);
      filter.frequency.exponentialRampToValueAtTime(1100, now + 0.095);
      filter.Q.setValueAtTime(1.9, now + 0.02);

      const nGain = ac.createGain();
      nGain.gain.setValueAtTime(0.048, now + 0.02);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ac.destination);
      noise.start(now + 0.02);
    };

    let lastWhooshTime = 0;
    const playSqueegeeWhisper = (speed: number) => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;
      if (now - lastWhooshTime < 0.09 || speed < 4) return;
      lastWhooshTime = now;

      const bufferSize = Math.floor(ac.sampleRate * 0.07);
      const noiseBuf = ac.createBuffer(1, bufferSize, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
      }
      const noise = ac.createBufferSource();
      noise.buffer = noiseBuf;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900 + Math.min(speed * 20, 900), now);
      filter.Q.setValueAtTime(2.5, now);

      const gain = ac.createGain();
      const vol = Math.min(0.025, speed * 0.0012);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      noise.start(now);
    };

    const playScuffSound = () => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.07);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.035, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    };

    const playCompletionChime = (stars: 1 | 2 | 3) => {
      const ac = ensureAudio();
      if (!ac) return;
      const now = ac.currentTime;
      const notes =
        stars === 3
          ? [523.25, 659.25, 783.99, 987.77, 1174.66]
          : stars === 2
          ? [523.25, 659.25, 783.99]
          : [440, 523.25];

      notes.forEach((freq, idx) => {
        const start = now + idx * 0.09;
        const osc = ac.createOscillator();
        const over = ac.createOscillator();
        const gain = ac.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        over.type = 'triangle';
        over.frequency.setValueAtTime(freq * 2, start);

        const overGain = ac.createGain();
        overGain.gain.setValueAtTime(0.018, start);
        overGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.085, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);

        osc.connect(gain);
        over.connect(overGain);
        overGain.connect(gain);
        gain.connect(ac.destination);

        osc.start(start);
        over.start(start);
        osc.stop(start + 0.95);
        over.stop(start + 0.95);
      });
    };

    // --- Geometry Helpers ---
    const clipPolyToRect = (poly: Point[]): Point[] => {
      const clipEdge = (pts: Point[], inside: (p: Point) => boolean, intersect: (a: Point, b: Point) => Point) => {
        const out: Point[] = [];
        for (let i = 0; i < pts.length; i++) {
          const curr = pts[i];
          const prev = pts[(i + pts.length - 1) % pts.length];
          const currIn = inside(curr);
          const prevIn = inside(prev);
          if (currIn) {
            if (!prevIn) out.push(intersect(prev, curr));
            out.push(curr);
          } else if (prevIn) {
            out.push(intersect(prev, curr));
          }
        }
        return out;
      };

      let result = poly;
      result = clipEdge(
        result,
        (p) => p.x >= 0,
        (a, b) => {
          const t = (0 - a.x) / (b.x - a.x || 1e-6);
          return { x: 0, y: a.y + t * (b.y - a.y) };
        }
      );
      result = clipEdge(
        result,
        (p) => p.x <= 1,
        (a, b) => {
          const t = (1 - a.x) / (b.x - a.x || 1e-6);
          return { x: 1, y: a.y + t * (b.y - a.y) };
        }
      );
      result = clipEdge(
        result,
        (p) => p.y >= 0,
        (a, b) => {
          const t = (0 - a.y) / (b.y - a.y || 1e-6);
          return { x: a.x + t * (b.x - a.x), y: 0 };
        }
      );
      result = clipEdge(
        result,
        (p) => p.y <= 1,
        (a, b) => {
          const t = (1 - a.y) / (b.y - a.y || 1e-6);
          return { x: a.x + t * (b.x - a.x), y: 1 };
        }
      );
      return result;
    };

    const pointInPoly = (px: number, py: number, poly: Point[]): boolean => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x,
          yi = poly[i].y;
        const xj = poly[j].x,
          yj = poly[j].y;
        const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
        if (intersect) inside = !inside;
      }
      return inside;
    };

    const drawRoundedRectPath = (c: CanvasRenderingContext2D, r: Rect) => {
      c.beginPath();
      c.roundRect(r.x, r.y, r.w, r.h, r.r);
    };

    // --- Procedural Generators ---
    const generateShards = (): Shard[] => {
      const impact: Point = {
        x: 0.34 + Math.random() * 0.32,
        y: 0.32 + Math.random() * 0.36,
      };
      const sectors = 10;
      const baseAngle = Math.random() * Math.PI * 2;
      const angles: number[] = [];
      for (let i = 0; i < sectors; i++) {
        const step = (Math.PI * 2) / sectors;
        angles.push(baseAngle + i * step + (Math.random() - 0.5) * 0.16);
      }

      const innerRadii: number[] = angles.map(() => 0.18 + Math.random() * 0.13);
      const shards: Shard[] = [];
      let id = 0;

      for (let i = 0; i < sectors; i++) {
        const next = (i + 1) % sectors;
        const a1 = angles[i];
        const a2 = angles[next];
        const r1 = innerRadii[i];
        const r2 = innerRadii[next];

        const pInner1: Point = { x: impact.x + Math.cos(a1) * r1, y: impact.y + Math.sin(a1) * r1 * 0.72 };
        const pInner2: Point = { x: impact.x + Math.cos(a2) * r2, y: impact.y + Math.sin(a2) * r2 * 0.72 };
        const innerPoly = clipPolyToRect([impact, pInner1, pInner2]);

        const outerDist = 1.65;
        const pOuter1: Point = { x: impact.x + Math.cos(a1) * outerDist, y: impact.y + Math.sin(a1) * outerDist * 0.78 };
        const pOuter2: Point = { x: impact.x + Math.cos(a2) * outerDist, y: impact.y + Math.sin(a2) * outerDist * 0.78 };
        const outerPoly = clipPolyToRect([pInner1, pOuter1, pOuter2, pInner2]);

        for (const poly of [innerPoly, outerPoly]) {
          if (poly.length < 3) continue;
          let cx = 0,
            cy = 0;
          for (const pt of poly) {
            cx += pt.x;
            cy += pt.y;
          }
          cx /= poly.length;
          cy /= poly.length;

          const roll = Math.random();
          const maxPressure = roll < 0.35 ? 1 : roll < 0.75 ? 2 : 3;

          const cracks: [Point, Point][] = [];
          const crackCount = maxPressure + 1 + Math.floor(Math.random() * 2);
          for (let k = 0; k < crackCount; k++) {
            const vA = poly[Math.floor(Math.random() * poly.length)];
            const mid: Point = {
              x: cx + (vA.x - cx) * (0.2 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.03,
              y: cy + (vA.y - cy) * (0.2 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.03,
            };
            cracks.push([vA, mid]);
          }

          shards.push({
            id: id++,
            poly,
            centroid: { x: cx, y: cy },
            tint: (Math.random() - 0.5) * 0.12,
            cracks,
            maxPressure,
            pressure: 0,
            removed: false,
            hover: false,
            shake: 0,
          });
        }
      }

      return shards;
    };

    const generateDust = (): DustSpeck[] => {
      const list: DustSpeck[] = [];
      for (let i = 0; i < 14; i++) {
        list.push({
          id: i,
          x: 0.12 + Math.random() * 0.76,
          y: 0.1 + Math.random() * 0.8,
          vx: 0,
          vy: 0,
          size: 2.2 + Math.random() * 3.2,
          kind: i % 3 === 0 ? 'fiber' : 'speck',
          angle: Math.random() * Math.PI,
          alpha: 0.85 + Math.random() * 0.15,
          removed: false,
        });
      }
      return list;
    };

    const generateAlcoholSmudges = (): AlcoholSmudge[] => {
      const list: AlcoholSmudge[] = [];
      for (let i = 0; i < 8; i++) {
        list.push({
          id: i,
          x: 0.18 + Math.random() * 0.64,
          y: 0.14 + Math.random() * 0.72,
          rx: 0.11 + Math.random() * 0.06,
          ry: 0.065 + Math.random() * 0.04,
          angle: Math.random() * Math.PI,
          cleanProgress: 0,
          removed: false,
        });
      }
      return list;
    };

    const generateBubbles = (): AirBubble[] => {
      const bubbles: AirBubble[] = [];
      const targetCount = 8;
      let attempts = 0;
      while (bubbles.length < targetCount && attempts < 400) {
        attempts++;
        const radius = 0.056 + Math.random() * 0.028;
        const x = 0.22 + Math.random() * 0.56;
        const y = 0.18 + Math.random() * 0.64;

        const tooClose = bubbles.some((b) => {
          const dx = b.x - x;
          const dy = (b.y - y) * 1.75;
          return Math.hypot(dx, dy) < (b.radius + radius) * 1.45;
        });
        if (!tooClose) {
          bubbles.push({
            id: bubbles.length,
            x,
            y,
            radius,
            areaWeight: 1,
            vx: 0,
            vy: 0,
            squish: 0,
            squishAngle: 0,
            mergePulse: 0,
            exiting: false,
            exitProgress: 0,
            edgeSide: null,
            removed: false,
          });
        }
      }

      const fallbackSlots: Point[] = [
        { x: 0.3, y: 0.24 },
        { x: 0.7, y: 0.26 },
        { x: 0.34, y: 0.43 },
        { x: 0.66, y: 0.47 },
        { x: 0.29, y: 0.62 },
        { x: 0.69, y: 0.64 },
        { x: 0.36, y: 0.77 },
        { x: 0.64, y: 0.78 },
      ];
      while (bubbles.length < targetCount) {
        const slot = fallbackSlots[bubbles.length];
        bubbles.push({
          id: bubbles.length,
          x: slot.x,
          y: slot.y,
          radius: 0.062,
          areaWeight: 1,
          vx: 0,
          vy: 0,
          squish: 0,
          squishAngle: 0,
          mergePulse: 0,
          exiting: false,
          exitProgress: 0,
          edgeSide: null,
          removed: false,
        });
      }
      return bubbles;
    };

    // --- Game State ---
    const TOUCH_OFFSET_Y = 45;

    let currentStage: GameStage = 'STAGE_1_GLASS';
    let finishIdx = Math.floor(Math.random() * PHONE_FINISHES.length);
    setChassisName(PHONE_FINISHES[finishIdx].name);

    let shards: Shard[] = generateShards();
    let peelingShards: PeelingShard[] = [];
    let dustSpecks: DustSpeck[] = generateDust();
    let smudges: AlcoholSmudge[] = generateAlcoholSmudges();
    let alcoholTrails: AlcoholTrail[] = [];
    let bubbles: AirBubble[] = generateBubbles();
    let adhesionWaves: AdhesionWave[] = [];
    let particles: Particle[] = [];
    let feedbacks: FloatingFeedback[] = [];
    let scuffMarks: ScuffMark[] = [];

    let runStartTime = performance.now();
    let lastInteractionTime = performance.now();
    let protectorDropProgress = 0;
    let stageClearHoldStart = 0;
    let finaleStartTime = 0;
    let screenPower = 0;
    let phoneShake = 0;

    let bareScreenHits = 0;
    let lastScuffTime = 0;
    let excessSwipes = 0;

    const protectorAlign = {
      offsetX: 0,
      offsetY: 0,
      angle: 0,
      dragging: false,
      aligned: false,
      placedOffsetX: 0,
      placedOffsetY: 0,
      placedAngle: 0,
      misalignmentScore: 0,
    };

    const evaluateProtectorAlignment = (playSoundOnSnap = false) => {
      const dist = Math.hypot(protectorAlign.offsetX, protectorAlign.offsetY);
      const deg = Math.abs(protectorTiltDegRef.current);
      const nowAligned = dist <= 7 && deg <= 1.2;

      if (nowAligned && !protectorAlign.aligned) {
        // Gentle magnetic snap feel when entering alignment sweet spot
        protectorAlign.offsetX *= 0.25;
        protectorAlign.offsetY *= 0.25;
        if (playSoundOnSnap) {
          playAlignLock();
          spawnShimmer(screenRect.x + 14, screenRect.y + 14, '#34D399', 4);
          spawnShimmer(screenRect.x + screenRect.w - 14, screenRect.y + 14, '#34D399', 4);
        }
      }

      if (nowAligned !== protectorAlign.aligned) {
        protectorAlign.aligned = nowAligned;
        setProtectorAligned(nowAligned);
      }
    };

    setTiltSignalRef.current = (deg: number) => {
      const clamped = Math.max(-12, Math.min(12, Math.round(deg * 2) / 2));
      protectorTiltDegRef.current = clamped;
      protectorAlign.angle = (clamped * Math.PI) / 180;
      setProtectorTiltDeg(clamped);
      lastInteractionTime = performance.now();
      evaluateProtectorAlignment(true);
    };

    const tool = {
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      tilt: 0,
      dragging: false,
      initialized: false,
      width: 156,
      height: 62,
    };

    const pointer = {
      down: false,
      activeOnCanvas: false,
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      fingerX: 0,
      fingerY: 0,
      pressingShardId: -1,
    };

    let width = 380;
    let height = 560;
    let phoneRect: Rect = { x: 0, y: 0, w: 0, h: 0, r: 34 };
    let screenRect: Rect = { x: 0, y: 0, w: 0, h: 0, r: 26 };

    const parkToolAtDock = () => {
      tool.x = width / 2;
      tool.y = screenRect.y + screenRect.h + Math.min(34, (height - (screenRect.y + screenRect.h)) * 0.54);
      tool.targetX = tool.x;
      tool.targetY = tool.y;
      tool.tilt = 0;
      tool.dragging = false;
    };

    const updateLayout = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      width = Math.max(280, rect.width);
      height = Math.max(360, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const maxPhoneH = height * 0.82;
      const maxPhoneW = width * 0.72;
      const aspect = 0.495;
      let pw = maxPhoneH * aspect;
      let ph = maxPhoneH;
      if (pw > maxPhoneW) {
        pw = maxPhoneW;
        ph = pw / aspect;
      }

      const px = (width - pw) / 2;
      const py = (height - ph) / 2 - height * 0.025;
      const bezel = Math.max(7, pw * 0.036);

      phoneRect = { x: px, y: py, w: pw, h: ph, r: pw * 0.145 };
      screenRect = {
        x: px + bezel,
        y: py + bezel,
        w: pw - bezel * 2,
        h: ph - bezel * 2,
        r: Math.max(12, phoneRect.r - bezel * 0.72),
      };

      // ~1.55-1.6x larger bold tool sizing for Stage 2 & Stage 3
      tool.width = Math.max(138, Math.min(186, screenRect.w * 0.78));
      tool.height = tool.width * 0.4;
      if (!tool.initialized) {
        parkToolAtDock();
        tool.initialized = true;
      }
    };

    const spawnShardParticles = (cx: number, cy: number) => {
      const count = prefersReducedMotion ? 5 : 12;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.2 + Math.random() * 3.8;
        const isGlass = i % 3 === 0;
        particles.push({
          x: cx + (Math.random() - 0.5) * 14,
          y: cy + (Math.random() - 0.5) * 14,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.9,
          size: isGlass ? 3 + Math.random() * 4.5 : 3 + Math.random() * 4.8,
          alpha: 1,
          life: 0,
          maxLife: 36 + Math.random() * 18,
          kind: isGlass ? 'glass' : 'sparkle',
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.22,
          color: isGlass ? '#E0F2FE' : Math.random() > 0.35 ? '#FFFFFF' : '#FDE68A',
        });
      }
    };

    const spawnShimmer = (cx: number, cy: number, color = '#7DD3FC', countOverride?: number) => {
      const count = prefersReducedMotion ? 3 : countOverride ?? 7;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.7 + Math.random() * 2.2;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.3,
          size: 2.2 + Math.random() * 3.2,
          alpha: 0.95,
          life: 0,
          maxLife: 24 + Math.random() * 14,
          kind: 'shimmer',
          angle: 0,
          spin: 0,
          color,
        });
      }
    };

    const spawnAirPuffParticles = (cx: number, cy: number) => {
      const count = prefersReducedMotion ? 3 : 8;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.8 + Math.random() * 3.2;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 3 + Math.random() * 4,
          alpha: 0.55,
          life: 0,
          maxLife: 18 + Math.random() * 10,
          kind: 'airpuff',
          angle: 0,
          spin: 0,
          color: '#BAE6FD',
        });
      }
    };

    const spawnEdgeEscapeBurst = (cx: number, cy: number, side: 'left' | 'right' | 'top' | 'bottom') => {
      const outAngle =
        side === 'left' ? Math.PI : side === 'right' ? 0 : side === 'top' ? -Math.PI / 2 : Math.PI / 2;

      // Crisp expanding air-puff ring at the border
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(outAngle) * 0.9,
        vy: Math.sin(outAngle) * 0.9,
        size: 6,
        alpha: 0.9,
        life: 0,
        maxLife: 16,
        kind: 'airpuff',
        angle: 0,
        spin: 0,
        color: '#E0F2FE',
      });

      const count = prefersReducedMotion ? 4 : 10;
      for (let i = 0; i < count; i++) {
        const spread = outAngle + (Math.random() - 0.5) * 1.45;
        const speed = 2.0 + Math.random() * 3.4;
        particles.push({
          x: cx + Math.cos(spread) * 3,
          y: cy + Math.sin(spread) * 3,
          vx: Math.cos(spread) * speed,
          vy: Math.sin(spread) * speed,
          size: 2.2 + Math.random() * 3.4,
          alpha: 0.85,
          life: 0,
          maxLife: 16 + Math.random() * 10,
          kind: i % 3 === 0 ? 'sparkle' : 'airpuff',
          angle: 0,
          spin: 0,
          color: i % 2 === 0 ? '#BAE6FD' : '#FFFFFF',
        });
      }
    };

    const spawnFloatingFeedback = (x: number, y: number, text: string, color = '#FBBF24') => {
      feedbacks.push({
        x,
        y: y - 10,
        text,
        alpha: 1,
        vy: -0.9,
        color,
      });
    };

    // --- Evaluation & Finale Reveal ---
    const computeSummary = (): RepairSummary => {
      const elapsedSec = Math.max(1, Math.round((performance.now() - runStartTime) / 1000));
      const trappedDust = dustSpecks.filter((d) => !d.removed).length;
      const leftoverSmudgeAmount = smudges.reduce(
        (acc, s) => acc + (s.removed ? 0 : 1 - s.cleanProgress),
        0
      );
      const leftoverSmudges = smudges.filter((s) => !s.removed).length;
      const trappedBubbles = Math.round(
        bubbles.filter((b) => !b.removed && !b.exiting).reduce((acc, b) => acc + b.areaWeight, 0)
      );

      const dustRatio = (dustSpecks.length - trappedDust) / dustSpecks.length;
      const smudgeRatio = (smudges.length - leftoverSmudgeAmount) / smudges.length;
      const bubbleRatio = Math.max(0, (bubbles.length - trappedBubbles) / bubbles.length);
      const misalignFactor = 1 - protectorAlign.misalignmentScore * 0.18;
      const cleanliness = Math.round(((dustRatio + smudgeRatio + bubbleRatio) / 3) * misalignFactor * 100);
      const misaligned = protectorAlign.misalignmentScore > 0.08;

      const dustPenalty = trappedDust * 3.2;
      const smudgePenalty = leftoverSmudgeAmount * 5.2;
      const bubblePenalty = trappedBubbles * 7.5;
      const scuffPenalty = bareScreenHits * 4.5;
      const misalignPenalty = protectorAlign.misalignmentScore * 16;
      const timePenalty = Math.max(0, elapsedSec - 48) * 0.8;
      const slopPenalty = Math.max(0, excessSwipes - 8) * 1.1;

      const rawScore = Math.max(
        18,
        Math.min(
          100,
          Math.round(
            100 -
              dustPenalty -
              smudgePenalty -
              bubblePenalty -
              scuffPenalty -
              misalignPenalty -
              timePenalty -
              slopPenalty
          )
        )
      );

      let stars: 1 | 2 | 3 = rawScore >= 84 && cleanliness >= 94 && !misaligned ? 3 : rawScore >= 54 ? 2 : 1;
      if (trappedBubbles >= 3 || leftoverSmudges >= 4 || trappedDust >= 6 || protectorAlign.misalignmentScore > 0.3) {
        stars = Math.min(stars, 2) as 1 | 2;
      }
      if (trappedBubbles >= 5 && (leftoverSmudges >= 4 || trappedDust >= 6)) {
        stars = 1;
      }

      const label =
        stars === 3
          ? 'Flawless Repair!'
          : stars === 2
          ? misaligned
            ? 'Slightly Crooked'
            : cleanliness < 90
            ? 'Cloudy Finish'
            : 'Good Repair!'
          : trappedDust + leftoverSmudges + trappedBubbles > 4
          ? 'Needs Proper Clean'
          : 'Rough Repair';

      let quote = '';
      if (stars === 3) {
        const cleanQuotes = [
          'Not a single speck—did you just swap in a brand-new phone?',
          'Wait, is there even glass on here? This is pure wizardry.',
          'I can check my hair in this reflection. Five stars!',
        ];
        quote = cleanQuotes[Math.floor(Math.random() * cleanQuotes.length)];
      } else if (stars === 2) {
        if (misaligned) {
          quote = 'Super clear! Just hanging slightly off-center like modern art.';
        } else if (trappedBubbles > 0) {
          quote = 'Love the screen, though that trapped air bubble has a name now.';
        } else if (leftoverSmudges > 0) {
          quote = 'Pretty solid! Just feels like it survived a light fingerprint storm.';
        } else if (trappedDust > 0) {
          quote = 'Nice install—I’ll just pretend that speck of dust is a star.';
        } else {
          quote = 'Works great! Only a couple tiny battle scars on the glass.';
        }
      } else {
        if (misaligned && trappedBubbles >= 2) {
          quote = 'Wait… is the glass crooked, or am I tilting my whole head?';
        } else if (trappedBubbles >= 3) {
          quote = 'Did you install bubble wrap instead of tempered glass?';
        } else if (trappedDust > 0 && leftoverSmudges > 0) {
          quote = 'I asked for a screen protector, not an archaeological time capsule.';
        } else if (trappedDust > 0) {
          quote = 'Pretty sure you sealed an entire dust bunny under there.';
        } else if (leftoverSmudges > 0) {
          quote = 'It’s like reading my texts through a steamy bathroom mirror.';
        } else {
          quote = 'Well, it technically turns on… I’ll just squint.';
        }
      }

      return {
        stars,
        label,
        quote,
        cleanliness,
        scuffs: bareScreenHits,
        trappedDust,
        leftoverSmudges,
        trappedBubbles,
        misaligned,
        seconds: elapsedSec,
        score: rawScore,
      };
    };

    const startFinaleReveal = () => {
      currentStage = 'FINALE_REVEAL';
      tool.dragging = false;
      pointer.down = false;
      finaleStartTime = performance.now();
      screenPower = 0;

      const computed = computeSummary();
      setSummary(computed);
      setStage('FINALE_REVEAL');
      playCompletionChime(computed.stars);
    };

    // --- Manual Stage Advance (NO auto-skip; Stage 1 must be 100% cleared!) ---
    const checkStage1ClearStatus = () => {
      const allCleared = shards.every((s) => s.removed);
      if (allCleared) {
        setStage1Cleared(true);
      }
    };

    const initStage2Align = () => {
      const dirX = Math.random() > 0.5 ? 1 : -1;
      const dirY = Math.random() > 0.5 ? 1 : -1;
      protectorAlign.offsetX = dirX * (22 + Math.random() * 14);
      protectorAlign.offsetY = dirY * (20 + Math.random() * 16);
      const initDeg = (Math.random() > 0.5 ? 1 : -1) * (5 + Math.floor(Math.random() * 4));
      protectorTiltDegRef.current = initDeg;
      protectorAlign.angle = (initDeg * Math.PI) / 180;
      protectorAlign.dragging = false;
      protectorAlign.aligned = false;
      protectorAlign.placedOffsetX = 0;
      protectorAlign.placedOffsetY = 0;
      protectorAlign.placedAngle = 0;
      protectorAlign.misalignmentScore = 0;
      setProtectorTiltDeg(initDeg);
      setProtectorAligned(false);
    };

    backToCleanSignalRef.current = () => {
      if (currentStage !== 'STAGE_2_ALIGN') return;
      pointer.down = false;
      protectorAlign.dragging = false;
      currentStage = 'STAGE_2_CLEAN';
      parkToolAtDock();
      lastInteractionTime = performance.now();
      setStage('STAGE_2_CLEAN');
    };

    const advanceStage = () => {
      pointer.down = false;
      pointer.pressingShardId = -1;
      tool.dragging = false;
      protectorAlign.dragging = false;
      lastInteractionTime = performance.now();

      if (currentStage === 'STAGE_1_GLASS') {
        if (!shards.every((s) => s.removed)) {
          return; // Stage 1 MUST be completely cleared before moving on!
        }
        currentStage = 'STAGE_2_CLEAN';
        parkToolAtDock();
        setStage('STAGE_2_CLEAN');
      } else if (currentStage === 'STAGE_2_CLEAN') {
        initStage2Align();
        currentStage = 'STAGE_2_ALIGN';
        setStage('STAGE_2_ALIGN');
      } else if (currentStage === 'STAGE_2_ALIGN') {
        const posErr = Math.hypot(protectorAlign.offsetX, protectorAlign.offsetY);
        const degErr = Math.abs(protectorTiltDegRef.current);
        if (posErr <= 7 && degErr <= 1.2) {
          protectorAlign.placedOffsetX = 0;
          protectorAlign.placedOffsetY = 0;
          protectorAlign.placedAngle = 0;
          protectorAlign.misalignmentScore = 0;
        } else {
          protectorAlign.placedOffsetX = protectorAlign.offsetX;
          protectorAlign.placedOffsetY = protectorAlign.offsetY;
          protectorAlign.placedAngle = protectorAlign.angle;
          protectorAlign.misalignmentScore = Math.min(1, posErr / 36 + degErr / 14);
        }
        currentStage = 'TRANSITION_PROTECTOR';
        protectorDropProgress = 0;
        stageClearHoldStart = performance.now();
        parkToolAtDock();
        setStage('TRANSITION_PROTECTOR');
      } else if (currentStage === 'STAGE_3_BUBBLES') {
        startFinaleReveal();
      }
    };
    advanceStageSignalRef.current = advanceStage;

    // --- Stage Interaction Logic ---
    const applyShardPressure = (shard: Shard, amount: number) => {
      if (shard.removed) return;
      shard.pressure += amount;
      shard.shake = 1;

      if (shard.pressure >= shard.maxPressure) {
        shard.removed = true;
        if (shard.maxPressure >= 3 && !prefersReducedMotion) {
          phoneShake = 1;
        } else if (shard.maxPressure === 2 && !prefersReducedMotion) {
          phoneShake = Math.max(phoneShake, 0.5);
        }

        const sx = screenRect.x + shard.centroid.x * screenRect.w;
        const sy = screenRect.y + shard.centroid.y * screenRect.h;

        // Harder & medium shards peel/flip off visibly in a dynamic arc!
        const outDirX = shard.centroid.x < 0.5 ? -1 : 1;
        peelingShards.push({
          poly: shard.poly,
          centroid: shard.centroid,
          xOffset: 0,
          yOffset: -4,
          vx: outDirX * (90 + Math.random() * 80),
          vy: -130 - Math.random() * 70,
          rot: 0,
          vRot: outDirX * (2.5 + Math.random() * 2.8),
          scale: shard.maxPressure >= 2 ? 1.07 : 1.03,
          alpha: 1,
          isThick: shard.maxPressure >= 2,
        });

        spawnShardParticles(sx, sy);
        playGlassClink(shards.filter((s) => s.removed).length * 0.32, shard.maxPressure);
        checkStage1ClearStatus();
      } else {
        playPressureCreak();
      }
    };

    const handleStage1TapOrSwipe = (canvasX: number, canvasY: number, amount: number, isSwipe: boolean) => {
      const nx = (canvasX - screenRect.x) / screenRect.w;
      const ny = (canvasY - screenRect.y) / screenRect.h;
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;

      let hitShard: Shard | null = null;
      for (const shard of shards) {
        if (!shard.removed && pointInPoly(nx, ny, shard.poly)) {
          hitShard = shard;
          break;
        }
      }

      const activeGlassTool = glassToolRef.current;
      const powerMult =
        activeGlassTool === 'spudger' ? 1.45 : activeGlassTool === 'tweezers' ? 1.15 : 0.85;

      if (hitShard) {
        pointer.pressingShardId = hitShard.id;
        applyShardPressure(hitShard, amount * powerMult);
      } else if (isSwipe) {
        // Suction cup is gentle and doesn't scratch bare OLED; spudger scratches easily; tweezers moderate
        if (activeGlassTool === 'suction') return;
        const now = performance.now();
        const cooldown = activeGlassTool === 'spudger' ? 320 : 520;
        if (now - lastScuffTime > cooldown) {
          lastScuffTime = now;
          bareScreenHits++;
          scuffMarks.push({
            x: nx,
            y: ny,
            angle: Math.random() * Math.PI,
            len: 0.04 + Math.random() * 0.04,
          });
          spawnFloatingFeedback(canvasX, canvasY, 'Careful!', '#FBBF24');
          playScuffSound();
        }
      }
    };

    const applyTapeDustPickup = (cx: number, cy: number) => {
      const halfW = tool.width * 0.42;
      const halfH = tool.height * 0.46;
      let pickedAny = false;

      for (const d of dustSpecks) {
        if (d.removed) continue;
        const dx = screenRect.x + d.x * screenRect.w;
        const dy = screenRect.y + d.y * screenRect.h;
        if (Math.abs(dx - cx) < halfW && Math.abs(dy - cy) < halfH) {
          d.removed = true;
          pickedAny = true;
          spawnShimmer(dx, dy, '#BAE6FD', 4);
        }
      }

      if (pickedAny) {
        playTapeDab();
      }
    };

    const applyAirBlower = (cx: number, cy: number) => {
      const nx = (cx - screenRect.x) / screenRect.w;
      const ny = (cy - screenRect.y) / screenRect.h;
      if (nx < -0.1 || nx > 1.1 || ny < -0.1 || ny > 1.1) return;

      playAirPuff();
      spawnAirPuffParticles(cx, cy);

      for (const d of dustSpecks) {
        if (d.removed) continue;
        const dx = d.x - nx;
        const dy = d.y - ny;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.3) {
          const force = (1 - dist / 0.3) * 1.5;
          const len = dist || 0.01;
          d.vx += (dx / len) * force;
          d.vy += (dy / len) * force;
        }
      }
    };

    const applyAlcoholWipe = (prevX: number, prevY: number, cx: number, cy: number) => {
      const speed = Math.hypot(cx - prevX, cy - prevY);
      if (speed > 2) {
        playAlcoholRub(speed);
      }

      const nx = (cx - screenRect.x) / screenRect.w;
      const ny = (cy - screenRect.y) / screenRect.h;
      if (nx >= -0.05 && nx <= 1.05 && ny >= -0.05 && ny <= 1.05 && speed > 1.2) {
        alcoholTrails.push({
          x: cx,
          y: cy,
          r: tool.width * 0.3,
          age: 0,
          maxAge: 2.0,
        });
      }

      const padRadius = tool.width * 0.38;
      for (const sm of smudges) {
        if (sm.removed) continue;
        const sx = screenRect.x + sm.x * screenRect.w;
        const sy = screenRect.y + sm.y * screenRect.h;
        const dist = Math.hypot(sx - cx, sy - cy);
        const reach = padRadius + sm.rx * screenRect.w * 0.55;

        if (dist < reach) {
          const boost = Math.max(0.08, Math.min(0.32, speed * 0.012 + 0.06));
          sm.cleanProgress = Math.min(1, sm.cleanProgress + boost);
          if (sm.cleanProgress >= 0.96) {
            sm.cleanProgress = 1;
            sm.removed = true;
            spawnShimmer(sx, sy, '#A7F3D0', 5);
          }
        }
      }
    };

    let lastWaveEmitX = -999;
    let lastWaveEmitY = -999;

    const applySqueegeePush = (prevX: number, prevY: number, currX: number, currY: number) => {
      const moveX = currX - prevX;
      const moveY = currY - prevY;
      const speed = Math.hypot(moveX, moveY);
      if (speed > 1.5) {
        playSqueegeeWhisper(speed);
      }

      // Emit glossy "adhesion wave" trail spreading out behind the rubber blade
      const insideScreen =
        currX >= screenRect.x - 16 &&
        currX <= screenRect.x + screenRect.w + 16 &&
        currY >= screenRect.y - 16 &&
        currY <= screenRect.y + screenRect.h + 16;

      if (insideScreen && speed > 1.6 && Math.hypot(currX - lastWaveEmitX, currY - lastWaveEmitY) > 10) {
        lastWaveEmitX = currX;
        lastWaveEmitY = currY;
        adhesionWaves.push({
          x: currX,
          y: currY,
          width: tool.width * 0.88,
          angle: tool.tilt,
          age: 0,
          maxAge: 0.78,
        });
      }

      // Rubber blade contact line sits centered right at (currX, currY) = 45px above finger
      const halfBlade = tool.width * 0.48;
      let touchedBubble = false;

      for (const b of bubbles) {
        if (b.removed || b.exiting) continue;
        const bx = screenRect.x + b.x * screenRect.w;
        const by = screenRect.y + b.y * screenRect.h;
        const br = b.radius * screenRect.w;

        const cosT = Math.cos(tool.tilt);
        const sinT = Math.sin(tool.tilt);
        const relX = bx - currX;
        const relY = by - currY;
        const localAlongBlade = relX * cosT + relY * sinT;
        const clampedAlong = Math.max(-halfBlade, Math.min(halfBlade, localAlongBlade));
        const closestX = currX + clampedAlong * cosT;
        const closestY = currY + clampedAlong * sinT;
        const dist = Math.hypot(bx - closestX, by - closestY);

        if (dist < br + 24) {
          touchedBubble = true;
          let pushX = moveX;
          let pushY = moveY;
          if (speed < 1.2) {
            pushX = bx - closestX;
            pushY = by - closestY;
            const len = Math.hypot(pushX, pushY) || 1;
            pushX = (pushX / len) * 3.8;
            pushY = (pushY / len) * 3.8;
          }

          const normDx = pushX / screenRect.w;
          const normDy = pushY / screenRect.h;
          b.x += normDx * 0.86;
          b.y += normDy * 0.86;
          b.vx = Math.max(-1.9, Math.min(1.9, b.vx + normDx * 5.6));
          b.vy = Math.max(-1.9, Math.min(1.9, b.vy + normDy * 5.6));

          // Dynamic flatten & elongate along the squeegee edge
          b.squish = Math.min(0.88, b.squish + 0.34);
          b.squishAngle = Math.atan2(pushY, pushX);
        }
      }

      if (!touchedBubble && speed > 18 && currY < screenRect.y + screenRect.h) {
        excessSwipes++;
      }
    };

    // --- Pointer Events (with 45px upward touch offset so thumb never blocks tool or tip) ---
    const getCanvasCoords = (e: PointerEvent): Point => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      const rawPt = getCanvasCoords(e);
      const tipX = rawPt.x;
      const tipY = rawPt.y - TOUCH_OFFSET_Y;

      lastInteractionTime = performance.now();
      pointer.down = true;
      pointer.activeOnCanvas = true;
      pointer.fingerX = rawPt.x;
      pointer.fingerY = rawPt.y;
      pointer.x = tipX;
      pointer.y = tipY;
      pointer.prevX = tipX;
      pointer.prevY = tipY;
      pointer.pressingShardId = -1;

      if (currentStage === 'STAGE_1_GLASS') {
        handleStage1TapOrSwipe(tipX, tipY, 1.0, false);
      } else if (currentStage === 'STAGE_2_CLEAN') {
        tool.dragging = true;
        tool.targetX = tipX;
        tool.targetY = tipY;
        const activeClean = cleanToolRef.current;
        if (activeClean === 'tape') applyTapeDustPickup(tipX, tipY);
        else if (activeClean === 'blower') applyAirBlower(tipX, tipY);
        else applyAlcoholWipe(tool.x, tool.y, tipX, tipY);
      } else if (currentStage === 'STAGE_2_ALIGN') {
        protectorAlign.dragging = true;
      } else if (currentStage === 'STAGE_3_BUBBLES') {
        tool.dragging = true;
        tool.targetX = tipX;
        tool.targetY = tipY;
        lastWaveEmitX = tipX;
        lastWaveEmitY = tipY;
        applySqueegeePush(tool.x, tool.y, tipX, tipY);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rawPt = getCanvasCoords(e);
      const rawDx = rawPt.x - pointer.fingerX;
      const rawDy = rawPt.y - pointer.fingerY;
      const tipX = rawPt.x;
      const tipY = rawPt.y - TOUCH_OFFSET_Y;

      pointer.activeOnCanvas = true;
      pointer.fingerX = rawPt.x;
      pointer.fingerY = rawPt.y;
      if (pointer.down) {
        lastInteractionTime = performance.now();
      }

      if (currentStage === 'STAGE_1_GLASS') {
        const nx = (tipX - screenRect.x) / screenRect.w;
        const ny = (tipY - screenRect.y) / screenRect.h;
        for (const shard of shards) {
          shard.hover = !shard.removed && pointInPoly(nx, ny, shard.poly);
        }
        if (pointer.down) {
          const dist = Math.hypot(tipX - pointer.prevX, tipY - pointer.prevY);
          if (dist > 7) {
            const steps = Math.max(1, Math.ceil(dist / 12));
            for (let i = 1; i <= steps; i++) {
              const t = i / steps;
              handleStage1TapOrSwipe(
                pointer.prevX + (tipX - pointer.prevX) * t,
                pointer.prevY + (tipY - pointer.prevY) * t,
                0.7,
                true
              );
            }
          }
        }
      } else if (pointer.down && protectorAlign.dragging && currentStage === 'STAGE_2_ALIGN') {
        protectorAlign.offsetX = Math.max(-68, Math.min(68, protectorAlign.offsetX + rawDx));
        protectorAlign.offsetY = Math.max(-72, Math.min(72, protectorAlign.offsetY + rawDy));
        evaluateProtectorAlignment(true);
      } else if (
        pointer.down &&
        tool.dragging &&
        (currentStage === 'STAGE_2_CLEAN' || currentStage === 'STAGE_3_BUBBLES')
      ) {
        tool.targetX = tipX;
        tool.targetY = tipY;
        const dist = Math.hypot(tipX - pointer.prevX, tipY - pointer.prevY);
        const steps = Math.max(1, Math.ceil(dist / 10));
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const prevT = (i - 1) / steps;
          const sx = pointer.prevX + (tipX - pointer.prevX) * t;
          const sy = pointer.prevY + (tipY - pointer.prevY) * t;
          const prevSx = pointer.prevX + (tipX - pointer.prevX) * prevT;
          const prevSy = pointer.prevY + (tipY - pointer.prevY) * prevT;

          if (currentStage === 'STAGE_2_CLEAN') {
            const activeClean = cleanToolRef.current;
            if (activeClean === 'tape') applyTapeDustPickup(sx, sy);
            else if (activeClean === 'blower') {
              if (i === steps) applyAirBlower(sx, sy);
            } else applyAlcoholWipe(prevSx, prevSy, sx, sy);
          } else if (currentStage === 'STAGE_3_BUBBLES') {
            applySqueegeePush(prevSx, prevSy, sx, sy);
          }
        }
      }

      pointer.prevX = tipX;
      pointer.prevY = tipY;
      pointer.x = tipX;
      pointer.y = tipY;
    };

    const onPointerUp = (e: PointerEvent) => {
      pointer.down = false;
      pointer.pressingShardId = -1;
      tool.dragging = false;
      protectorAlign.dragging = false;
      if (e.pointerType !== 'mouse') {
        pointer.activeOnCanvas = false;
      }
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    };

    const onPointerLeave = () => {
      if (!pointer.down) {
        pointer.activeOnCanvas = false;
        for (const shard of shards) {
          shard.hover = false;
        }
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);

    // --- Reset Controller (Randomize Chassis Color & Crack Layout) ---
    const resetGame = () => {
      const candidates = PHONE_FINISHES.map((_, i) => i).filter((i) => i !== finishIdx);
      finishIdx = candidates[Math.floor(Math.random() * candidates.length)];
      setChassisName(PHONE_FINISHES[finishIdx].name);

      shards = generateShards();
      peelingShards = [];
      dustSpecks = generateDust();
      smudges = generateAlcoholSmudges();
      alcoholTrails = [];
      bubbles = generateBubbles();
      adhesionWaves = [];
      particles = [];
      feedbacks = [];
      scuffMarks = [];
      bareScreenHits = 0;
      excessSwipes = 0;
      phoneShake = 0;
      screenPower = 0;
      protectorAlign.offsetX = 0;
      protectorAlign.offsetY = 0;
      protectorAlign.angle = 0;
      protectorAlign.dragging = false;
      protectorAlign.aligned = false;
      protectorAlign.placedOffsetX = 0;
      protectorAlign.placedOffsetY = 0;
      protectorAlign.placedAngle = 0;
      protectorAlign.misalignmentScore = 0;
      protectorTiltDegRef.current = 0;
      setProtectorAligned(false);
      setProtectorTiltDeg(0);
      runStartTime = performance.now();
      lastInteractionTime = performance.now();
      currentStage = 'STAGE_1_GLASS';
      protectorDropProgress = 0;
      tool.initialized = false;
      updateLayout();
      setCopied(false);
      setStage1Cleared(false);
      setStage('STAGE_1_GLASS');
      setRepairCount((c) => c + 1);
    };
    resetSignalRef.current = resetGame;

    // --- Drawing Routines ---
    const drawWorkbenchBackground = () => {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      const grid = 28;
      for (let gx = grid; gx < width; gx += grid) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = grid; gy < height; gy += grid) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      const glow = ctx.createRadialGradient(
        width / 2,
        height / 2,
        phoneRect.w * 0.2,
        width / 2,
        height / 2,
        phoneRect.h * 0.72
      );
      if (currentStage === 'FINALE_REVEAL' || currentStage === 'RESULT') {
        glow.addColorStop(0, 'rgba(16, 185, 129, 0.24)');
        glow.addColorStop(0.55, 'rgba(56, 189, 248, 0.11)');
        glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      } else {
        glow.addColorStop(0, 'rgba(56, 189, 248, 0.09)');
        glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      }
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    };

    const drawSmartphoneAndLayers = (timeMs: number) => {
      const finish = PHONE_FINISHES[finishIdx];
      const shakeX = phoneShake > 0 ? (Math.random() - 0.5) * phoneShake * 6 : 0;
      const shakeY = phoneShake > 0 ? (Math.random() - 0.5) * phoneShake * 6 : 0;

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // Phone drop shadow
      ctx.save();
      ctx.shadowColor =
        currentStage === 'FINALE_REVEAL' || currentStage === 'RESULT'
          ? 'rgba(16, 185, 129, 0.36)'
          : 'rgba(2, 6, 23, 0.65)';
      ctx.shadowBlur = currentStage === 'FINALE_REVEAL' || currentStage === 'RESULT' ? 40 : 28;
      ctx.shadowOffsetY = 14;
      drawRoundedRectPath(ctx, phoneRect);
      ctx.fillStyle = finish.frameDark;
      ctx.fill();
      ctx.restore();

      // Side hardware buttons
      ctx.save();
      ctx.fillStyle = finish.rim;
      const btnW = 3;
      ctx.beginPath();
      ctx.roundRect(phoneRect.x - btnW + 1, phoneRect.y + phoneRect.h * 0.22, btnW, phoneRect.h * 0.075, 2);
      ctx.roundRect(phoneRect.x - btnW + 1, phoneRect.y + phoneRect.h * 0.32, btnW, phoneRect.h * 0.075, 2);
      ctx.roundRect(phoneRect.x + phoneRect.w - 1, phoneRect.y + phoneRect.h * 0.26, btnW, phoneRect.h * 0.11, 2);
      ctx.fill();
      ctx.restore();

      // Outer anodized chassis
      const frameGrad = ctx.createLinearGradient(
        phoneRect.x,
        phoneRect.y,
        phoneRect.x + phoneRect.w,
        phoneRect.y + phoneRect.h
      );
      frameGrad.addColorStop(0, finish.frameLight);
      frameGrad.addColorStop(0.5, finish.frameDark);
      frameGrad.addColorStop(1, finish.frameLight);
      drawRoundedRectPath(ctx, phoneRect);
      ctx.fillStyle = frameGrad;
      ctx.fill();

      // Inner rim highlight
      ctx.save();
      drawRoundedRectPath(ctx, {
        x: phoneRect.x + 1,
        y: phoneRect.y + 1,
        w: phoneRect.w - 2,
        h: phoneRect.h - 2,
        r: Math.max(8, phoneRect.r - 1),
      });
      ctx.strokeStyle =
        currentStage === 'FINALE_REVEAL' || currentStage === 'RESULT'
          ? 'rgba(255, 255, 255, 0.55)'
          : 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();

      // Clip to OLED Screen
      ctx.save();
      drawRoundedRectPath(ctx, screenRect);
      ctx.clip();

      ctx.fillStyle = '#070C17';
      ctx.fillRect(screenRect.x, screenRect.y, screenRect.w, screenRect.h);

      const wallOpacity = 0.18 + screenPower * 0.82;
      ctx.save();
      ctx.globalAlpha = wallOpacity;

      const wallGrad = ctx.createLinearGradient(
        screenRect.x,
        screenRect.y,
        screenRect.x + screenRect.w,
        screenRect.y + screenRect.h
      );
      wallGrad.addColorStop(0, finish.wallTop);
      wallGrad.addColorStop(0.52, finish.wallMid);
      wallGrad.addColorStop(1, finish.wallBot);
      ctx.fillStyle = wallGrad;
      ctx.fillRect(screenRect.x, screenRect.y, screenRect.w, screenRect.h);

      const orb1 = ctx.createRadialGradient(
        screenRect.x + screenRect.w * 0.28,
        screenRect.y + screenRect.h * 0.34,
        4,
        screenRect.x + screenRect.w * 0.28,
        screenRect.y + screenRect.h * 0.34,
        screenRect.w * 0.72
      );
      orb1.addColorStop(0, finish.orbA);
      orb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = orb1;
      ctx.fillRect(screenRect.x, screenRect.y, screenRect.w, screenRect.h);

      const orb2 = ctx.createRadialGradient(
        screenRect.x + screenRect.w * 0.78,
        screenRect.y + screenRect.h * 0.72,
        4,
        screenRect.x + screenRect.w * 0.78,
        screenRect.y + screenRect.h * 0.72,
        screenRect.w * 0.65
      );
      orb2.addColorStop(0, finish.orbB);
      orb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = orb2;
      ctx.fillRect(screenRect.x, screenRect.y, screenRect.w, screenRect.h);

      ctx.beginPath();
      ctx.moveTo(screenRect.x, screenRect.y + screenRect.h * 0.64);
      ctx.bezierCurveTo(
        screenRect.x + screenRect.w * 0.35,
        screenRect.y + screenRect.h * 0.52,
        screenRect.x + screenRect.w * 0.66,
        screenRect.y + screenRect.h * 0.74,
        screenRect.x + screenRect.w,
        screenRect.y + screenRect.h * 0.58
      );
      ctx.lineTo(screenRect.x + screenRect.w, screenRect.y + screenRect.h);
      ctx.lineTo(screenRect.x, screenRect.y + screenRect.h);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.fill();

      if (screenPower > 0.05) {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        ctx.fillStyle = `rgba(248, 250, 252, ${0.95 * screenPower})`;
        ctx.font = `600 ${Math.round(screenRect.w * 0.2)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${hh}:${mm}`, screenRect.x + screenRect.w / 2, screenRect.y + screenRect.h * 0.24);

        const dateStr = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
        ctx.fillStyle = `rgba(226, 232, 240, ${0.75 * screenPower})`;
        ctx.font = `500 ${Math.round(screenRect.w * 0.055)}px "DM Sans", sans-serif`;
        ctx.fillText(dateStr, screenRect.x + screenRect.w / 2, screenRect.y + screenRect.h * 0.325);
      }
      ctx.restore();

      const islandW = screenRect.w * 0.3;
      const islandH = Math.max(12, screenRect.w * 0.072);
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.roundRect(screenRect.x + (screenRect.w - islandW) / 2, screenRect.y + 8, islandW, islandH, islandH / 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(screenRect.x + screenRect.w / 2 + islandW * 0.24, screenRect.y + 8 + islandH / 2, islandH * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = '#1E293B';
      ctx.fill();

      ctx.fillStyle = `rgba(248, 250, 252, ${0.15 + screenPower * 0.45})`;
      ctx.beginPath();
      ctx.roundRect(screenRect.x + screenRect.w * 0.32, screenRect.y + screenRect.h - 10, screenRect.w * 0.36, 3.5, 2);
      ctx.fill();

      // Micro-scuff marks
      for (const sc of scuffMarks) {
        const sx = screenRect.x + sc.x * screenRect.w;
        const sy = screenRect.y + sc.y * screenRect.h;
        const half = (sc.len * screenRect.w) / 2;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sc.angle);
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.28)';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(-half, 0);
        ctx.lineTo(half, 0);
        ctx.stroke();
        ctx.restore();
      }

      // Layer: Alcohol Oil Smudges
      for (const sm of smudges) {
        if (sm.removed) continue;
        const remaining = 1 - sm.cleanProgress;
        if (remaining <= 0.02) continue;
        const sx = screenRect.x + sm.x * screenRect.w;
        const sy = screenRect.y + sm.y * screenRect.h;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sm.angle);
        ctx.scale(1, sm.ry / sm.rx);
        const sg = ctx.createRadialGradient(0, 0, 1, 0, 0, sm.rx * screenRect.w);
        const baseOp =
          currentStage === 'STAGE_2_CLEAN'
            ? 0.56
            : currentStage === 'FINALE_REVEAL' || currentStage === 'RESULT'
            ? 0.42
            : 0.32;
        sg.addColorStop(0, `rgba(226, 232, 240, ${baseOp * remaining})`);
        sg.addColorStop(0.6, `rgba(203, 213, 225, ${baseOp * 0.55 * remaining})`);
        sg.addColorStop(1, 'rgba(203, 213, 225, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, sm.rx * screenRect.w, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Stage 2: Visible Alcohol Wet Sheen Trail evaporating smoothly over 2 seconds
      for (const tr of alcoholTrails) {
        const lifeRatio = Math.max(0, 1 - tr.age / tr.maxAge);
        const eased = lifeRatio * lifeRatio;
        const g = ctx.createRadialGradient(tr.x, tr.y, 1, tr.x, tr.y, tr.r);
        g.addColorStop(0, `rgba(224, 242, 254, ${0.38 * eased})`);
        g.addColorStop(0.65, `rgba(125, 211, 252, ${0.22 * eased})`);
        g.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer: Random Dust Specks & Lint Fibers
      for (const d of dustSpecks) {
        if (d.removed) continue;
        const dx = screenRect.x + d.x * screenRect.w;
        const dy = screenRect.y + d.y * screenRect.h;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(d.angle);
        if (d.kind === 'fiber') {
          ctx.strokeStyle = `rgba(241, 245, 249, ${d.alpha * 0.92})`;
          ctx.lineWidth = 1.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-d.size * 1.4, -1);
          ctx.quadraticCurveTo(0, 2.2, d.size * 1.4, -0.5);
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(248, 250, 252, ${d.alpha})`;
          ctx.beginPath();
          ctx.arc(0, 0, d.size * 0.68, 0, Math.PI * 2);
          ctx.fill();
          if (currentStage === 'STAGE_2_CLEAN') {
            ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(0, 0, d.size * 1.5, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Layer: Stage 1 — 20 Shattered Glass Shards with Lifting/Flex Animation for Harder Shards
      if (currentStage === 'STAGE_1_GLASS') {
        const remainingRatio = shards.filter((s) => !s.removed).length / shards.length;
        ctx.fillStyle = `rgba(15, 23, 42, ${0.22 * remainingRatio})`;
        ctx.fillRect(screenRect.x, screenRect.y, screenRect.w, screenRect.h);

        for (const shard of shards) {
          if (shard.removed) continue;
          const liftRatio = Math.min(1, shard.pressure / shard.maxPressure);
          const jitterX = shard.shake > 0 ? (Math.random() - 0.5) * shard.shake * 2.8 : 0;
          const jitterY = shard.shake > 0 ? (Math.random() - 0.5) * shard.shake * 2.8 : 0;
          const liftY = -liftRatio * (shard.maxPressure >= 2 ? 6.5 : 3);
          const liftScale = 1 + liftRatio * (shard.maxPressure >= 2 ? 0.06 : 0.025);

          const cx = screenRect.x + shard.centroid.x * screenRect.w;
          const cy = screenRect.y + shard.centroid.y * screenRect.h;

          // Subtle drop shadow under shard as harder pieces pry up!
          if (liftRatio > 0.05) {
            ctx.save();
            ctx.translate(cx, cy + 4 + liftRatio * 4);
            ctx.scale(liftScale, liftScale);
            ctx.translate(-cx, -cy);
            ctx.beginPath();
            shard.poly.forEach((pt, idx) => {
              const px = screenRect.x + pt.x * screenRect.w;
              const py = screenRect.y + pt.y * screenRect.h;
              if (idx === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            ctx.closePath();
            ctx.fillStyle = `rgba(2, 6, 23, ${0.42 * liftRatio})`;
            ctx.fill();
            ctx.restore();
          }

          ctx.save();
          ctx.translate(cx + jitterX, cy + jitterY + liftY);
          ctx.scale(liftScale, liftScale);
          ctx.translate(-cx, -cy);

          ctx.beginPath();
          shard.poly.forEach((pt, idx) => {
            const px = screenRect.x + pt.x * screenRect.w;
            const py = screenRect.y + pt.y * screenRect.h;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.closePath();

          const baseDensity = shard.maxPressure === 1 ? 0.26 : shard.maxPressure === 2 ? 0.42 : 0.58;
          const fillAlpha = Math.max(0.2, baseDensity * (0.55 + 0.45 * (1 - liftRatio)) + shard.tint);

          ctx.fillStyle = shard.hover
            ? `rgba(186, 230, 253, ${Math.min(0.72, fillAlpha + 0.14)})`
            : shard.maxPressure === 3
            ? `rgba(203, 224, 245, ${fillAlpha})`
            : `rgba(226, 238, 250, ${fillAlpha})`;
          ctx.fill();

          ctx.strokeStyle = shard.hover
            ? 'rgba(56, 189, 248, 0.98)'
            : shard.maxPressure === 3
            ? 'rgba(255, 255, 255, 0.92)'
            : 'rgba(255, 255, 255, 0.68)';
          ctx.lineWidth = shard.hover ? 2 : shard.maxPressure === 3 ? 1.85 : 1.25;
          ctx.stroke();

          ctx.strokeStyle =
            liftRatio > 0.15
              ? 'rgba(186, 230, 253, 0.85)'
              : shard.maxPressure === 3
              ? 'rgba(255, 255, 255, 0.6)'
              : 'rgba(255, 255, 255, 0.4)';
          ctx.lineWidth = shard.maxPressure === 3 || liftRatio > 0.15 ? 1.15 : 0.8;
          for (const [a, b] of shard.cracks) {
            ctx.beginPath();
            ctx.moveTo(screenRect.x + a.x * screenRect.w, screenRect.y + a.y * screenRect.h);
            ctx.lineTo(screenRect.x + b.x * screenRect.w, screenRect.y + b.y * screenRect.h);
            ctx.stroke();
          }

          // Stress fracture ring on stubborn shards under pressure
          if (shard.pressure > 0 && shard.maxPressure > 1) {
            ctx.beginPath();
            ctx.arc(cx, cy, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * liftRatio);
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.95)';
            ctx.lineWidth = 2.2;
            ctx.lineCap = 'round';
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Layer: Tempered Glass Screen Protector + Air Bubbles
      if (
        currentStage === 'TRANSITION_PROTECTOR' ||
        currentStage === 'STAGE_3_BUBBLES' ||
        currentStage === 'FINALE_REVEAL' ||
        currentStage === 'RESULT'
      ) {
        const dropEase =
          currentStage === 'TRANSITION_PROTECTOR' ? 1 - Math.pow(1 - protectorDropProgress, 3) : 1;
        const scale = 1.07 - 0.07 * dropEase;
        const alpha = currentStage === 'TRANSITION_PROTECTOR' ? dropEase : 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(
          screenRect.x + screenRect.w / 2 + protectorAlign.placedOffsetX,
          screenRect.y + screenRect.h / 2 + protectorAlign.placedOffsetY
        );
        ctx.rotate(protectorAlign.placedAngle);
        ctx.scale(scale, scale);
        ctx.translate(-(screenRect.x + screenRect.w / 2), -(screenRect.y + screenRect.h / 2));

        const inset = 3;
        const protRect: Rect = {
          x: screenRect.x + inset,
          y: screenRect.y + inset,
          w: screenRect.w - inset * 2,
          h: screenRect.h - inset * 2,
          r: Math.max(10, screenRect.r - inset),
        };
        drawRoundedRectPath(ctx, protRect);
        ctx.fillStyle = 'rgba(224, 242, 254, 0.06)';
        ctx.fill();
        ctx.strokeStyle =
          currentStage === 'FINALE_REVEAL' || currentStage === 'RESULT'
            ? 'rgba(167, 243, 208, 0.52)'
            : 'rgba(186, 230, 253, 0.45)';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // Stage 3: Glossy Adhesion Wave (optical bonding trail behind squeegee blade)
        if (currentStage === 'STAGE_3_BUBBLES' && adhesionWaves.length > 0) {
          ctx.save();
          drawRoundedRectPath(ctx, protRect);
          ctx.clip();
          for (const wv of adhesionWaves) {
            const t = wv.age / wv.maxAge;
            const fade = Math.max(0, 1 - t);
            const spread = 12 + t * 52;
            const halfW = wv.width * (0.48 + t * 0.22);

            ctx.save();
            ctx.translate(wv.x, wv.y);
            ctx.rotate(wv.angle);

            const waveGrad = ctx.createRadialGradient(0, 0, spread * 0.15, 0, 0, spread);
            waveGrad.addColorStop(0, `rgba(186, 230, 253, ${0.26 * fade})`);
            waveGrad.addColorStop(0.55, `rgba(125, 211, 252, ${0.18 * fade})`);
            waveGrad.addColorStop(0.85, `rgba(255, 255, 255, ${0.32 * fade})`);
            waveGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');

            ctx.scale(Math.max(1, halfW / spread), 0.72);
            ctx.fillStyle = waveGrad;
            ctx.beginPath();
            ctx.arc(0, 0, spread, 0, Math.PI * 2);
            ctx.fill();

            // Crisp sealing meniscus line
            ctx.strokeStyle = `rgba(224, 242, 254, ${0.36 * fade * fade})`;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.arc(0, 0, spread * 0.88, -Math.PI * 0.85, Math.PI * 0.85);
            ctx.stroke();

            ctx.restore();
          }
          ctx.restore();
        }

        if (
          currentStage === 'STAGE_3_BUBBLES' ||
          currentStage === 'FINALE_REVEAL' ||
          currentStage === 'RESULT' ||
          (currentStage === 'TRANSITION_PROTECTOR' && protectorDropProgress > 0.72)
        ) {
          const bubbleFade =
            currentStage === 'TRANSITION_PROTECTOR' ? (protectorDropProgress - 0.72) / 0.28 : 1;
          for (const b of bubbles) {
            if (b.removed) continue;
            const bx = screenRect.x + b.x * screenRect.w;
            const by = screenRect.y + b.y * screenRect.h;
            const mergeBoost = 1 + Math.sin(b.mergePulse * Math.PI) * 0.18;
            const br = b.radius * screenRect.w * mergeBoost;

            let stretchAngle = b.squishAngle;
            let scaleAlong = 1 - b.squish * 0.42; // Flattened along push axis
            let scalePerp = 1 + b.squish * 0.65; // Elongated along squeegee edge
            let alphaMult = 1;

            if (b.exiting && b.edgeSide) {
              const ep = Math.min(1, b.exitProgress);
              // Stretch sharply against the bezel border before popping outward
              const isHorizontalEdge = b.edgeSide === 'top' || b.edgeSide === 'bottom';
              stretchAngle = isHorizontalEdge ? Math.PI / 2 : 0;
              scaleAlong = Math.max(0.32, 1 - ep * 0.68);
              scalePerp = 1 + ep * 0.78;
              alphaMult = ep < 0.75 ? 1 : Math.max(0, 1 - (ep - 0.75) / 0.25);
            }

            ctx.save();
            ctx.globalAlpha = bubbleFade * alphaMult;
            ctx.translate(bx, by);
            ctx.rotate(stretchAngle);
            ctx.scale(scaleAlong, scalePerp);

            // Outer trapped-air pocket gradient
            const bg = ctx.createRadialGradient(-br * 0.24, -br * 0.24, br * 0.08, 0, 0, br);
            bg.addColorStop(0, 'rgba(255, 255, 255, 0.62)');
            bg.addColorStop(0.52, 'rgba(186, 230, 253, 0.3)');
            bg.addColorStop(0.86, `rgba(125, 211, 252, ${b.exiting ? 0.76 : 0.56})`);
            bg.addColorStop(1, 'rgba(255, 255, 255, 0.92)');

            ctx.beginPath();
            ctx.arc(0, 0, br, 0, Math.PI * 2);
            ctx.fillStyle = bg;
            ctx.fill();

            ctx.strokeStyle = b.exiting ? 'rgba(224, 242, 254, 0.96)' : 'rgba(255, 255, 255, 0.8)';
            ctx.lineWidth = b.exiting ? 1.65 : 1.25;
            ctx.stroke();

            // Specular curved air highlight inside pocket
            ctx.beginPath();
            ctx.arc(-br * 0.28, -br * 0.28, br * 0.28, Math.PI * 0.9, Math.PI * 1.65);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.stroke();

            ctx.restore();
          }
        }

        if (currentStage === 'FINALE_REVEAL') {
          const elapsed = (timeMs - finaleStartTime) / 1000;
          const sweepT = Math.max(0, Math.min(1, (elapsed - 0.18) / 0.95));
          if (sweepT > 0 && sweepT < 1) {
            const sweepX = screenRect.x - screenRect.w * 0.75 + sweepT * screenRect.w * 2.5;
            const gleam = ctx.createLinearGradient(
              sweepX - 70,
              screenRect.y,
              sweepX + 70,
              screenRect.y + screenRect.h * 0.55
            );
            gleam.addColorStop(0, 'rgba(255, 255, 255, 0)');
            gleam.addColorStop(0.45, 'rgba(255, 255, 255, 0.52)');
            gleam.addColorStop(0.55, 'rgba(255, 255, 255, 0.52)');
            gleam.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = gleam;
            ctx.fillRect(screenRect.x, screenRect.y, screenRect.w, screenRect.h);
          }
        } else if (currentStage === 'RESULT') {
          const sweepCycle = (timeMs % 3400) / 3400;
          const sweepX = screenRect.x - screenRect.w * 0.6 + sweepCycle * screenRect.w * 2.2;
          const gleam = ctx.createLinearGradient(
            sweepX - 45,
            screenRect.y,
            sweepX + 45,
            screenRect.y + screenRect.h * 0.6
          );
          gleam.addColorStop(0, 'rgba(255, 255, 255, 0)');
          gleam.addColorStop(0.5, 'rgba(255, 255, 255, 0.22)');
          gleam.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = gleam;
          ctx.fillRect(screenRect.x, screenRect.y, screenRect.w, screenRect.h);
        }

        ctx.restore();
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.beginPath();
      ctx.moveTo(screenRect.x, screenRect.y);
      ctx.lineTo(screenRect.x + screenRect.w * 0.65, screenRect.y);
      ctx.lineTo(screenRect.x, screenRect.y + screenRect.h * 0.45);
      ctx.closePath();
      ctx.fill();

      ctx.restore(); // End OLED screen clip
      ctx.restore(); // End micro-shake transform
    };

    // Stage 2 Align: Unclipped hovering tempered glass protector + corner alignment guides + Dynamic Island cutout
    const drawProtectorAlignmentOverlay = () => {
      if (
        currentStage !== 'STAGE_2_ALIGN' &&
        !(
          (currentStage === 'TRANSITION_PROTECTOR' ||
            currentStage === 'STAGE_3_BUBBLES' ||
            currentStage === 'FINALE_REVEAL' ||
            currentStage === 'RESULT') &&
          protectorAlign.misalignmentScore > 0.08
        )
      ) {
        return;
      }

      const inset = 3;
      const protW = screenRect.w - inset * 2;
      const protH = screenRect.h - inset * 2;
      const protR = Math.max(10, screenRect.r - inset);
      const centerX = screenRect.x + screenRect.w / 2;
      const centerY = screenRect.y + screenRect.h / 2;
      const islandW = screenRect.w * 0.3;
      const islandH = Math.max(12, screenRect.w * 0.072);

      // If already dropped crooked in Stage 3 / Finale, show overhanging glass border cleanly outside screen clip
      if (currentStage !== 'STAGE_2_ALIGN') {
        ctx.save();
        ctx.translate(centerX + protectorAlign.placedOffsetX, centerY + protectorAlign.placedOffsetY);
        ctx.rotate(protectorAlign.placedAngle);
        ctx.beginPath();
        ctx.roundRect(-protW / 2, -protH / 2, protW, protH, protR);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.06)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
        return;
      }

      const isAligned = protectorAlign.aligned;
      const guideColor = isAligned ? 'rgba(52, 211, 153, 0.92)' : 'rgba(56, 189, 248, 0.58)';

      // 1) Target Corner Brackets & Dynamic Island Cutout Target on the Phone Screen
      ctx.save();
      ctx.strokeStyle = guideColor;
      ctx.lineWidth = isAligned ? 2.2 : 1.6;
      ctx.lineCap = 'round';
      if (!isAligned) ctx.setLineDash([4, 4]);

      const corners = [
        { x: screenRect.x + inset, y: screenRect.y + inset, sx: 1, sy: 1 },
        { x: screenRect.x + screenRect.w - inset, y: screenRect.y + inset, sx: -1, sy: 1 },
        { x: screenRect.x + inset, y: screenRect.y + screenRect.h - inset, sx: 1, sy: -1 },
        { x: screenRect.x + screenRect.w - inset, y: screenRect.y + screenRect.h - inset, sx: -1, sy: -1 },
      ];
      const bracketLen = 16;
      for (const c of corners) {
        ctx.beginPath();
        ctx.moveTo(c.x + c.sx * bracketLen, c.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(c.x, c.y + c.sy * bracketLen);
        ctx.stroke();
      }

      // Target Dynamic Island guide outline
      ctx.beginPath();
      ctx.roundRect(centerX - islandW / 2, screenRect.y + 8, islandW, islandH, islandH / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 2) Hovering Tempered Glass Sheet (1:1 draggable, tilted & elevated above phone)
      ctx.save();
      ctx.translate(centerX + protectorAlign.offsetX, centerY + protectorAlign.offsetY);
      ctx.rotate(protectorAlign.angle);
      const hoverScale = isAligned ? 1.015 : 1.035;
      ctx.scale(hoverScale, hoverScale);

      // 3D elevation drop shadow below hovering tempered glass
      ctx.save();
      ctx.shadowColor = isAligned ? 'rgba(16, 185, 129, 0.28)' : 'rgba(2, 6, 23, 0.65)';
      ctx.shadowBlur = isAligned ? 20 : 24;
      ctx.shadowOffsetX = protectorAlign.offsetX * 0.12;
      ctx.shadowOffsetY = 12;
      ctx.beginPath();
      ctx.roundRect(-protW / 2, -protH / 2, protW, protH, protR);
      ctx.fillStyle = isAligned ? 'rgba(167, 243, 208, 0.12)' : 'rgba(224, 242, 254, 0.13)';
      ctx.fill();
      ctx.restore();

      // Beveled outer glass border
      ctx.beginPath();
      ctx.roundRect(-protW / 2, -protH / 2, protW, protH, protR);
      ctx.strokeStyle = isAligned ? 'rgba(52, 211, 153, 0.95)' : 'rgba(186, 230, 253, 0.88)';
      ctx.lineWidth = isAligned ? 2.2 : 1.75;
      ctx.stroke();

      // Subtle glossy reflection across hovering glass
      ctx.save();
      ctx.clip();
      const sheen = ctx.createLinearGradient(-protW / 2, -protH / 2, protW * 0.45, protH * 0.35);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.04)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(-protW / 2, -protH / 2, protW, protH);
      ctx.restore();

      // Cutout silhouette for Dynamic Island on the protector film
      ctx.strokeStyle = isAligned ? 'rgba(52, 211, 153, 0.9)' : 'rgba(224, 242, 254, 0.78)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-islandW / 2, -protH / 2 + (8 - inset), islandW, islandH, islandH / 2);
      ctx.stroke();

      // Side applicator peel/align grip ears (left & right edges)
      const tabW = 14;
      const tabH = 44;
      for (const side of [-1, 1]) {
        const tx = side === -1 ? -protW / 2 - tabW + 2 : protW / 2 - 2;
        ctx.fillStyle = isAligned ? 'rgba(16, 185, 129, 0.85)' : 'rgba(56, 189, 248, 0.82)';
        ctx.beginPath();
        ctx.roundRect(tx, -tabH / 2, tabW, tabH, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Grip lines
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        for (let r = -1; r <= 1; r++) {
          ctx.fillRect(tx + 3.5, r * 6 - 1, tabW - 7, 2);
        }
      }

      ctx.restore();
    };

    // Animated peeling/flying shards after snapping free in Stage 1
    const drawPeelingShards = () => {
      for (const ps of peelingShards) {
        const cx = screenRect.x + ps.centroid.x * screenRect.w;
        const cy = screenRect.y + ps.centroid.y * screenRect.h;

        ctx.save();
        ctx.globalAlpha = Math.max(0, ps.alpha);
        ctx.translate(cx + ps.xOffset, cy + ps.yOffset);
        ctx.rotate(ps.rot);
        ctx.scale(ps.scale, ps.scale);
        ctx.translate(-cx, -cy);

        ctx.shadowColor = 'rgba(2, 6, 23, 0.55)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 8;

        ctx.beginPath();
        ps.poly.forEach((pt, idx) => {
          const px = screenRect.x + pt.x * screenRect.w;
          const py = screenRect.y + pt.y * screenRect.h;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fillStyle = ps.isThick ? 'rgba(224, 242, 254, 0.72)' : 'rgba(241, 245, 249, 0.58)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.restore();
      }
    };

    // Helper: Subtle glowing target ring at the 45px-offset tip + gentle tether from finger
    const drawTouchOffsetTarget = (tipX: number, tipY: number, showFingerTether: boolean, accentColor = '56, 189, 248') => {
      ctx.save();
      if (showFingerTether) {
        const fx = pointer.fingerX;
        const fy = pointer.fingerY;
        const tetherGrad = ctx.createLinearGradient(fx, fy, tipX, tipY);
        tetherGrad.addColorStop(0, `rgba(${accentColor}, 0.12)`);
        tetherGrad.addColorStop(1, `rgba(${accentColor}, 0.55)`);
        ctx.strokeStyle = tetherGrad;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Soft finger anchor dot 45px below
        ctx.fillStyle = `rgba(${accentColor}, 0.25)`;
        ctx.beginPath();
        ctx.arc(fx, fy, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(248, 250, 252, 0.55)`;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle glowing target ring centered at the active tip
      const glow = ctx.createRadialGradient(tipX, tipY, 2, tipX, tipY, 18);
      glow.addColorStop(0, `rgba(${accentColor}, 0.38)`);
      glow.addColorStop(0.55, `rgba(${accentColor}, 0.14)`);
      glow.addColorStop(1, `rgba(${accentColor}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(${accentColor}, ${pointer.down ? 0.92 : 0.65})`;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.arc(tipX, tipY, pointer.down ? 10.5 : 8.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(248, 250, 252, ${pointer.down ? 0.95 : 0.8})`;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // ~1.6x Larger, Bold, Non-blocking Stage 1 tools anchored at 45px-offset tip
    const drawStage1ToolCursor = () => {
      if (currentStage !== 'STAGE_1_GLASS' || !pointer.activeOnCanvas) return;

      const x = pointer.x;
      const y = pointer.y;
      const activeTool = glassToolRef.current;

      drawTouchOffsetTarget(x, y, pointer.down, '56, 189, 248');

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(0.62); // Angled lower-right so upper/center view stays 100% unobstructed
      ctx.scale(1.6, 1.6); // ~1.6x larger & bold
      ctx.globalAlpha = pointer.down ? 0.84 : 0.72;

      ctx.shadowColor = 'rgba(2, 6, 23, 0.45)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 4;

      if (activeTool === 'suction') {
        // Bold translucent silicone suction cup + metallic collar + ribbed lever handle
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.95)';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Inner vacuum seal ring
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
        ctx.stroke();

        // Aluminum collar & ergonomic handle
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.roundRect(-3.6, 9, 7.2, 5, 2);
        ctx.fill();

        const handleGrad = ctx.createLinearGradient(-3, 14, 3, 40);
        handleGrad.addColorStop(0, '#CBD5E1');
        handleGrad.addColorStop(1, '#475569');
        ctx.fillStyle = handleGrad;
        ctx.beginPath();
        ctx.roundRect(-3, 14, 6, 26, 3);
        ctx.fill();
      } else if (activeTool === 'spudger') {
        // Precision beveled pry spudger wedge + knurled handle
        const tipGrad = ctx.createLinearGradient(0, 0, 0, 13);
        tipGrad.addColorStop(0, '#E0F2FE');
        tipGrad.addColorStop(0.5, '#38BDF8');
        tipGrad.addColorStop(1, '#0284C7');
        ctx.fillStyle = tipGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-4.8, 12.5);
        ctx.lineTo(4.8, 12.5);
        ctx.closePath();
        ctx.fill();

        ctx.shadowColor = 'transparent';
        ctx.fillStyle = '#94A3B8';
        ctx.fillRect(-4.2, 12.5, 8.4, 3);

        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.75)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(-4, 15.5, 8, 30, 3);
        ctx.fill();
        ctx.stroke();

        // Grip ribs
        ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
        for (let i = 0; i < 3; i++) {
          ctx.fillRect(-3, 21 + i * 6, 6, 1.8);
        }
      } else {
        // Precision stainless steel tweezers (bold arms, crystal-clear needle tips at 0,0)
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-0.8, 0);
        ctx.lineTo(-4.4, 27);
        ctx.moveTo(0.8, 0);
        ctx.lineTo(4.4, 27);
        ctx.stroke();

        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(-1.2, 6);
        ctx.lineTo(-3.4, 24);
        ctx.stroke();

        const gripGrad = ctx.createLinearGradient(-4.5, 26, 4.5, 42);
        gripGrad.addColorStop(0, '#64748B');
        gripGrad.addColorStop(1, '#334155');
        ctx.fillStyle = gripGrad;
        ctx.beginPath();
        ctx.roundRect(-4.6, 26, 9.2, 16, 2.5);
        ctx.fill();
      }

      ctx.restore();
    };

    const drawActiveTool = (timeMs: number) => {
      if (currentStage !== 'STAGE_2_CLEAN' && currentStage !== 'STAGE_3_BUBBLES') {
        return;
      }

      const bob = !tool.dragging && !prefersReducedMotion ? Math.sin(timeMs * 0.004) * 3 : 0;
      const sx = tool.x;
      const sy = tool.y + bob;
      const w = tool.width;
      const h = tool.height;

      // Glowing target ring at the tool's 45px-offset active contact tip while dragging
      if (tool.dragging) {
        drawTouchOffsetTarget(sx, sy, pointer.down, currentStage === 'STAGE_3_BUBBLES' ? '52, 211, 153' : '56, 189, 248');
      }

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(tool.tilt);
      ctx.globalAlpha = tool.dragging ? 0.88 : 0.97;

      ctx.shadowColor = 'rgba(2, 6, 23, 0.58)';
      ctx.shadowBlur = tool.dragging ? 18 : 10;
      ctx.shadowOffsetY = tool.dragging ? 10 : 5;

      if (currentStage === 'STAGE_2_CLEAN') {
        const activeClean = cleanToolRef.current;
        if (activeClean === 'tape') {
          // ~1.6x Bold Dust Tape Dispenser with transparent sticky center window
          ctx.fillStyle = '#0284C7';
          ctx.beginPath();
          ctx.roundRect(-w * 0.44, -h * 0.48, w * 0.88, h * 0.96, 11);
          ctx.fill();

          ctx.shadowColor = 'transparent';
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.5)';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Translucent sticky window
          ctx.fillStyle = 'rgba(224, 242, 254, 0.78)';
          ctx.beginPath();
          ctx.roundRect(-w * 0.36, -h * 0.33, w * 0.72, h * 0.66, 7);
          ctx.fill();

          // Blue pull tab on right edge
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.roundRect(w * 0.29, -h * 0.28, w * 0.19, h * 0.56, 5);
          ctx.fill();

          ctx.fillStyle = '#0F172A';
          ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('DUST TAPE', -w * 0.03, 0);
        } else if (activeClean === 'blower') {
          // ~1.6x Precision Silicone Air Blower — nozzle tip anchored right at (0, 0), bulb below
          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.moveTo(-5, 0);
          ctx.lineTo(5, 0);
          ctx.lineTo(9, h * 0.34);
          ctx.lineTo(-9, h * 0.34);
          ctx.closePath();
          ctx.fill();

          // Metallic collar ring
          ctx.shadowColor = 'transparent';
          ctx.fillStyle = '#94A3B8';
          ctx.beginPath();
          ctx.roundRect(-11, h * 0.32, 22, 6, 3);
          ctx.fill();

          // Squeeze silicone bulb
          const bulbGrad = ctx.createRadialGradient(-w * 0.08, h * 0.72, 4, 0, h * 0.82, w * 0.34);
          bulbGrad.addColorStop(0, '#7DD3FC');
          bulbGrad.addColorStop(0.65, '#0EA5E9');
          bulbGrad.addColorStop(1, '#0369A1');
          ctx.fillStyle = bulbGrad;
          ctx.beginPath();
          ctx.ellipse(0, h * 0.84, w * 0.24, h * 0.56, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          ctx.fillStyle = '#082F49';
          ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('AIR', 0, h * 0.85);
        } else {
          // ~1.6x Textured Alcohol Prep Pad
          ctx.fillStyle = '#F8FAFC';
          ctx.beginPath();
          ctx.roundRect(-w * 0.42, -h * 0.52, w * 0.84, h * 1.04, 12);
          ctx.fill();

          ctx.shadowColor = 'transparent';
          ctx.strokeStyle = '#CBD5E1';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          // Wet isopropyl center weave
          ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.beginPath();
          ctx.roundRect(-w * 0.35, -h * 0.4, w * 0.7, h * 0.8, 8);
          ctx.fill();

          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#0369A1';
          ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('ALCOHOL PAD', 0, -4);
          ctx.fillStyle = '#0284C7';
          ctx.font = '600 9px "DM Sans", sans-serif';
          ctx.fillText('70% IPA', 0, 10);
        }
      } else {
        // Stage 3: Larger, detailed rubber-edged squeegee (~1.55x) with contact blade right at y = 0
        // Translucent cyan rubber blade lip contacting the glass
        const rubberGrad = ctx.createLinearGradient(0, -h * 0.24, 0, h * 0.1);
        rubberGrad.addColorStop(0, '#38BDF8');
        rubberGrad.addColorStop(0.65, '#BAE6FD');
        rubberGrad.addColorStop(1, '#E0F2FE');
        ctx.fillStyle = rubberGrad;
        ctx.beginPath();
        ctx.roundRect(-w * 0.5, -h * 0.24, w, h * 0.32, 5);
        ctx.fill();

        ctx.shadowColor = 'transparent';
        // Crisp beveled rubber edge highlight along y = +h*0.04
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillRect(-w * 0.48, h * 0.03, w * 0.96, 2);

        // Anodized composite handle above the blade
        const handleGrad = ctx.createLinearGradient(0, -h * 0.82, 0, -h * 0.14);
        handleGrad.addColorStop(0, '#475569');
        handleGrad.addColorStop(0.5, '#1E293B');
        handleGrad.addColorStop(1, '#334155');
        ctx.fillStyle = handleGrad;
        ctx.beginPath();
        ctx.roundRect(-w * 0.48, -h * 0.8, w * 0.96, h * 0.64, 9);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Ergonomic grip ribs
        ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
        for (let i = -3; i <= 3; i++) {
          ctx.beginPath();
          ctx.roundRect(i * 14 - 2.5, -h * 0.64, 5, h * 0.32, 2);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    const drawParticlesAndFeedback = () => {
      if (currentStage === 'STAGE_1_GLASS' && pointer.down && pointer.pressingShardId >= 0) {
        const active = shards.find((s) => s.id === pointer.pressingShardId && !s.removed);
        if (active) {
          const ratio = Math.min(1, active.pressure / active.maxPressure);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, 20, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
          ctx.lineWidth = 3;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
        }
      }

      for (const p of particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        if (p.kind === 'glass') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.lineTo(p.size * 0.75, p.size * 0.65);
          ctx.lineTo(-p.size * 0.7, p.size * 0.45);
          ctx.closePath();
          ctx.fill();
        } else if (p.kind === 'sparkle') {
          ctx.fillStyle = p.color;
          const r = p.size;
          ctx.beginPath();
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            ctx.lineTo(Math.cos(a + Math.PI / 4) * (r * 0.28), Math.sin(a + Math.PI / 4) * (r * 0.28));
          }
          ctx.closePath();
          ctx.fill();
        } else if (p.kind === 'airpuff') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (const fb of feedbacks) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, fb.alpha);
        ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(2, 6, 23, 0.85)';
        ctx.shadowBlur = 6;
        ctx.fillStyle = fb.color;
        ctx.fillText(fb.text, fb.x, fb.y);
        ctx.restore();
      }
    };

    const drawIdleGestureHint = (timeMs: number) => {
      const isPlayable =
        currentStage === 'STAGE_1_GLASS' ||
        currentStage === 'STAGE_2_CLEAN' ||
        currentStage === 'STAGE_2_ALIGN' ||
        currentStage === 'STAGE_3_BUBBLES';
      if (!isPlayable || pointer.down) return;

      const idleMs = timeMs - lastInteractionTime;
      if (idleMs < 2500) return;
      const alpha = Math.min(1, (idleMs - 2500) / 450);

      const drawHandPointer = (hx: number, hy: number, pressScale = 1) => {
        ctx.save();
        ctx.translate(hx, hy);
        ctx.scale(pressScale, pressScale);

        ctx.fillStyle = `rgba(56, 189, 248, ${0.24 * alpha})`;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowColor = 'rgba(2, 6, 23, 0.7)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = `rgba(248, 250, 252, ${0.95 * alpha})`;
        ctx.strokeStyle = `rgba(15, 23, 42, ${0.85 * alpha})`;
        ctx.lineWidth = 1.6;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -2);
        ctx.lineTo(0, 14);
        ctx.quadraticCurveTo(0, 21, 7, 21);
        ctx.lineTo(13, 21);
        ctx.quadraticCurveTo(18, 21, 18, 15);
        ctx.lineTo(18, 9);
        ctx.quadraticCurveTo(18, 6, 15, 6);
        ctx.lineTo(10, 6);
        ctx.lineTo(10, -1);
        ctx.quadraticCurveTo(10, -5, 5, -5);
        ctx.quadraticCurveTo(0, -5, 0, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      };

      const cycle = prefersReducedMotion ? 0.5 : ((idleMs - 2500) % 1600) / 1600;

      if (currentStage === 'STAGE_1_GLASS') {
        const target =
          shards.find((s) => !s.removed && s.maxPressure > 1) || shards.find((s) => !s.removed);
        if (!target) return;
        const tx = screenRect.x + target.centroid.x * screenRect.w;
        const ty = screenRect.y + target.centroid.y * screenRect.h;

        ctx.save();
        const ringR = 11 + cycle * 16;
        ctx.beginPath();
        ctx.arc(tx, ty, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - cycle) * 0.75 * alpha})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        const pressScale = cycle < 0.55 ? 0.92 : 1;
        drawHandPointer(tx - 3, ty + 4, pressScale);
        ctx.restore();
      } else if (currentStage === 'STAGE_2_CLEAN') {
        const activeClean = cleanToolRef.current;
        const remainingDust = dustSpecks.find((d) => !d.removed);
        const remainingSmudge = smudges.find((s) => !s.removed);

        if ((activeClean === 'tape' || activeClean === 'blower') && remainingDust) {
          const tx = screenRect.x + remainingDust.x * screenRect.w;
          const ty = screenRect.y + remainingDust.y * screenRect.h;
          const dab = Math.sin(cycle * Math.PI * 2);
          const lift = prefersReducedMotion ? 0 : Math.max(0, dab) * -12;

          ctx.save();
          if (dab <= 0.1) {
            ctx.beginPath();
            ctx.arc(tx, ty, 12 + Math.abs(dab) * 8, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(125, 211, 252, ${0.7 * alpha})`;
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          drawHandPointer(tx - 3, ty + 4 + lift, dab < 0 ? 0.92 : 1);
          ctx.restore();
        } else if (remainingSmudge) {
          const cx = screenRect.x + remainingSmudge.x * screenRect.w;
          const cy = screenRect.y + remainingSmudge.y * screenRect.h;
          const span = Math.min(40, screenRect.w * 0.16);
          const offset = prefersReducedMotion ? 0 : Math.sin(cycle * Math.PI * 2) * span;

          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = `rgba(125, 211, 252, ${0.55 * alpha})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx - span, cy);
          ctx.lineTo(cx + span, cy);
          ctx.stroke();
          ctx.setLineDash([]);

          drawHandPointer(cx + offset - 3, cy + 4, 0.95);
          ctx.restore();
        }
      } else if (currentStage === 'STAGE_2_ALIGN') {
        const targetX = screenRect.x + screenRect.w / 2;
        const targetY = screenRect.y + screenRect.h / 2;
        const startX = targetX + protectorAlign.offsetX;
        const startY = targetY + protectorAlign.offsetY;

        if (!protectorAlign.aligned && Math.hypot(startX - targetX, startY - targetY) > 6) {
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = `rgba(125, 211, 252, ${0.65 * alpha})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.lineTo(targetX, targetY);
          ctx.stroke();
          ctx.setLineDash([]);

          const slideT = prefersReducedMotion ? 0.45 : cycle;
          drawHandPointer(
            startX + (targetX - startX) * slideT - 3,
            startY + (targetY - startY) * slideT + 4,
            0.94
          );
          ctx.restore();
        }
      } else if (currentStage === 'STAGE_3_BUBBLES') {
        const bub = bubbles.find((b) => !b.removed && !b.exiting);
        if (!bub) return;
        const bx = screenRect.x + bub.x * screenRect.w;
        const by = screenRect.y + bub.y * screenRect.h;

        const dLeft = bub.x;
        const dRight = 1 - bub.x;
        const dTop = bub.y;
        const dBot = 1 - bub.y;
        const minD = Math.min(dLeft, dRight, dTop, dBot);
        let ex = bx;
        let ey = by;
        if (minD === dLeft) ex = screenRect.x + 4;
        else if (minD === dRight) ex = screenRect.x + screenRect.w - 4;
        else if (minD === dTop) ey = screenRect.y + 4;
        else ey = screenRect.y + screenRect.h - 4;

        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = `rgba(125, 211, 252, ${0.65 * alpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = `rgba(125, 211, 252, ${0.8 * alpha})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 3.5, 0, Math.PI * 2);
        ctx.fill();

        const slideT = prefersReducedMotion ? 0.35 : cycle;
        const hx = bx + (ex - bx) * slideT;
        const hy = by + (ey - by) * slideT;
        drawHandPointer(hx - 3, hy + 4, 0.94);
        ctx.restore();
      }
    };

    // --- Main Animation Loop ---
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (phoneShake > 0) {
        phoneShake = Math.max(0, phoneShake - dt * 5.8);
      }

      if (currentStage === 'STAGE_1_GLASS') {
        for (const shard of shards) {
          if (shard.shake > 0) {
            shard.shake = Math.max(0, shard.shake - dt * 5);
          }
        }
        if (pointer.down) {
          const nx = (pointer.x - screenRect.x) / screenRect.w;
          const ny = (pointer.y - screenRect.y) / screenRect.h;
          const underPointer = shards.find((s) => !s.removed && pointInPoly(nx, ny, s.poly));
          if (underPointer) {
            pointer.pressingShardId = underPointer.id;
            const powerMult =
              glassToolRef.current === 'spudger' ? 1.45 : glassToolRef.current === 'tweezers' ? 1.15 : 0.85;
            applyShardPressure(underPointer, dt * 2.25 * powerMult);
          }
        }
      }

      // Update peeling shards flying off
      for (let i = peelingShards.length - 1; i >= 0; i--) {
        const ps = peelingShards[i];
        ps.xOffset += ps.vx * dt;
        ps.yOffset += ps.vy * dt;
        ps.vy += 420 * dt;
        ps.rot += ps.vRot * dt;
        ps.alpha -= dt * 3.1;
        if (ps.alpha <= 0) {
          peelingShards.splice(i, 1);
        }
      }

      // Update blown dust particles in Stage 2
      if (currentStage === 'STAGE_2_CLEAN') {
        for (const d of dustSpecks) {
          if (d.removed) continue;
          if (Math.abs(d.vx) > 0.001 || Math.abs(d.vy) > 0.001) {
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.vx *= Math.pow(0.04, dt);
            d.vy *= Math.pow(0.04, dt);
            if (d.x <= 0.01 || d.x >= 0.99 || d.y <= 0.01 || d.y >= 0.99) {
              d.removed = true;
            }
          }
        }
      }

      // Evaporate alcohol trails smoothly over 2 seconds
      for (let i = alcoholTrails.length - 1; i >= 0; i--) {
        alcoholTrails[i].age += dt;
        if (alcoholTrails[i].age >= alcoholTrails[i].maxAge) {
          alcoholTrails.splice(i, 1);
        }
      }

      // Stage transition: Tempered Glass Protector drop
      if (currentStage === 'TRANSITION_PROTECTOR') {
        const holdElapsed = now - stageClearHoldStart;
        if (holdElapsed > 200) {
          if (protectorDropProgress === 0) {
            playGlassDrop();
          }
          protectorDropProgress = Math.min(1, protectorDropProgress + dt * 2.1);
          if (protectorDropProgress >= 1) {
            currentStage = 'STAGE_3_BUBBLES';
            lastInteractionTime = performance.now();
            setStage('STAGE_3_BUBBLES');
            parkToolAtDock();
          }
        }
      }

      // Finale Reveal: Screen turns ON + glossy light reflection sweep before scorecard
      if (currentStage === 'FINALE_REVEAL') {
        const elapsed = (now - finaleStartTime) / 1000;
        screenPower = Math.min(1, elapsed / 0.48);
        if (elapsed >= 1.32) {
          screenPower = 1;
          currentStage = 'RESULT';
          setStage('RESULT');

          const corners = [
            { x: screenRect.x + screenRect.w * 0.25, y: screenRect.y + screenRect.h * 0.2 },
            { x: screenRect.x + screenRect.w * 0.78, y: screenRect.y + screenRect.h * 0.28 },
            { x: screenRect.x + screenRect.w * 0.3, y: screenRect.y + screenRect.h * 0.75 },
            { x: screenRect.x + screenRect.w * 0.75, y: screenRect.y + screenRect.h * 0.72 },
          ];
          corners.forEach((pt) => spawnShimmer(pt.x, pt.y, '#34D399', 5));
        }
      }

      // Tool spring & natural swipe tilt
      if (currentStage === 'STAGE_2_CLEAN' || currentStage === 'STAGE_3_BUBBLES') {
        const dx = tool.targetX - tool.x;
        const dy = tool.targetY - tool.y;
        tool.x += dx * Math.min(1, dt * 22);
        tool.y += dy * Math.min(1, dt * 22);
        const tiltGain = currentStage === 'STAGE_3_BUBBLES' ? 0.012 : 0.008;
        const maxTilt = currentStage === 'STAGE_3_BUBBLES' ? 0.34 : 0.22;
        const targetTilt = Math.max(-maxTilt, Math.min(maxTilt, dx * tiltGain));
        tool.tilt += (targetTilt - tool.tilt) * Math.min(1, dt * 14);
      }

      // Evaporate glossy adhesion waves smoothly behind squeegee
      for (let i = adhesionWaves.length - 1; i >= 0; i--) {
        adhesionWaves[i].age += dt;
        if (adhesionWaves[i].age >= adhesionWaves[i].maxAge) {
          adhesionWaves.splice(i, 1);
        }
      }

      // Stage 3: Bubble squish, smooth merging, and bezel-edge stretch & burst (NO auto-advance)
      if (currentStage === 'STAGE_3_BUBBLES') {
        // 1) Merge colliding bubbles while moving into one larger oval pocket
        for (let i = 0; i < bubbles.length; i++) {
          const a = bubbles[i];
          if (a.removed || a.exiting) continue;
          for (let j = i + 1; j < bubbles.length; j++) {
            const b = bubbles[j];
            if (b.removed || b.exiting) continue;

            const aMoving = Math.hypot(a.vx, a.vy) > 0.015 || a.squish > 0.06;
            const bMoving = Math.hypot(b.vx, b.vy) > 0.015 || b.squish > 0.06;
            if (!aMoving && !bMoving) continue;

            const dx = a.x - b.x;
            const dy = (a.y - b.y) * 1.75;
            const dist = Math.hypot(dx, dy);
            if (dist < (a.radius + b.radius) * 0.9) {
              const wA = a.radius * a.radius;
              const wB = b.radius * b.radius;
              const totalW = wA + wB || 1;
              a.x = (a.x * wA + b.x * wB) / totalW;
              a.y = (a.y * wA + b.y * wB) / totalW;
              a.vx = (a.vx * wA + b.vx * wB) / totalW;
              a.vy = (a.vy * wA + b.vy * wB) / totalW;
              a.radius = Math.min(0.145, Math.hypot(a.radius, b.radius));
              a.areaWeight += b.areaWeight;
              a.mergePulse = 1;
              a.squish = Math.min(0.88, Math.max(a.squish, b.squish) + 0.25);
              b.removed = true;

              const mx = screenRect.x + a.x * screenRect.w;
              const my = screenRect.y + a.y * screenRect.h;
              spawnShimmer(mx, my, '#E0F2FE', 5);
              playBubbleMerge();
            }
          }
        }

        // 2) Drift, squish recovery, and bezel-edge stretch & pop
        const marginX = 0.042;
        const marginY = 0.028;
        for (const b of bubbles) {
          if (b.removed) continue;

          if (b.mergePulse > 0) {
            b.mergePulse = Math.max(0, b.mergePulse - dt * 4.2);
          }

          if (b.exiting) {
            b.exitProgress += dt * 5.6;
            if (b.exitProgress >= 1) {
              b.removed = true;
              const side = b.edgeSide ?? 'right';
              const ex = screenRect.x + Math.max(0, Math.min(1, b.x)) * screenRect.w;
              const ey = screenRect.y + Math.max(0, Math.min(1, b.y)) * screenRect.h;
              spawnEdgeEscapeBurst(ex, ey, side);
              playThwipPop();
            }
            continue;
          }

          b.squish *= Math.pow(0.035, dt);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.vx *= Math.pow(0.015, dt);
          b.vy *= Math.pow(0.015, dt);

          let hitSide: 'left' | 'right' | 'top' | 'bottom' | null = null;
          if (b.x <= marginX) {
            b.x = marginX * 0.45;
            hitSide = 'left';
          } else if (b.x >= 1 - marginX) {
            b.x = 1 - marginX * 0.45;
            hitSide = 'right';
          } else if (b.y <= marginY) {
            b.y = marginY * 0.45;
            hitSide = 'top';
          } else if (b.y >= 1 - marginY) {
            b.y = 1 - marginY * 0.45;
            hitSide = 'bottom';
          }

          if (hitSide) {
            b.exiting = true;
            b.exitProgress = 0;
            b.edgeSide = hitSide;
          }
        }
      }

      // Update particles & floating feedback
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life++;
        p.x += p.vx;
        p.y += p.vy;
        if (p.kind === 'glass') {
          p.vy += 0.14;
        } else if (p.kind === 'airpuff') {
          p.size += dt * 44;
          p.vx *= 0.94;
          p.vy *= 0.94;
        }
        p.angle += p.spin;
        p.alpha = Math.max(0, 1 - p.life / p.maxLife);
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
        }
      }

      for (let i = feedbacks.length - 1; i >= 0; i--) {
        const fb = feedbacks[i];
        fb.y += fb.vy;
        fb.alpha -= dt * 1.15;
        if (fb.alpha <= 0) {
          feedbacks.splice(i, 1);
        }
      }

      // Render Frame
      ctx.clearRect(0, 0, width, height);
      drawWorkbenchBackground();
      drawSmartphoneAndLayers(now);
      drawProtectorAlignmentOverlay();
      drawPeelingShards();
      drawActiveTool(now);
      drawStage1ToolCursor();
      drawParticlesAndFeedback();
      drawIdleGestureHint(now);

      rafId = requestAnimationFrame(frame);
    };

    const resizeObserver = new ResizeObserver(() => {
      updateLayout();
    });
    resizeObserver.observe(container);
    updateLayout();
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    };
  }, []);

  const stageSubtitle =
    stage === 'STAGE_1_GLASS'
      ? `${chassisName} · Remove All Cracked Glass`
      : stage === 'STAGE_2_CLEAN'
      ? `${chassisName} · Clean Dust & Smudges`
      : stage === 'STAGE_2_ALIGN'
      ? `${chassisName} · Align & Place Tempered Glass`
      : stage === 'TRANSITION_PROTECTOR'
      ? 'Seating Tempered Glass...'
      : stage === 'STAGE_3_BUBBLES'
      ? `${chassisName} · Push Bubbles to Edges`
      : stage === 'FINALE_REVEAL'
      ? 'Powering On Display...'
      : `Repair #${repairCount + 1} · ${chassisName}`;

  const starsString = '⭐'.repeat(summary.stars);

  const defectParts: string[] = [];
  if (summary.misaligned) defectParts.push('crooked fit');
  if (summary.trappedDust > 0) defectParts.push(`${summary.trappedDust} dust`);
  if (summary.leftoverSmudges > 0) defectParts.push(`${summary.leftoverSmudges} smudges`);
  if (summary.trappedBubbles > 0) defectParts.push(`${summary.trappedBubbles} bubbles`);
  if (summary.scuffs > 0) defectParts.push(`${summary.scuffs} scuffs`);
  const defectLine = defectParts.length === 0 ? 'Spotless finish' : `${defectParts.join(' · ')} left`;

  const handleCopyScore = async () => {
    const shareText = `Screen Fix Studio (${chassisName}) — ${summary.label} ${starsString} · ${summary.scuffs} scuffs · ${summary.cleanliness}% clean · ${summary.seconds}s`;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareText);
      } else {
        throw new Error('Clipboard unavailable');
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
  };

  const step1Done = stage !== 'STAGE_1_GLASS';
  const step2Done = stage === 'TRANSITION_PROTECTOR' || stage === 'STAGE_3_BUBBLES' || stage === 'FINALE_REVEAL' || stage === 'RESULT';
  const step3Done = stage === 'FINALE_REVEAL' || stage === 'RESULT';

  return (
    <main className="h-[100dvh] w-full bg-[#0B1120] flex items-center justify-center p-2 sm:p-5 overflow-hidden select-none">
      {/* Centered Mobile-Friendly Game Frame */}
      <section
        aria-label="Smartphone Screen Repair Game"
        className="w-full max-w-[420px] h-full max-h-[780px] bg-[#131C2E] border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top HUD (No percentage numbers) */}
        <header className="px-5 pt-4 pb-3 border-b border-white/[0.07] shrink-0">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="min-w-0">
              <h1 className="font-display text-base font-semibold tracking-tight text-slate-100 truncate">
                Screen Fix Studio
              </h1>
              <p className="text-xs text-slate-400 mt-0.5 truncate">{stageSubtitle}</p>
            </div>

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-pressed={muted}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="w-11 h-11 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 active:scale-95 border border-white/10 flex items-center justify-center text-slate-200 transition-all shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {muted ? <VolumeX className="w-5 h-5 text-slate-400" /> : <Volume2 className="w-5 h-5 text-sky-400" />}
            </button>
          </div>

          {/* Clean 3-Stage Stepper without Percentages */}
          <div className="flex items-center gap-2 text-xs font-medium">
            <span
              className={
                stage === 'STAGE_1_GLASS'
                  ? 'text-sky-300 font-semibold'
                  : step1Done
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }
            >
              1. Glass
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span
              className={
                stage === 'STAGE_2_CLEAN' || stage === 'STAGE_2_ALIGN'
                  ? 'text-cyan-300 font-semibold'
                  : step2Done
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }
            >
              2. Clean & Apply
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span
              className={
                stage === 'STAGE_3_BUBBLES' || stage === 'TRANSITION_PROTECTOR'
                  ? 'text-sky-300 font-semibold'
                  : step3Done
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }
            >
              3. Protect
            </span>
          </div>
        </header>

        {/* Interactive HTML5 Canvas Playfield */}
        <div ref={containerRef} className="relative flex-1 min-h-0 w-full">
          <canvas
            ref={canvasRef}
            className={`block w-full h-full touch-none ${
              stage === 'STAGE_1_GLASS'
                ? 'cursor-crosshair'
                : stage === 'STAGE_2_ALIGN'
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-pointer'
            }`}
          />
        </div>

        {/* Bottom Tool Selector + Manual Next Stage / Result Scorecard */}
        <footer className="px-4 py-3.5 border-t border-white/[0.07] bg-[#101827] shrink-0">
          {stage === 'STAGE_1_GLASS' && (
            <div className="flex flex-col gap-2.5">
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-900/90 rounded-xl border border-white/[0.06]">
                {(
                  [
                    { id: 'suction', label: 'Suction Cup' },
                    { id: 'spudger', label: 'Pry Spudger' },
                    { id: 'tweezers', label: 'Tweezers' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setGlassTool(t.id)}
                    className={`min-h-[38px] px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      glassTool === t.id
                        ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!stage1Cleared}
                onClick={() => advanceStageSignalRef.current?.()}
                className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl font-display font-semibold text-sm flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${
                  stage1Cleared
                    ? 'bg-sky-400 hover:bg-sky-300 text-slate-950 cursor-pointer shadow-lg shadow-sky-400/20'
                    : 'bg-slate-800/70 text-slate-400 border border-white/[0.06] cursor-not-allowed'
                }`}
              >
                <span>{stage1Cleared ? 'All Clear · Next Stage' : 'Clear all cracked glass to continue'}</span>
                {stage1Cleared && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          )}

          {stage === 'STAGE_2_CLEAN' && (
            <div className="flex flex-col gap-2.5">
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-900/90 rounded-xl border border-white/[0.06]">
                {(
                  [
                    { id: 'tape', label: 'Dust Tape' },
                    { id: 'blower', label: 'Air Blower' },
                    { id: 'alcohol', label: 'Alcohol Pad' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCleanTool(t.id)}
                    className={`min-h-[38px] px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      cleanTool === t.id
                        ? 'bg-cyan-400 text-slate-950 font-semibold shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => advanceStageSignalRef.current?.()}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 active:scale-[0.99] text-slate-950 font-display font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-cyan-400/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                <span>Apply Screen Protector</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {stage === 'STAGE_2_ALIGN' && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2 px-2.5 py-1.5 bg-slate-900/90 rounded-xl border border-white/[0.06]">
                <span className="text-xs font-medium text-slate-300 shrink-0">Tilt</span>
                <input
                  type="range"
                  aria-label="Screen protector tilt angle"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={protectorTiltDeg}
                  onChange={(e) => setTiltSignalRef.current?.(parseFloat(e.target.value))}
                  className="flex-1 accent-cyan-400 cursor-pointer h-2"
                />
                <span
                  className={`text-xs font-semibold tabular-nums w-12 text-right shrink-0 ${
                    Math.abs(protectorTiltDeg) <= 1.2 ? 'text-emerald-400' : 'text-cyan-300'
                  }`}
                >
                  {protectorTiltDeg > 0 ? `+${protectorTiltDeg.toFixed(1)}°` : `${protectorTiltDeg.toFixed(1)}°`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => backToCleanSignalRef.current?.()}
                  aria-label="Back to cleaning tools"
                  className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.99] border border-white/10 text-slate-200 font-display font-medium text-xs flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Clean</span>
                </button>
                <button
                  type="button"
                  onClick={() => advanceStageSignalRef.current?.()}
                  className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-xl font-display font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
                    protectorAligned
                      ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 shadow-lg shadow-emerald-400/20 focus-visible:ring-emerald-300'
                      : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-lg shadow-cyan-400/15 focus-visible:ring-cyan-300'
                  }`}
                >
                  <span>{protectorAligned ? 'Aligned · Drop Protector' : 'Place Protector'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {stage === 'TRANSITION_PROTECTOR' && (
            <div className="min-h-[44px] flex items-center justify-center text-center">
              <p className="text-xs sm:text-sm text-slate-300 font-medium">
                Seating fresh tempered glass protector...
              </p>
            </div>
          )}

          {stage === 'STAGE_3_BUBBLES' && (
            <div className="flex flex-col gap-2.5">
              <p className="text-xs text-slate-300 text-center">
                Slide trapped bubbles off the edges, then inspect and finish
              </p>
              <button
                type="button"
                onClick={() => advanceStageSignalRef.current?.()}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-display font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-emerald-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                <Sparkles className="w-4 h-4" />
                <span>Finish Repair</span>
              </button>
            </div>
          )}

          {stage === 'FINALE_REVEAL' && (
            <div className="min-h-[44px] flex items-center justify-center text-center">
              <p className="text-xs sm:text-sm text-slate-300 font-medium">Final inspection...</p>
            </div>
          )}

          {stage === 'RESULT' && (
            <div className="flex flex-col items-center gap-3">
              <div className="text-center">
                <p
                  className={`font-display text-lg font-bold tracking-tight ${
                    summary.stars === 3
                      ? 'text-emerald-300'
                      : summary.stars === 2
                      ? 'text-sky-300'
                      : 'text-amber-300'
                  }`}
                >
                  {summary.label} {starsString}
                </p>
                <p className="text-xs text-slate-300 italic mt-1 leading-snug">
                  “{summary.quote}”
                </p>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  Clean {summary.cleanliness}% · {defectLine} · {summary.seconds}s
                </p>
              </div>
              <div className="w-full flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyScore}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.99] border border-white/10 text-slate-100 font-display font-medium text-sm flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-300">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-slate-300" />
                      <span>Copy Score</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => resetSignalRef.current?.()}
                  className="flex-1 min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-display font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap transition-all cursor-pointer shadow-lg shadow-emerald-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Repair Another</span>
                </button>
              </div>
            </div>
          )}
        </footer>
      </section>
    </main>
  );
}
