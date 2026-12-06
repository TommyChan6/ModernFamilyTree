# human3d.bin — credits

`human3d.bin` is compiled by `scripts/human3d/build.py` from the
[MakeHuman](https://github.com/makehumancommunity/makehuman) data directory
(commit `a8bc2d54ff0ac92e78ff71431b1023eda42bf482`):

- the **hm08 base mesh** (`3dobjs/base.obj`) — body, eyes, teeth, tongue,
  eyelash and skirt helpers;
- the **morph targets** (`targets/…`) — macro (ethnic / universal / height /
  proportions / breast, no infant targets), every local modelling target the
  editor exposes, and the caucasian **expression units**;
- the **default skeleton and skin weights** (`rigs/default.mhskel`,
  `rigs/default_weights.mhw`).

All of these are released by the MakeHuman project under
**CC0 1.0 Universal** (public domain dedication) — see MakeHuman's
`LICENSE.md` §C and `LICENSE.ASSETS.md`. No attribution is legally required;
it's given here gladly.

The region masks inside the file (scalp, brows, beard zones, lips, flush,
translucency, wrinkle zones) are computed by `scripts/human3d/masks.py`. Hair,
eyes and clothing are generated procedurally at runtime.

To rebuild: see the docstring at the top of `scripts/human3d/build.py`.

# skin/*.webp — credits

The skin photos are MakeHuman **system skins** from
`makehuman_system_assets_cc0.zip`
(<https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/>),
each "explicitly released as CC0 in September 2020" (Data Collection AB,
Joel Palmius, Jonas Hauquier — see each skin's `.mhmat`):

| file          | source skin                                             |
| ------------- | ------------------------------------------------------- |
| `young-f.webp` | `young_caucasian_female/young_lightskinned_female_diffuse.png` |
| `young-m.webp` | `young_caucasian_male/young_lightskinned_male_diffuse.png`     |
| `old-f.webp`   | `old_caucasian_female/old_lightskinned_female_diffuse.png`     |
| `old-m.webp`   | `old_caucasian_male/old_lightskinned_male_diffuse.png`         |
| `asian-f.webp` | `young_asian_female/young_lightskinned_female_diffuse3.png`    |
| `asian-m.webp` | `young_asian_male/young_lightskinned_male_diffuse3.png`        |
| `african-f.webp` | `young_african_female/young_darkskinned_female_diffuse.png`  |
| `african-m.webp` | `young_african_male/young_darkskinned_male_diffuse.png`      |

`young-*` / `old-*` are the **classic** skin base, `asian-*` the **east-asian**
base (`asian-f` is also the body of the **clean** base), `african-*` the
**african** base (skinMaps.ts `SKIN_BASES`). Only the chosen base's photos
load.

They are PROCESSED, not copied: `scripts/human3d/skin_textures.py` (numpy +
scipy + Pillow) removes the photos' baked lighting and the male photos' shaved
beard shadow by frequency separation in UV space (region masks rasterised from
`human3d.bin`). Inside the beard zones the fine detail is taken from the same
UV texels of `young_asian_female/young_lightskinned_female_diffuse3.png` (same
pack, same CC0 release); lips, eye openings, nostrils and the shaved scalp keep
their own shading; the padding (and the corner watermark, which lies outside
every UV island) is filled with the islands' colour. Saved as WebP (quality
92, 2048²). The female photos and the East Asian pair also get a **beauty
retouch** (dark blotches, leftover lid / alar shade and specks calmed; only the
eye opening and the nostril holes keep their photographed shading). Finally, in
EVERY photo the whole beard zone (upper lip, mouth corners, chin, jaw, under the
chin) takes its broad colour from the clean upper cheek (the throat from the
neck around it), so no face carries a perioral "shaved" cast, and the zone's fine
dark specks (follicle dots, open pores — the stipple of a shaved chin when zoomed
in) are filled by a grey closing of the luminance (lips, the mouth slit, nose and
nostrils excluded). The script prints each one's mean torso colour, which the skin
shader divides it by (kept in `skinMaterial.ts`) before recolouring the ratio
by the chosen skin tone. Re-run the script on the extracted pack to rebuild them.
