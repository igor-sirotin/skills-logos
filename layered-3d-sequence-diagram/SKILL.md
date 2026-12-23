---
name: layered-3d-sequence-diagram
description: 'Use when turning a Mermaid sequence diagram into an interactive 3D one whose participants stand on separate layers (for example UI, services, storage), or when recording such a diagram as a video or GIF. Keywords: 3D sequence diagram, layered sequence diagram, Mermaid in 3D, animate a sequence diagram.'
---

# Layered 3D sequence diagram

Produces one HTML page: a standard Mermaid sequence diagram split over transparent sheets, one per architectural layer. Time runs **down**. Calls inside a layer stay on its sheet, and calls between layers cross the gap at right angles. The page has 3D, Flat and Whole sequence views, step-by-step playback, unlimited rotation, and light and dark themes.

`template.html` is the whole engine. You edit three things in it and nothing else.

## Workflow

1. **Get the Mermaid source and the layers.** Use the user's source as given. If they didn't name the layers, derive them from the architecture and say what you chose. Order them front to back, from what the user touches to the lowest level.
2. **Check the content if the code is at hand.** Ask what each call really is before drawing it: a return value is a dashed reply, a callback is a call in the other direction, an event is a call from its emitter. Read the code when a participant or step seems to be missing. Say which steps you could not verify.
3. **Copy `template.html`** to the output path and replace:
   - the title, in both `<title>` and `<h1>`;
   - the JSON in `<script id="config">`;
   - the Mermaid text in `<script id="source">`.
4. **Look at it.** Run `node capture.mjs shots page.html shots/` and open the images. Fix what the checklist below finds.
5. **Deliver** the HTML file, or publish it where the user asked. It loads three.js 0.147 from jsDelivr, so it needs network access unless you inline the library.

## Config

```json
{"layers": ["Clients", "Services", "Storage"],
 "place": {"W": ["Clients", 0], "O": ["Services", 0], "P": ["Services", 1], "DB": ["Storage", 0]}}
```

- `layers`: front to back. Each gets its own colour, and its participants match it. Add `"hues": [208, 147, 256]` to pick the hues. Avoid 40–60, which is the yellow of the notes.
- `place`: participant id to `[layer, column]`. Every participant needs an entry. Columns are numbers and may be fractional.

**Columns decide whether the 3D view is worth having:**

- Put a participant in the same column as the one that calls it from the layer in front. The arrow then runs straight back, at 90° to the calls within a layer.
- Two participants on the same layer need different columns, at least 0.5 apart.
- If two lifelines on different layers coincide on screen, shift one by a fraction of a column.

The Flat view takes its order from the `participant` lines, so list callers next to what they call.

## What the parser reads

Participants and actors, all sync, async and lost-message arrows (drawn alike: solid, or dashed for `--`), self-messages, notes, and `<br/>`. `loop`, `alt`, `else`, `opt`, `par`, `and`, `critical` and `break` become yellow section notes, with no frame around them. Activations, `box`, `rect` and `autonumber` are ignored. Anything else is reported in the console as `Skipped Mermaid line`; `capture.mjs` prints those.

A note over participants on different layers spans them in Flat, but in 3D it stays on the first participant's layer. Notes must never cross layers.

## Checklist

- Every message and note from the source is there, in order, and no line was skipped.
- Arrows between layers visibly change depth. If they look like ordinary diagonals, the columns are wrong.
- No label is hidden behind a participant box or a note in the starting view.
- The diagram is centred in the wide, tall and phone shots, and nothing is cropped under the top or bottom panel.
- Text is readable in the dark shots.

## Video or GIF

```sh
node capture.mjs video page.html diagram.mp4 --gif
```

Opens flat, turns to 3D, then plays every step quickly. Timing is set by the constants at the top of the video branch. The MP4 is sharper and smaller than the GIF.

## Setup for capture.mjs

`npm i playwright`, run from a folder that can resolve it. Set `CHROME` to use an installed browser, and `THREE` to a local `three.min.js` if the CDN is blocked. Video needs `ffmpeg`. It renders in software, so no GPU is needed.

## If you change the engine

- Time stays vertical. A 3D diagram with time running into the depth does not read as a sequence diagram.
- Text is drawn on canvas textures that are already premultiplied. Keep the custom blending, or labels get dark halos.
- Leave rotation unlimited in every direction.
- The panels float over the canvas. The camera frames the area between them with `setViewOffset`, so change panel sizes in CSS only.
