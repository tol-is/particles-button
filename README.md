# About Button · Particles

A self-contained particle portrait button, extracted from [tol.is](https://tol.is).
Hundreds of dots spring in from offscreen, settle into the shape of a photo,
breathe gently, scatter away from your cursor, and **explode outward when you
click** — then pull themselves back into place.

This README is written to *teach*: if you've done a little JavaScript/React and
want to understand how something like this works, read top to bottom.

## Run it

```bash
npm install
npm run dev
```

Open the printed URL, hover the portrait, and click it.

## The big picture

There are two halves to this project:

1. **A build-time script** (`scripts/gen-portrait-data.mjs`) that looks at an
   image *once* and writes out a list of dots — where each dot goes, how bright
   it is, how big it is. This runs on your machine, not in the browser.
2. **A React component** (`src/AboutButton.tsx`) that takes that list of dots and
   animates them on a `<canvas>` 60 times a second.

Keeping the slow image work out of the browser is the key trick: the browser
never touches the photo. It just gets a plain array of numbers.

```
photo.jpg ──(gen script, once)──▶ src/portrait-data.ts ──(component, every frame)──▶ canvas
```

## Part 1 — Turning an image into dots

`scripts/gen-portrait-data.mjs` is the generator. The idea: lay an imaginary
grid over the image, and for each grid cell, ask "how bright is this spot?" Bright
spots become dots; dark spots are skipped. The result is a dot-portrait.

Step by step:

1. **Resize** the image to `S × S` (120×120) using [`sharp`](https://sharp.pixelplumbing.com/),
   cropping to a centered square so any photo fits.
2. **Strip transparency and read raw pixels** — we get a flat array of RGB bytes,
   3 numbers (red, green, blue) per pixel.
3. **Walk a grid** every `STEP` pixels (3). For each cell we compute *luminance*
   — perceived brightness — with the standard weighting (green looks brightest to
   the eye, blue dimmest):

   ```js
   const v = (r * 0.299 + g * 0.587 + b * 0.114) / 255; // 0 = black, 1 = white
   ```

4. **Keep the bright cells.** If `v` is above `LUM_MIN` (0.06) we emit one dot:

   ```js
   [x, y, alpha, radius]
   //         ↑ brighter cells are more opaque and slightly larger
   ```

   `alpha` (opacity) and `radius` (size) are both derived from brightness, so
   highlights read as bold dots and shadows as faint specks — that's what makes
   the cloud look like the photo.

The output is written to `src/portrait-data.ts` as `export const points`.

### Make it your own

```bash
# regenerate from the default image (public/ryanwar-hanif-...jpg)
npm run gen

# or point it at any image you like
node scripts/gen-portrait-data.mjs path/to/your-photo.jpg
```

Three knobs at the top of the script control the look:

| Constant   | Default | Effect                                                        |
| ---------- | ------- | ------------------------------------------------------------- |
| `S`        | 120     | Canvas size. **Must match `S` in `AboutButton.tsx`.**         |
| `STEP`     | 3       | Grid spacing. Smaller = more, denser dots (and more work).    |
| `LUM_MIN`  | 0.06    | Brightness cutoff. Higher = only the brightest areas survive. |

> Tip: a photo with a clean, dark background gives a recognizable silhouette,
> because the dark areas get dropped. A photo that fills the whole frame (like the
> default) becomes a dense rectangle of dots — both look cool, just different.

## Part 2 — How the particles animate

Open `src/AboutButton.tsx`. The whole animation is one `requestAnimationFrame`
loop that runs `tick()` ~60×/second. Each dot is an object:

```ts
interface Pt {
  hx, hy;   // "home" — where the dot belongs (from the image data)
  x, y;     // where the dot is right now
  vx, vy;   // its current velocity
  a, r;     // alpha + radius (from the image data)
  ph;       // a random phase, so dots don't move in lockstep
}
```

The trick that makes everything feel alive is a **spring**. Every frame, each dot
is nudged toward its home, and that nudge is added to its velocity:

```js
p.vx += (homeX - p.x) * SPRING_K;  // pull toward home
p.vy += (homeY - p.y) * SPRING_K;
p.vx *= FRICTION;                  // bleed off energy so it settles
p.vy *= FRICTION;
p.x += p.vx;                       // move
p.y += p.vy;
```

That's the heart of it. The further a dot is from home, the harder it's pulled
back; `FRICTION` (< 1) keeps it from overshooting forever. Everything else is
just *adding velocity* in interesting ways before that pull happens:

- **Intro:** dots start on a random circle far offscreen (`makePts`). The spring
  reels them in. For the first ~1.8s the spring is stronger and friction higher
  (`at`/`ae`) so they snap in crisply, then relax to the gentle resting values.
- **Breathing:** `BREATH_AMP` slowly scales every home position in and out around
  the center, so the whole portrait quietly inhales.
- **Idle drift:** each dot's `ph` feeds sine waves (`IDLE_AMP`) so it wanders a
  hair — that random phase is why the cloud shimmers instead of pulsing as one.
- **Cursor repulsion:** while hovering, dots near the mouse get pushed away
  (`REPULSE_R` = radius of effect, `REPULSE_STR` = strength). Move the mouse
  through the cloud and it parts around it.
- **Click explosion:** on click we loop over every dot and add a big velocity
  *away from the click point* (`EXPLODE_STR`), with a little randomness so it
  looks organic. We don't animate the return — the spring already does that for
  free. The dots fly out, then get reeled home. (See `onClick`.)

Drawing is the easy part: clear the canvas, then for each dot draw a filled
circle at `(x, y)` with its radius and alpha.

The `<svg>` on top just renders the four corner brackets and the faint scanning
line — pure decoration, no physics.

### Knobs worth playing with

All near the top of `AboutButton.tsx`:

| Constant       | Does what                                              |
| -------------- | ----------------------------------------------------- |
| `SPRING_K`     | Stiffness of the pull home. Higher = snappier.        |
| `FRICTION`     | Damping. Lower = floatier, slower to settle.          |
| `EXPLODE_STR`  | How violently a click scatters the dots.              |
| `REPULSE_R/STR`| Size and force of the cursor's "push".                |
| `IDLE_AMP`     | How much the resting cloud shimmers.                  |

Change one, save, watch. That's the fun way to learn this — the loop is small
enough to hold in your head, and every constant maps to something you can see.

## Using the component elsewhere

It's framework-agnostic — plain React, no global state:

```tsx
import AboutButton from "./AboutButton";

<AboutButton onActivate={() => navigate("/about")} />
```

The dot color is white; the corner brackets use the CSS variable `--fg`, so set
that on an ancestor to recolor them.
