---
name: new-video
description: Make a new ring-escape simulation video (the satisfying short video where a ball bounces inside 2,000 rings and breaks out while a song goes from muffled to full). Use when the user asks for a new video, a ring escape video, a ball simulation video, or another one. Picks a random song, random colours and a random picture by itself.
---

# New ring-escape video

Run one command. It does everything and prints the path of the finished video.

```bash
python3 "${CLAUDE_SKILL_DIR}/scripts/new_video.py"
```

It takes about 2 minutes. The first run takes a few minutes longer, because it sets itself up in `~/.ring-escape` (a small Python folder, the page renderer, and the song it downloads). Run it in the background if you can, and tell the user it is rendering.

When it is done, give the user the video path it printed and say which song and colours it picked.

## If the user asks for something specific

- A song: `--song "feel good"` (any part of the name; the list is in `scripts/songs.json`)
- Colours: `--theme NAME`. There are 20: blue, rainbow, silver, gold, sunset, ocean, aurora, neon, fire, ice, emerald, candy, violet, lava, mint, rose, cyber, peach, forest, cosmic. If the user names a colour that is not in the list, pick the closest one.
- The same picture again: `--seed 12345` (the number is in the file name)
- Where the song starts, in seconds: `--start 35` (default: the strongest part, found by loudness)
- Where to save: `--out some/folder` (default: `ring-escape-videos` in the current folder)

## What it needs

ffmpeg, Node and Python 3, and Google Chrome on the computer. If the command says one is missing, tell the user the one line to install it (on a Mac: `brew install ffmpeg node`) and stop. Do not install system software without asking.

## How it works, in short

- The picture is pure math. Each frame is computed from its number, so all frames are drawn at once on several processes.
- The ball flies straight and bounces like off a mirror. The first time it lands in the gap, it escapes and a batch of rings falls in.
- The sound follows the picture: the song is muffled while the ball is trapped, and full the moment it gets out.
- The songs are not in the plugin. Each one is downloaded from its link to the user's computer the first time it is picked. They are commercial songs, so say so if the user asks about rights.
