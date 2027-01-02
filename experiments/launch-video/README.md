# Dinner for two

A ten-second launch film for [Tip splitter](../../examples/tip-splitter).
A receipt slides in. Each line reveals a little more of the app, from the
$84.50 bill to the $50.70 each person owes, including a 20% tip.

## Render offline

From this directory, with `bf`, `blood`, Clang, FFmpeg (libx264) and ffprobe
on your PATH and Arial available locally, run

```sh
sh render.sh
```

Use a writable temporary directory outside the checkout. The command stages
the scene and screenshot there, checks every frame with Bloodyframes, and
writes `tip-splitter.mp4` here only after checking the result. Move an existing
movie aside first. The checks require 1920×1080, 30 fps, 300 frames, exactly
10 seconds and a nonempty file no larger than 10 MiB. The size limit is a
budget for this experiment. Rendering needs no network, API key or running
Lovablood server. The movie is ignored by Git.

## What worked on macOS

- Apple Silicon, macOS 27.3, Apple Clang 21.0.0, FFmpeg and ffprobe 9.1.
  With network access denied, the command took 3.77 seconds including
  inspection and verification. The render itself took 1.28 seconds (599,858 bytes).
- [Bloodyframes](https://github.com/tuancookiez-hub/bloodyframes/tree/ed49e30a2431088b1d90cc3a257216229cc023f9)
  0.1.0 with [Blood 0.0.30](https://github.com/anomalyco/blood/releases/tag/v0.0.30)
  for both the renderer and the scene. The upstream renderer pins 0.0.28.
- For the offline build I used a separate Blood workspace with the renderer
  and the 0.0.30 sources of color, image, svg and xml as local members.
  I set the toolchain on the workspace, resolved dependencies by member
  name and omitted examples and test-only dependencies. I built it with
  `blood build bloodyframes.main -o bf` from the renderer directory.
  Direct package resolution hit a sandbox restriction on the shared lock
  directory. The local workspace avoided that path. No app dependencies changed.
- The first cut switched captions abruptly. The jump check caught that,
  so the text and focus outlines now fade before each change.

The original [app screenshot](../../examples/tip-splitter/picture.png) is
from this repository. The scene reveals it in stages without redrawing the
controls. The receipt, graphics and copy are original. Text uses the system
Arial font on macOS, with a sans-serif fallback. No fonts are bundled.
The film is silent.

## A possible MCP tool

An agent could request a launch film by example ID, scene source, approved
screenshot IDs and a duration and resolution from a small preset list.
Return an opaque local artifact ID, duration, dimensions, byte count and
bounded diagnostics. Never upload or publish the result automatically.

Treat a scene as executable code. Resolve IDs against a read-only asset
list and reject arbitrary paths and URLs. Compile and render in a fresh
unprivileged sandbox with a pinned toolchain, no credentials, no network
or host sockets, and a private scratch directory. Limit CPU, memory,
processes, time and disk use. Validate the single output as a regular MP4
with the requested properties before exporting it. Discard the sandbox on
success, timeout or error.
