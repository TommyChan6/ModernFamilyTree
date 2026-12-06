"""Rebuild the 3D creator's photo skin albedos (assets/skin/*.webp) from
MakeHuman's CC0 system skins, cleaned up for a game-style shader.

MakeHuman's skin photos carry things a real-time skin shader must not get
twice, or at all:

  * BAKED LIGHTING — the photos were shot under soft studio light: dark under
    the eyes, beside the nose, in the lip corners, under the jaw. The renderer
    already shades all of that (lights, SSS, GTAO), so it double-darkened.
  * A SHAVED BEARD — the male photos have a real five-o'clock shadow (a darker,
    bluish, stippled band round the mouth, chin, jaw and under the chin); the
    female ones a milder band along the jaw. Every man, and through the gender
    blend even women, wore a "shaved beard" chin. Stubble is the shader's job
    (procedural, from the beard masks), only when the look asks for it.

So, per photo, in linear light and on the log of the colour:

  1. UV-space region maps are rasterised from human3d.bin (the same hm08 UVs
     the photos use): the beard zones, lips, eyes, nostrils, scalp, ears.
  2. FREQUENCY SEPARATION with normalised convolution (UV islands never bleed
     into each other or into the padding): fine detail (pores, fine veins,
     real lip lines, knuckles) | mid detail (blotches) | low frequencies
     (baked light, beard shadow, broad colour zones).
  3. BEARD REPAIR: inside the beard zones the fine + mid layers are replaced
     by those of a clean donor photo at the SAME UV texels (all MakeHuman
     skins share the layout — so lip lines and chin texture stay anatomical),
     contrast-matched to the photo's own clean cheek skin; the low layer there
     is re-filled from the surrounding clean skin.
  4. FLATTENING: the low layer is replaced by a much smoother version of
     itself (keeping only the body-scale colour drift: a pinker face, warmer
     hands), except where the low frequencies ARE the feature — lips, nipples,
     eye openings, nostrils, inner ears, nails — which keep their own.
  5. BEAUTY RETOUCH (per photo, `PHOTOS` third column): on the face, dark mid
     blotches lose most of their luminance and some colour, the nose / alar
     crease darks almost all (the renderer shades the real folds), fine dark
     specks are softened, and only the eye opening + the nostril HOLES keep
     their photographed low frequencies (no grey smudge beside the nose).
     The skin bases (skinMaps.ts SKIN_BASES) rely on it.
  6. The result is written as WebP, and the linear average torso colour each
     photo is divided by in the shader is printed (skinMaterial.ts
     SKIN_PHOTOS.mean — copy the numbers over when they change).

Usage (Python 3.10+ with numpy, scipy and Pillow):

  # the CC0 pack (280 MB):
  #   https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
  python scripts/human3d/skin_textures.py <dir with the extracted skins/> [--preview DIR]

`<dir>` is the pack's `skins/` folder (young_caucasian_female/…png etc.).
The output overwrites src/renderer/src/components/character/human3d/assets/skin/.
Deterministic: same inputs → same bytes.
"""

import gzip
import json
import os
import struct
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
ASSETS = os.path.join(ROOT, 'src', 'renderer', 'src', 'components', 'character', 'human3d',
                      'assets')
BIN = os.path.join(ASSETS, 'human3d.bin')
OUT_DIR = os.path.join(ASSETS, 'skin')
N = 2048

# output name → (source skin folder/file inside the pack's skins/, beard repair
# strength, beauty retouch 0..1). The retouch (see `retouch`) is the skin
# BASES' K-beauty pass: calmer blotches, no baked lid / alar shadows, no grey
# nostril smudge — the shader's beauty sliders then start from a clean skin.
PHOTOS = {
    'young-f': ('young_caucasian_female/young_lightskinned_female_diffuse.png', 1.0, 0.35),
    'young-m': ('young_caucasian_male/young_lightskinned_male_diffuse.png', 1.0, 0.0),
    'old-f': ('old_caucasian_female/old_lightskinned_female_diffuse.png', 0.8, 0.0),
    'old-m': ('old_caucasian_male/old_lightskinned_male_diffuse.png', 0.9, 0.0),
    # skin base 'east-asian' (also the body of 'clean')
    'asian-f': ('young_asian_female/young_lightskinned_female_diffuse3.png', 1.0, 1.0),
    'asian-m': ('young_asian_male/young_lightskinned_male_diffuse3.png', 1.0, 0.6),
    # skin base 'african'
    'african-f': ('young_african_female/young_darkskinned_female_diffuse.png', 1.0, 0.4),
    'african-m': ('young_african_male/young_darkskinned_male_diffuse.png', 1.0, 0.2),
}
# the donor of clean lower-face detail (no beard shadow at all)
DONOR = 'young_asian_female/young_lightskinned_female_diffuse3.png'


# ── sRGB <-> linear ──────────────────────────────────────────────────────────
def to_lin(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def to_srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def load(path):
    a = np.asarray(Image.open(path).convert('RGB'), np.float64) / 255.0
    if a.shape[:2] != (N, N):
        a = np.asarray(Image.open(path).convert('RGB').resize((N, N), Image.LANCZOS),
                       np.float64) / 255.0
    return to_lin(a)


# ── human3d.bin → UV-space maps ──────────────────────────────────────────────
def read_bin():
    raw = gzip.decompress(open(BIN, 'rb').read())
    assert raw[:4] == b'HM3D'
    _, jl = struct.unpack('<II', raw[4:12])
    hdr = json.loads(raw[12:12 + jl])
    blob = raw[12 + jl:]

    def view(info):
        dt = {'float32': np.float32, 'uint16': np.uint16, 'uint8': np.uint8}[info['type']]
        return np.frombuffer(blob, dt, info['len'], info['off'])

    b = hdr['buffers']
    pos = view(b['pos']).reshape(-1, 3).astype(np.float64)
    uv = view(b['uv']).reshape(-1, 2).astype(np.float64)
    quads = view(b['quads:body']).reshape(-1, 4).astype(np.int64)
    quv = view(b['quadUV:body']).reshape(-1, 4).astype(np.int64)
    masks = {m: view(b['mask:' + m]).astype(np.float64) / 255.0 for m in hdr['masks']}
    return pos, uv, quads, quv, masks


def rasterise(uv, quads, quv, attrs):
    """Barycentric fill of every body quad (as two triangles) into N×N UV
    space; `attrs` is (V, C) per compact vertex. Returns (N, N, C) + coverage."""
    C = attrs.shape[1]
    out = np.zeros((N, N, C))
    cov = np.zeros((N, N))
    px = np.stack([uv[:, 0] * N - 0.5, (1 - uv[:, 1]) * N - 0.5], 1)
    for q, t in zip(quads, quv):
        for tri in ((0, 1, 2), (0, 2, 3)):
            P = px[t[list(tri)]]
            A = attrs[q[list(tri)]]
            x0, y0 = np.floor(P.min(0)).astype(int)
            x1, y1 = np.ceil(P.max(0)).astype(int)
            x0, y0 = max(x0, 0), max(y0, 0)
            x1, y1 = min(x1, N - 1), min(y1, N - 1)
            if x1 < x0 or y1 < y0:
                continue
            xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            (ax, ay), (bx, by), (cx, cy) = P
            d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(d) < 1e-12:
                continue
            l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d
            l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d
            l2 = 1 - l0 - l1
            e = -0.02
            ins = (l0 >= e) & (l1 >= e) & (l2 >= e)
            if not ins.any():
                continue
            yy, xx = ys[ins], xs[ins]
            out[yy, xx] = (l0[ins, None] * A[0] + l1[ins, None] * A[1] + l2[ins, None] * A[2])
            cov[yy, xx] = 1
    return out, cov


def uv_maps(cache=None):
    if cache and os.path.exists(cache):
        z = np.load(cache)
        return {k: z[k] for k in z.files}
    pos, uv, quads, quv, masks = read_bin()
    nk = len(masks['beard'])
    names = ['beard', 'mustache', 'goatee', 'sideburn', 'neck', 'lips', 'scalp', 'flush',
             'eyeUpper', 'eyeLower', 'thin']
    attrs = np.concatenate([pos[:nk], np.stack([masks[n] for n in names], 1)], 1)
    img, cov = rasterise(uv, quads, quv, attrs)
    out = {'cov': cov, 'pos': img[..., :3]}
    for i, n in enumerate(names):
        out[n] = img[..., 3 + i]
    if cache:
        np.savez_compressed(cache, **out)
    return out


# ── filtering helpers ────────────────────────────────────────────────────────
def _gauss(a, sigma):
    """Gaussian blur; wide kernels run on a 4x-reduced grid (box-reduced,
    bilinear back up) — same result to a fraction of a percent, 16x faster."""
    if sigma < 12:
        return ndimage.gaussian_filter(a, sigma, mode='nearest')
    h, w = a.shape
    small = a.reshape(h // 4, 4, w // 4, 4).mean((1, 3))
    small = ndimage.gaussian_filter(small, sigma / 4, mode='nearest')
    # bilinear back up, texel centres aligned (box texel i covers 4i … 4i + 3)
    ys = (np.arange(h) + 0.5) / 4 - 0.5
    xs = (np.arange(w) + 0.5) / 4 - 0.5
    yy, xx = np.meshgrid(ys, xs, indexing='ij')
    return ndimage.map_coordinates(small, [yy, xx], order=1, mode='nearest')


def nblur(img, w, sigma):
    """Normalised Gaussian blur of `img` (H, W[, C]) with weights `w` (H, W)."""
    den = _gauss(w, sigma)
    if img.ndim == 3:
        num = np.stack([_gauss(img[..., c] * w, sigma) for c in range(img.shape[2])], -1)
        den = den[..., None]
    else:
        num = _gauss(img * w, sigma)
    return num / np.maximum(den, 1e-6)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def feather(m, sigma):
    return np.clip(ndimage.gaussian_filter(m, sigma, mode='nearest'), 0, 1)


# ── the processing ───────────────────────────────────────────────────────────
def region_maps(M):
    cov = M['cov']
    island = ndimage.binary_dilation(cov > 0.5, iterations=3).astype(np.float64)
    P = M['pos']
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    ax = np.abs(x)
    head = cov * smoothstep(5.6, 5.9, y)
    # every place a beard (or its shaved shadow) grows, generously: the shaved
    # band in the photos reaches past the masks' soft edges and down the throat
    beard = np.maximum.reduce([M['beard'], M['mustache'], M['goatee'], M['sideburn'],
                               M['neck']])
    beard = np.clip(beard * 1.6, 0, 1)
    # the throat below the jaw down to the neck (the photo's shadow goes there)
    throat = (1 - smoothstep(6.05, 6.25, y)) * smoothstep(5.25, 5.5, y) * smoothstep(-0.2, 0.25,
                                                                                    z) * cov
    lower = smoothstep(7.0, 6.75, y) * smoothstep(5.3, 5.55, y) * cov * smoothstep(-0.3, 0.2, z)
    beard = np.maximum(beard, throat * 0.9)
    beard = np.maximum(beard, lower * smoothstep(0.85, 0.6, ax / 0.95) * 0.6)
    beard = feather(ndimage.grey_dilation(beard, size=9), 6) * cov
    beard *= 1 - smoothstep(0.25, 0.6, M['lips'])
    # features whose low frequencies ARE the feature (kept as photographed)
    lips = feather(ndimage.grey_dilation(smoothstep(0.08, 0.4, M['lips']), size=11), 3)
    # eye openings (the lid margins + the painted lash line), nostrils, ears
    eye_open = np.zeros_like(cov)
    for sx in (1, -1):
        d = np.sqrt(((x - sx * 0.308) / 0.17) ** 2 + ((y - 7.284) / 0.085) ** 2)
        eye_open = np.maximum(eye_open, (1 - smoothstep(0.75, 1.1, d)) * smoothstep(0.85, 1.05, z))
    nostril = (1 - smoothstep(0.08, 0.2, np.abs(ax - 0.12))) * (1 - smoothstep(0.04, 0.12,
                                                                              np.abs(y - 6.88)))
    nostril *= smoothstep(1.2, 1.4, z) * (1 - smoothstep(1.62, 1.7, z))
    ear = smoothstep(0.62, 0.75, ax) * smoothstep(6.75, 6.9, y) * (1 - smoothstep(7.6, 7.75, y))
    ear *= smoothstep(-0.55, -0.3, z) * (1 - smoothstep(0.3, 0.5, z)) * smoothstep(0.4, 0.8,
                                                                                 M['thin'])
    keep = np.maximum.reduce([lips, feather(eye_open, 2), feather(nostril, 2) * 0.85,
                              feather(ear, 3) * 0.6])
    # the retouch's tighter keep: the eye opening only (no baked lid shadow round
    # it), the nostril HOLE only (its rim and the alar base are skin — kept, the
    # photo's soft-box shading there read as grey smudges beside the nose)
    eye_tight = np.zeros_like(cov)
    for sx in (1, -1):
        d = np.sqrt(((x - sx * 0.308) / 0.15) ** 2 + ((y - 7.284) / 0.06) ** 2)
        eye_tight = np.maximum(eye_tight, (1 - smoothstep(0.7, 1.0, d)) * smoothstep(0.85, 1.05, z))
    hole = (1 - smoothstep(0.03, 0.08, np.abs(ax - 0.12))) * (1 - smoothstep(0.02, 0.06,
                                                                            np.abs(y - 6.88)))
    hole *= smoothstep(1.2, 1.4, z) * (1 - smoothstep(1.5, 1.6, z))
    keep_tight = np.maximum.reduce([lips, feather(eye_tight, 2), feather(hole, 1.5) * 0.7,
                                    feather(ear, 3) * 0.6])
    # the nose and the cheek beside it (alar crease, nasolabial start)
    nose = (1 - smoothstep(0.25, 0.45, ax)) * smoothstep(6.6, 6.75, y) * (1 - smoothstep(7.2, 7.4, y))
    nose *= smoothstep(1.0, 1.25, z)
    face = head * smoothstep(0.6, 0.95, z) * (1 - smoothstep(7.9, 8.2, y))
    return island, head, beard, keep, M['scalp'], lips, keep_tight, feather(nose, 4), face


def process(src, donor, R, M, repair, retouch=0.0):
    island, head, beard, keep, scalp = R[:5]
    keep_tight, nose, face = R[6], R[7], R[8]
    w = island
    L = np.log(np.maximum(src, 1e-4))
    Ld = np.log(np.maximum(donor, 1e-4))
    # three bands: fine (< ~3 px), mid (3–14 px), low (> 14 px)
    s_f, s_m = 2.2, 12.0
    # (outside the features, the low layer ignores them: lip red or the lash
    # line would otherwise halo into the skin around them)
    kc = keep[..., None]
    # a margin round the features: their colour bleeds a little past the
    # mesh masks in the photos (lip red onto the chin)
    keep_wide = feather(ndimage.grey_dilation(keep, size=25), 5)

    def low_of(img):
        return nblur(img, w * (1 - keep_wide), s_m) * (1 - kc) + nblur(img, w, s_m) * kc

    lf = nblur(L, w, s_f)
    lm = low_of(L)
    fine, mid, low = L - lf, lf - lm, lm
    dlf = nblur(Ld, w, s_f)
    dlm = low_of(Ld)
    dfine, dmid = Ld - dlf, dlf - dlm
    # contrast match: the donor's detail scaled to the photo's clean-cheek
    # amplitude (per band, luminance RMS), measured where neither has beard
    clean = (w > 0.5) & (head > 0.5) & (beard < 0.05) & (keep < 0.05) & (scalp < 0.05)

    def rms(a):
        return np.sqrt(np.mean(a[clean] ** 2) + 1e-12)

    kf = rms(fine.mean(-1)) / rms(dfine.mean(-1))
    km = rms(mid.mean(-1)) / rms(dmid.mean(-1))
    bz = (beard * repair)[..., None]
    fine = fine * (1 - bz) + dfine * kf * bz
    mid = mid * (1 - bz) + dmid * km * bz
    # the low layer inside the beard zone: re-filled from the clean skin
    # around it (a wide normalised blur that ignores the beard texels, the
    # features and the darker, browner shaved scalp)
    hair = smoothstep(0.03, 0.25, scalp)
    wc = w * (1 - np.clip(beard * 1.5, 0, 1)) * (1 - hair) * (1 - keep_wide)
    fill = nblur(low, wc, 40.0)
    low = low * (1 - bz) + fill * bz
    # flattening. The broad layer (> ~2.5 cm) keeps a little of the body's
    # colour drift (a pinker face, warmer hands) around the torso colour the
    # shader divides by; the 4–25 mm band in between keeps half its CHROMA
    # (real skin's blotches are mostly blood: redness, bluish veins) but
    # little of its LUMINANCE (that is mostly the photo's baked light and AO).
    flat = nblur(low, w * (1 - keep_wide) * (1 - hair), 70.0)
    band = low - flat
    band_l = band.mean(-1, keepdims=True)
    ref = np.log(np.maximum(torso_mean(np.exp(flat), M), 1e-4))
    flat = ref + 0.35 * (flat - ref) + 0.15 * band_l + 0.5 * (band - band_l)
    # (the shaved scalp keeps its own shading — buzz cuts / bald men use it)
    keep_r = keep + (keep_tight - keep) * retouch
    kf_keep = np.clip(np.maximum(keep_r, hair * 0.9), 0, 1)[..., None]
    low = flat * (1 - kf_keep) + low * kf_keep
    # mid blotches: a little calmer everywhere, the photo's pores stay
    mid *= 0.8
    if retouch > 0:
        # THE BEAUTY RETOUCH (K-beauty skin): on the face, dark blotches lose
        # most of their luminance (the photo's leftover lid / alar / nasolabial
        # shade and grime), blotch colour is calmed; round the nose the darks
        # go almost entirely (the shader + GTAO shade the real folds); fine
        # dark detail (open pores, specks) is softened, so the skin reads
        # luminous rather than grimy. Lips, eyes and nostril holes are kept.
        k = retouch * (1 - np.clip(keep_r, 0, 1))
        fz = (face * k)[..., None]
        nz = (nose * k)[..., None]
        ml = mid.mean(-1, keepdims=True)
        mc = mid - ml
        ml = np.where(ml < 0, ml * (1 - 0.55 * fz - 0.4 * nz), ml * (1 - 0.25 * fz))
        mid = ml + mc * (1 - 0.35 * fz)
        # everywhere (the body too), a little: blotches + specks
        kb = (retouch * 0.35 * (1 - np.clip(keep_r, 0, 1)))[..., None]
        mid = mid * (1 - kb * 0.5)
        fl = fine.mean(-1, keepdims=True)
        fine = fine - np.minimum(fl, 0) * (0.3 * fz + 0.35 * nz + kb * 0.4)
    # the lips' baked specular glints (bright streaks along the vermilion):
    # the shader draws its own gloss, so bright detail there is mostly removed
    lip = R[5][..., None]
    fine = fine - np.maximum((fine + mid).mean(-1, keepdims=True), 0) * lip * 0.75
    out = np.exp(low + mid + fine)
    return equalize_beard_zone(out, R, M)


def equalize_beard_zone(out, R, M):
    """FINAL PASS, every photo: the whole beard zone (upper lip, mouth corners,
    chin, jaw, under the chin) takes its broad colour (> ~6 mm) from the clean
    skin around it. After the repair above the zone still sat ~15% lower in
    green/blue than the cheeks (the photo's perioral tint + the donor's), which
    the renderer showed as a grey-mauve "shaved" cast — on women too. Pores
    stay; stubble is the shader's job, only when a look asks for it."""
    island, _, beard, keep, scalp = R[:5]
    w = island
    hair = smoothstep(0.03, 0.25, scalp)
    keep_wide = feather(ndimage.grey_dilation(keep, size=25), 5)
    # the lips themselves keep their colour (the RAW mesh mask — R[5] is
    # dilated and swallowed the mouth corners); the ring round them is corrected
    lips_core = feather(smoothstep(0.3, 0.6, M['lips']), 1.5)
    zone = np.clip(feather(ndimage.grey_dilation(np.clip(beard * 1.4, 0, 1), size=7), 4), 0, 1)
    zone = zone * (1 - lips_core) * w
    Lo = np.log(np.maximum(out, 1e-4))
    # (lip red stays out of the broad colour, or it bleeds back onto the ring)
    broad = nblur(Lo, w * (1 - lips_core), 10.0)
    wc = w * (1 - np.clip(beard * 2.0, 0, 1)) * (1 - hair) * (1 - keep_wide)
    ref = nblur(broad, wc, 45.0)
    # On the FACE the nearest clean skin (nasolabial, lower cheek) is itself
    # pinker and darker than the rest of the face, so a local refill kept the
    # cast: the face part of the zone takes ONE colour, the clean upper
    # cheek's; the throat keeps the neck's own (local) colour.
    P = M['pos']
    y, z, ax = P[..., 1], P[..., 2], np.abs(P[..., 0])
    cheek = ((M['cov'] > 0.5) & (beard < 0.05) & (keep_wide < 0.05) & (hair < 0.05)
             & (y > 6.85) & (y < 7.15) & (ax > 0.3) & (ax < 0.65) & (z > 0.4))
    target = broad[cheek].mean(0)
    on_face = smoothstep(5.9, 6.15, y)[..., None]
    ref = ref * (1 - on_face) + target * on_face
    Lo = Lo + zone[..., None] * (ref - broad)
    return despeckle_beard_zone(np.exp(Lo), R, M)


def despeckle_beard_zone(out, R, M):
    """…and its fine DARK specks go too. Zoomed in close, the photos' follicle
    dots and open pores on the upper lip, chin, jaw and throat (and the donor's,
    transplanted there) read exactly as a shaved beard's stubble. A grey CLOSING
    of the luminance (a max then min filter) fills every dark dot smaller than
    its window and leaves larger shapes alone; the texel is lifted by the
    filled amount in all three channels (its hue stays). Bright detail stays,
    so the skin keeps a fine texture (the shader adds procedural pores). The
    skin ring round the lips is included; the lips (and the mouth slit between
    them), the nose and the nostril holes are not — a closing there filled the
    nostrils and the slit with pale blocks. The window is a DISC (a square one
    left square patches at the mouth corners)."""
    island, _, beard, keep, scalp = R[:5]
    w = island
    hair = smoothstep(0.03, 0.25, scalp)
    P = M['pos']
    y, z, ax = P[..., 1], P[..., 2], np.abs(P[..., 0])
    lips_raw = M['lips']
    # the beard zone, grown to cover the soft ring the lip mask leaves above
    # the vermilion and at the mouth corners
    ring = feather(ndimage.grey_dilation(smoothstep(0.02, 0.3, lips_raw), size=31), 4)
    zone = np.maximum(np.clip(beard * 1.6, 0, 1), ring)
    zone = feather(ndimage.grey_dilation(zone, size=9), 4) * w * (1 - hair)
    # protected: the lips with the slit between them (a closing of the lip
    # mask bridges it) plus ~1 mm, and the nose with its nostrils
    lips_fill = ndimage.grey_closing(smoothstep(0.15, 0.4, lips_raw), size=(41, 41))
    lips_fill = feather(ndimage.grey_dilation(lips_fill, size=7), 1.5)
    nose = (1 - smoothstep(0.26, 0.34, ax)) * smoothstep(6.77, 6.83, y) * smoothstep(1.05, 1.2, z)
    zone = zone * (1 - np.clip(np.maximum(lips_fill, nose), 0, 1))
    Lo = np.log(np.maximum(out, 1e-4))
    lum = Lo @ np.array([0.2126, 0.7152, 0.0722])
    # (outside the islands: darker than anything, so a seam never lifts a texel)
    lum = np.where(w > 0.5, lum, lum.min() - 2.0)
    yy, xx = np.mgrid[-4:5, -4:5]
    disc = (xx * xx + yy * yy) <= 4.5 * 4.5
    closed = ndimage.grey_closing(lum, footprint=disc)
    Lo = Lo + (np.maximum(closed - lum, 0) * zone)[..., None]
    return np.exp(Lo)


def fill_padding(img, w):
    """Push the islands' colour out into the padding (normalised blurs of
    growing width): mip levels never mix in a foreign padding colour, and the
    photo's corner watermark (outside every island) is painted over."""
    out = img * w[..., None]
    done = w > 0.5
    for sigma in (2, 6, 16, 40, 100, 250):
        num = np.stack([_gauss(img[..., c] * w, sigma) for c in range(3)], -1)
        den = _gauss(w, sigma)
        take = (~done) & (den > 1e-3)
        out[take] = num[take] / den[take, None]
        done |= take
    out[~done] = img[w > 0.5].mean(0)
    return out


def torso_mean(img, M):
    P = M['pos']
    sel = (M['cov'] > 0.5) & (P[..., 1] > 3.5) & (P[..., 1] < 5.0) & (np.abs(P[..., 0]) < 0.8)
    return img[sel].mean(0)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        sys.exit(__doc__)
    skins = args[0]
    preview = None
    if '--preview' in sys.argv:
        preview = sys.argv[sys.argv.index('--preview') + 1]
        args = [a for a in args if a != preview]
        os.makedirs(preview, exist_ok=True)
    cache = os.path.join(preview, 'uvmaps.npz') if preview else None
    M = uv_maps(cache)
    R = region_maps(M)
    if preview:
        for name, m in (('island', R[0]), ('beard', R[2]), ('keep', R[3]), ('keep_tight', R[6]),
                        ('nose', R[7]), ('face', R[8])):
            Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).save(
                os.path.join(preview, f'map_{name}.png'))
    donor = load(os.path.join(skins, DONOR))
    means = {}
    only = [a for a in args[1:]]
    for name, (rel, repair, retouch) in PHOTOS.items():
        if only and name not in only:
            continue
        src = load(os.path.join(skins, rel))
        out = process(src, donor, R, M, repair, retouch)
        out = fill_padding(out, R[0])
        means[name] = [round(float(v), 4) for v in torso_mean(out, M)]
        rgb = (to_srgb(out) * 255 + 0.5).astype(np.uint8)
        im = Image.fromarray(rgb)
        dst = os.path.join(preview or OUT_DIR, name + '.webp')
        im.save(dst, 'WEBP', quality=92, method=6)
        print(f'{name}: mean {means[name]} -> {dst} ({os.path.getsize(dst) // 1024} KB)')
    # (copy these into skinMaterial.ts SKIN_PHOTOS.mean)
    print('means:', json.dumps(means))
    if preview:
        with open(os.path.join(preview, 'means.json'), 'w') as fh:
            json.dump(means, fh, indent=1)


if __name__ == '__main__':
    main()
