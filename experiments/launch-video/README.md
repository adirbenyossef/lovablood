# Dinner for two

A ten-second launch film for [Tip splitter](../../examples/tip-splitter).
A receipt slides in. Each line reveals a little more of the app, from the
$84.50 bill to the $50.70 each person owes, including a 20% tip.

## Build Bloodyframes once

Install [Blood 0.0.30](https://github.com/anomalyco/blood/releases/tag/v0.0.30),
Clang and FFmpeg with libx264 and ffprobe. From a scratch directory outside
Lovablood, run these commands in a macOS or Linux shell. The clone and
dependency update need network access. The build and render can run offline.

```sh
git clone https://github.com/tuancookiez-hub/bloodyframes.git
cd bloodyframes
git checkout --detach ed49e30a2431088b1d90cc3a257216229cc023f9
sed -i.bak 's/toolchain: "0.0.28"/toolchain: "0.0.30"/' package.blood
blood pkg update
blood build -o bf
export PATH="$PWD:$PATH"
```

This revision of [Bloodyframes](https://github.com/tuancookiez-hub/bloodyframes/tree/ed49e30a2431088b1d90cc3a257216229cc023f9)
pins Blood 0.0.28. The edit aligns the renderer with Lovablood’s compiler.

## Render offline

In the same shell, return to Lovablood’s `experiments/launch-video`
directory and run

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

## Render notes

On Apple Silicon (macOS 27.3, Apple Clang 21.0.0, FFmpeg and ffprobe 9.1),
the offline command took 5.08 seconds with Arial, including inspection.
Rendering took 1.22 seconds and produced a 569,995-byte file.

At 177 px, the period in “20% tip.” could disappear behind the receipt
with DejaVu Sans. Both headline lines now use 160 px. I checked all four
captions with Arial and with only DejaVu Sans available. In the latter
case the inspector warns that it substituted DejaVu Sans for Arial.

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
