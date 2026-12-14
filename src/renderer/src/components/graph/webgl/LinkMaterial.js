import * as THREE from 'three'
import { FX_GLSL } from './lineFx.js'

// Ribbon material for all link curves. Dashes are computed from world-unit arc length so
// they scale with zoom exactly like SVG stroke-dasharray did inside the zoomed group.
// aFlow (world units/sec, signed) drifts the dash pattern along the curve against uTime —
// the ambient "dash flow" that makes tension/longing edges feel alive. 0 = static.
//
// 水墨 brush mode (uBrush = 1): the same ribbon becomes a calligraphic stroke. The
// geometry is laid out a little wider than the visible stroke (BRUSH_HEADROOM) so the
// fragment shader can shape it: a pressed entry (起笔) at the source, pressure that
// swells and thins along the body, a long taper (收笔) into the target, a ragged
// soft edge, ink pooling along the rims, and dry-brush 飞白 — per-bristle streaks
// that open up as the brush runs out of ink toward the tail. The stroke stops a
// little short of each node (uNodeR) so it breathes instead of vanishing under the
// roundel. aMeta.x is the stroke's birth time on the uTime clock: it writes itself
// on over uWriteDur seconds (no per-frame buffer writes — the uniform clock does
// it). uBrush = 2 is the soft wash used by the selection halo underlay.
export const BRUSH_HEADROOM = 1.6

const BRUSH_GLSL = /* glsl */ `
  float bHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float bHash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float bNoise(float x) {
    float i = floor(x), f = fract(x);
    float u = f * f * (3.0 - 2.0 * f);
    return mix(bHash(i), bHash(i + 1.0), u);
  }
  float bNoise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = bHash2(i), b = bHash2(i + vec2(1.0, 0.0));
    float c = bHash2(i + vec2(0.0, 1.0)), d = bHash2(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
`

export function createLinkMaterial() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uBrush: { value: 0 }, // 0 = plain ribbon, 1 = brush stroke, 2 = soft wash (halo)
      uNodeR: { value: 22 }, // world gap kept clear at each end in brush mode
      uWriteDur: { value: 1.1 }, // write-on duration (s)
      uDry: { value: 1 }, // 飞白 strength (0 on dark "moonlit" ink is still fine)
      // Line effects (lineFx.js) — plain-ribbon mode only.
      uFxSpeed: { value: 1 },
      uFxGlow: { value: 1 },
      uFxKeep: { value: 0 },
      uFxLight: { value: 0 },
      // Perspective-tilt depth haze (0 = flat view): far ground fades back.
      uFog: { value: 0 }
    },
    vertexShader: /* glsl */ `
      uniform float uFog;
      in vec3 aColor;
      in float aArc;
      in vec2 aDash;     // (dashLen, gapLen) in world units; dashLen<=0 => solid
      in float aOpacity;
      in float aFlow;    // dash drift speed (world units/sec, signed); 0 = static
      in float aSide;    // -1 / +1 across the ribbon (static)
      in float aLen;     // total arc length of this link (world units)
      in vec2 aMeta;     // (birth time on the uTime clock, per-link seed)
      in vec3 aFx;       // line effect: (effect id, core fraction, padded half-width)
      in vec4 aCapS;     // line start: (cap id, length, half-width, where the line stops)
      in vec4 aCapE;     // line end: same
      in vec3 aBody;     // main line: (body id, line half-width, 1 = style runs end → start)
      out vec3 vFx;
      out vec4 vCapS;
      out vec4 vCapE;
      out vec3 vBody;
      out vec3 vColor;
      out float vArc;
      out vec2 vDash;
      out float vOpacity;
      out float vFlow;
      out float vSide;
      out float vLen;
      out vec2 vMeta;
      void main() {
        vColor = aColor; vArc = aArc; vDash = aDash; vOpacity = aOpacity; vFlow = aFlow;
        vSide = aSide; vLen = aLen; vMeta = aMeta; vFx = aFx;
        vCapS = aCapS; vCapE = aCapE; vBody = aBody;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        // clip w is the tilt depth (1 = centre line): recede into a soft haze.
        vOpacity *= 1.0 - uFog * 0.5 * smoothstep(1.0, 2.4, gl_Position.w);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uBrush;
      uniform float uNodeR;
      uniform float uWriteDur;
      uniform float uDry;
      in vec3 vColor;
      in float vArc;
      in vec2 vDash;
      in float vOpacity;
      in float vFlow;
      in float vSide;
      in float vLen;
      in vec2 vMeta;
      in vec3 vFx;
      in vec4 vCapS;
      in vec4 vCapE;
      in vec3 vBody;
      out vec4 fragColor;
      ${BRUSH_GLSL}
      ${FX_GLSL}

      // ── Line looks (components/graph/lineLooks.ts) ──────────────────────────
      // Each link is one ribbon cut into three parts here: its START cap, its main
      // LINE (body) and its END cap — all in the line's own colour and opacity, so
      // they read as one stroke and bend with the curve. A styled end has been cut
      // at its node's rim (linkEnds.js); the ribbon is laid out as wide as the
      // widest part. x = distance back from an end point along the curve, y =
      // distance from the spine, both in world units.
      float edgeIn(float edge, float v, float aa) {
        return 1.0 - smoothstep(edge - aa, edge + aa, v);
      }

      // Coverage of one cap, c = (id, len, half, bodyEnd) — mirrors capGeom().
      float capShape(vec4 c, float x, float y, float lw, float aaW, float aaA) {
        int id = int(c.x + 0.5);
        float len = c.y, hw = c.z;
        if (id <= 0 || id == 8 || len <= 0.0 || x > len + 2.0 * aaA) return 0.0;
        if (id == 1 || id == 3) {
          // arrow (flat back) / dart (swept, notched back)
          float w = hw * clamp(x / len, 0.0, 1.0);
          float back = id == 3 ? len * (0.72 + 0.28 * clamp(y / hw, 0.0, 1.0)) : len;
          return edgeIn(w, y, aaW) * edgeIn(back, x, aaA);
        }
        if (id == 2) {
          // open arrow: two strokes from the tip back to the wings
          vec2 p = vec2(x, y);
          vec2 b = vec2(len, hw - lw);
          float h = clamp(dot(p, b) / dot(b, b), 0.0, 1.0);
          return edgeIn(max(lw, 0.9), length(p - b * h), aaW);
        }
        float r = len * 0.5;
        float dd = length(vec2(x - r, y));
        if (id == 4) return edgeIn(r, dd, aaW);                       // dot
        if (id == 5) {                                                // ring
          float t = max(lw * 0.9, 0.9);
          return edgeIn(r, dd, aaW) * (1.0 - edgeIn(r - t, dd, aaW));
        }
        if (id == 6) {                                                // diamond
          float m = abs(x - r) / r + y / hw;
          return edgeIn(1.0, m, aaW / hw * 1.5);
        }
        if (id == 7) return edgeIn(len * 0.5, abs(x - len * 0.5), aaA) * edgeIn(hw, y, aaW); // bar
        return 0.0;
      }
      // A 'fade' end dissolves the last stretch of the line instead of drawing a shape.
      float capFade(vec4 c, float x) {
        return int(c.x + 0.5) == 8 && c.y > 0.0 ? smoothstep(0.0, c.y, x) : 1.0;
      }
      // The main line stops where a cap takes over (it never pokes out of an arrow tip).
      float bodyStop(float bodyEnd, float x, float aaA) {
        return bodyEnd > 0.0 ? smoothstep(bodyEnd - aaA, bodyEnd + aaA, x) : 1.0;
      }
      float dashMask() {
        if (vDash.x <= 0.0) return 1.0;
        float period = vDash.x + vDash.y;
        float arc = vArc - vFlow * uTime;
        return mod(mod(arc, period) + period, period) > vDash.x ? 0.0 : 1.0;
      }

      // Coverage of the main line for body id b (not brush). u = 0 … 1 along it.
      float bodyShape(int b, float y, float lw, float u, float xe, float aaW, float aaA) {
        if (b == 2) {
          // dotted: round beads. A NEGATIVE dash length is a spacing multiplier
          // (uncertain bonds stipple sparser per confidence step — sources.ts;
          // packed into aDash so no attribute is added).
          float P = max(lw * 4.4, 4.0) * (vDash.x < 0.0 ? -vDash.x : 1.0);
          float q = mod(mod(vArc - vFlow * uTime, P) + P, P) - P * 0.5;
          return edgeIn(lw * 1.15, length(vec2(q, y)), aaW);
        }
        if (b == 8) {
          // arrows: a run of darts, the last tip at the line's end; flowing bonds march
          float hl = max(8.5, lw * 6.4), hh = hl * 0.55;
          // behind the end cap — or, reversed, pointing back at the start
          float d = vBody.z > 0.5 ? (vLen - xe) - vCapS.y * 1.15 : xe - vCapE.y * 1.15;
          float P = hl * 1.55;
          float q = d + vFlow * uTime;
          float dd = mod(mod(q, P) + P, P);       // distance behind this dart's tip
          float tipD = d - dd;
          float w = hh * clamp(dd / hl, 0.0, 1.0);
          float back = hl * (0.72 + 0.28 * clamp(y / hh, 0.0, 1.0));
          // ... and a dart that would run into the cap at the far end is left off
          float farLim = vLen - (vBody.z > 0.5 ? vCapE.y : vCapS.y) * 1.15;
          float room = 1.0 - smoothstep(farLim - hl * 0.15, farLim, tipD + hl);
          return edgeIn(w, y, aaW) * edgeIn(back, dd, aaA) * smoothstep(-hl * 0.6, 0.0, tipD) * room;
        }
        float cover;
        if (b == 3) {
          // double: two rails
          float rail = max(lw * 0.45, 0.6);
          float off = rail + max(lw * 0.6, 0.9);
          cover = edgeIn(rail, abs(y - off), aaW);
        } else if (b == 4) {
          // glow: a bright core inside a soft halo
          cover = max(edgeIn(lw, y, aaW), 0.6 * exp(-max(y - lw, 0.0) / max(lw * 1.6, 1.2)));
        } else if (b == 5) {
          // taper: bold at the start, fine at the end
          cover = edgeIn(lw * mix(1.35, 0.3, u), y, aaW);
        } else {
          cover = edgeIn(lw, y, aaW);             // solid (± dashes) / fade
        }
        cover *= dashMask();
        if (b == 6) cover *= mix(1.0, 0.08, u);   // fade: dissolves toward the end
        return cover;
      }

      void main() {
        int mode = int(uBrush + 0.5);

        if (mode == 2) {
          // Soft wash underlay (selection halo): a wet bloom with granulation.
          float seed = vMeta.y * 97.0;
          float s = abs(vSide) * ${BRUSH_HEADROOM.toFixed(3)};
          float gap = min(uNodeR, vLen * 0.32);
          float span = max(vLen - 2.0 * gap, 1.0);
          float u = (vArc - gap) / span;
          if (u < -0.02 || u > 1.02) discard;
          float ends = smoothstep(-0.02, 0.10, u) * (1.0 - smoothstep(0.90, 1.02, u));
          float g = 0.75 + 0.5 * bNoise2(vec2(vArc * 0.08, vSide * 2.0) + seed);
          float a = (1.0 - smoothstep(0.15, 1.0, s)) * ends * g;
          fragColor = vec4(vColor, vOpacity * a);
          if (fragColor.a < 0.003) discard;
          return;
        }

        float lw = max(vBody.y, 0.05);
        float y = abs(vSide) * vFx.z;
        float fwS = fwidth(vSide); // taken before any per-link branch
        float aaW = fwS * vFx.z * 0.6 + 1e-3;
        float aaA = fwidth(vArc) * 0.6 + 1e-3;
        float xs = vArc, xe = vLen - vArc;
        float caps = max(capShape(vCapS, xs, y, lw, aaW, aaA), capShape(vCapE, xe, y, lw, aaW, aaA));
        float keep = bodyStop(vCapS.w, xs, aaA) * bodyStop(vCapE.w, xe, aaA)
                   * capFade(vCapS, xs) * capFade(vCapE, xe);
        float capA = caps * vOpacity;
        int body = mode == 1 ? 7 : int(vBody.x + 0.5);
        int fx = int(vFx.x + 0.5);

        if (fx > 0 && mode == 0) {
          // A line effect owns the main line; the caps are drawn over it, plain.
          float padHalf = lw / max(vFx.y, 1e-3);
          vec4 e = lineFx(fx, vColor, vSide * vFx.z / padHalf, vFx.y, padHalf, vArc, vLen, vMeta.y * 97.0);
          // Effects carry their own falloff: lift the line opacity a touch so the
          // default 60% still reads as a lit effect (lens fades scale it down).
          float al = clamp(e.a * min(1.0, vOpacity * 1.45) * keep, 0.0, 1.0);
          float a = capA + al * (1.0 - capA);
          if (a < 0.004) discard;
          fragColor = vec4((vColor * capA + e.rgb * al * (1.0 - capA)) / a, a);
          return;
        }

        bool rev = vBody.z > 0.5; // Reverse: the main line's style runs end → start
        if (body != 7) {
          float u = clamp(vArc / max(vLen, 1.0), 0.0, 1.0);
          if (rev) u = 1.0 - u;
          float a = max(vOpacity * bodyShape(body, y, lw, u, xe, aaW, aaA) * keep, capA);
          if (a < 0.004) discard;
          fragColor = vec4(vColor, a);
          return;
        }

        // ── 水墨 brush stroke (the Ink look, or a relationship's Brush line) ──
        float seed = vMeta.y * 97.0;
        // Across-stroke coordinate in "nominal" units (1 = the stroke's rim at full
        // pressure, as when the ribbon was exactly the brush headroom wide).
        float vS = vSide * vFx.z / (lw * ${BRUSH_HEADROOM.toFixed(3)});
        float s = y / lw;                         // 0 at the spine, 1 = nominal rim
        float aaS = fwS * vFx.z / lw * 1.25 + 0.001;

        // Visible stroke parameter u: 0 at the source rim, 1 at the target rim. An end
        // already cut at its rim (it has a cap) needs no extra 留白 gap.
        float gapS = vCapS.x > 0.5 ? 0.0 : min(uNodeR, vLen * 0.32);
        float gapE = vCapE.x > 0.5 ? 0.0 : min(uNodeR, vLen * 0.32);
        float span = max(vLen - gapS - gapE, 1.0);
        float u = (vArc - gapS) / span;
        if (rev) u = 1.0 - u; // pressed at the end, trailing off into the start
        if ((u < -0.02 || u > 1.02) && capA < 0.004) discard;

        // Write-on: the stroke draws itself from source to target.
        float prog = 1.0;
        if (vMeta.x > -100.0) {
          float k = clamp((uTime - vMeta.x) / uWriteDur, 0.0, 1.0);
          prog = 1.0 - pow(1.0 - k, 2.4);
        }

        // ---- width profile (fraction of the nominal half-width) ----
        float uc = clamp(u, 0.0, 1.0);
        float entry = sqrt(clamp(uc / 0.045, 0.0, 1.0));           // rounded press-in
        float press = 1.0 + 0.32 * exp(-pow((uc - 0.07) / 0.06, 2.0)); // the 起笔 knot
        float bodyP = 0.70 + 0.38 * bNoise(vArc * 0.012 + seed)
                    + 0.10 * sin(uc * 3.14159);                    // breathing pressure
        // An end cap takes over from the 收笔 taper, so the stroke still reaches it.
        float tailCap = rev ? vCapS.x : vCapE.x;
        float tail = mix(1.0, tailCap > 0.5 ? 0.7 : 0.12, pow(smoothstep(0.55, 1.0, uc), 1.3));
        // While writing, the live tip lifts like a brush leaving the paper.
        float tip = prog < 1.0 ? smoothstep(prog + 0.004, prog - 0.05, u) * 0.75 + 0.25 : 1.0;
        float w = entry * press * bodyP * tail * tip;

        // Dashed bonds become a run of brush dabs (点): each dash swells and tapers.
        float dabA = 1.0;
        if (vDash.x > 0.0) {
          float period = vDash.x + vDash.y;
          float arc = vArc - vFlow * uTime;
          float lp = mod(mod(arc, period) + period, period);
          float lu = lp / vDash.x;
          float dab = pow(max(sin(min(lu, 1.0) * 3.14159), 0.0), 0.55);
          w = lp > vDash.x ? 0.0
            : max(w, 0.35) * (0.35 + 0.75 * dab) * (0.85 + 0.3 * bHash(floor(arc / period) + seed));
          dabA = 0.75 + 0.25 * dab;
        }

        // Ragged, fibrous edge.
        float edgeN = (bNoise(vArc * 0.35 + vS * 3.1 + seed) - 0.5) * 0.16;
        float cover = w > 0.0 ? 1.0 - smoothstep(w - aaS, w + aaS, s + edgeN) : 0.0;
        // Uncertain bonds (a NEGATIVE dash = spacing multiplier, sources.ts):
        // spaced round ink dots 点, each a little different — never the ended
        // bond's run of dabs. Packed into aDash, no attribute added.
        if (vDash.x < 0.0) {
          float P = max(lw * 3.4, 7.0) * -vDash.x;
          float cell = floor(vArc / P);
          float q = vArc - (cell + 0.5) * P;
          float jit = bHash(cell * 1.37 + seed);
          float r = lw * (0.72 + 0.26 * jit) * clamp(w, 0.55, 1.05);
          float rough = (bNoise(atan(y, q) * 2.2 + cell * 5.1 + seed) - 0.5) * 0.22 * r;
          float dd = length(vec2(q, y)) + rough;
          float aaPx = aaS * lw;
          cover = 1.0 - smoothstep(r - aaPx, r + aaPx, dd);
          if (u < -0.02 || u > 1.02 || u > prog + 0.002) cover = 0.0;
          dabA = 0.8 + 0.2 * jit;
        }
        if (u < -0.02 || u > 1.02 || u > prog + 0.002) cover = 0.0;

        // ---- dry brush 飞白 ----
        // Bristles run along the stroke; each has its own ink load and dries out
        // in streaks. Dryness grows toward the tail and at the outer bristles.
        float rel = clamp(s / max(w, 0.05), 0.0, 1.0);
        float pxAcross = 2.0 / max(aaS / 1.25, 1e-4) * w; // stroke width on screen
        float detail = smoothstep(2.5, 7.0, pxAcross) * uDry;
        float bristle = vS / max(w, 0.05) * 7.0 + seed;
        float bi = floor(bristle);
        float load = bHash(bi * 1.7 + seed);
        float streak = bNoise2(vec2(bi * 3.1, vArc * 0.045 + bi * 7.3));
        float streak2 = bNoise(vArc * 0.16 + bi * 13.7);
        float dry = 0.16 + 0.66 * smoothstep(0.30, 1.0, uc) + 0.30 * rel * rel
                  + 0.12 * (1.0 - entry);
        float ink = load * 0.35 + streak * 0.45 + streak2 * 0.20;
        float white = smoothstep(dry - 0.10, dry + 0.06, ink); // 1 = inked, 0 = paper shows
        float dryA = mix(1.0, mix(0.10, 1.0, white), detail);

        // Ink density: slow wet/dry rhythm along the stroke, pooling at the rims.
        float dens = 0.82 + 0.22 * bNoise(vArc * 0.006 + seed * 0.37);
        float pool = 1.0 + 0.22 * smoothstep(0.62, 0.98, rel) * (1.0 - smoothstep(0.55, 1.0, uc));
        vec3 col = vColor * (1.0 - 0.10 * smoothstep(0.7, 1.0, rel));

        float a = vOpacity * cover * dryA * dens * pool * dabA * keep;
        // Brush strokes read stronger than hairlines: lift faint opacities a touch.
        a = clamp(a * 1.25, 0.0, 1.0);
        // The caps are inked solid over the stroke.
        float capInk = clamp(capA * 1.15, 0.0, 1.0);
        float outA = capInk + a * (1.0 - capInk);
        if (outA < 0.004) discard;
        fragColor = vec4((vColor * capInk + col * a * (1.0 - capInk)) / outA, outA);
      }
    `
  })
}
