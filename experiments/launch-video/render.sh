#!/bin/sh
# Run from the experiment folder. Keep compiler caches and generated media out of it.
set -eu
export BLOOD_OFFLINE=1
out=tip-splitter.mp4
if [ -e "$out" ] || [ -L "$out" ]; then
    echo "Move $out before rendering again." >&2
    exit 1
fi
work=$(mktemp -d "${TMPDIR:-/tmp}/tip-splitter.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
trap 'exit 1' HUP INT TERM
mkdir "$work/media"
cp scene.blood "$work/"
cp ../../examples/tip-splitter/picture.png "$work/media/"
bf inspect "$work" --every-frame --pops
bf render "$work" "$work/film.mp4" --silent --codec h264 --encoder processor --format yuv420p --jobs 4

probe() {
    ffprobe -v error -select_streams v:0 -show_entries "$1" -of default=nw=1:nk=1 "$work/film.mp4"
}
check() {
    actual=$(probe "$1")
    if [ "$actual" != "$2" ]; then
        echo "Expected $1 = $2, got $actual" >&2
        exit 1
    fi
}
check stream=width 1920
check stream=height 1080
check stream=avg_frame_rate 30/1
check stream=nb_frames 300
check format=duration 10.000000
bytes=$(probe format=size)
if [ "$bytes" -le 0 ] || [ "$bytes" -gt 10485760 ]; then
    echo "Unexpected size ($bytes bytes, limit 10 MiB)" >&2
    exit 1
fi
(set -C; cat "$work/film.mp4" > "$out")
echo "$out: 1920x1080, 300 frames, 10 seconds, $bytes bytes"
