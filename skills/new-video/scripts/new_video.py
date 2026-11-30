#!/usr/bin/env python3
"""Makes one ring-escape video: random picture, random colours, random song from songs.json.
usage: new_video.py [--song "part of a name"] [--theme NAME, one of 20] [--seed N] [--start SECONDS] [--out DIR]
Everything it needs besides ffmpeg, node and python3 is set up on the first run in ~/.ring-escape."""
import argparse, json, os, random, re, shutil, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.environ.get('RING_ESCAPE_HOME', os.path.expanduser('~/.ring-escape'))
p = argparse.ArgumentParser(); p.add_argument('--song'); p.add_argument('--theme'); p.add_argument('--seed', type=int); p.add_argument('--start', default='auto'); p.add_argument('--out', default=os.path.join(os.getcwd(), 'ring-escape-videos'))
a = p.parse_args()
def run(cmd, **k): return subprocess.run(cmd, check=True, **k)
def say(s): print(s, flush=True)

# ---- one-time setup ----
for tool in ('ffmpeg', 'node', 'npm'):
    if not shutil.which(tool): sys.exit(f'Missing {tool}. Install it first (on a Mac: brew install ffmpeg node).')
os.makedirs(HOME, exist_ok=True)
py = os.path.join(HOME, 'venv', 'bin', 'python')
if not os.path.exists(py):
    say('first run: setting up python tools...'); run([sys.executable, '-m', 'venv', os.path.join(HOME, 'venv')]); run([py, '-m', 'pip', '-q', 'install', 'numpy', 'yt-dlp'])
if not os.path.exists(os.path.join(HOME, 'node_modules', 'playwright-core')):
    say('first run: setting up the page renderer...'); run(['npm', 'install', '--silent', '--prefix', HOME, 'playwright-core'])
chrome = os.environ.get('CHROME') or next((c for c in ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    shutil.which('google-chrome') or '', shutil.which('chromium') or '', shutil.which('chromium-browser') or '', r'C:\Program Files\Google\Chrome\Application\chrome.exe'] if c and os.path.exists(c)), None)
if not chrome: sys.exit('Google Chrome was not found. Install Chrome, or set CHROME to a Chrome or Chromium program.')
env = dict(os.environ, NODE_PATH=os.path.join(HOME, 'node_modules'), CHROME=chrome)

# ---- the random picks ----
songs = json.load(open(os.path.join(HERE, 'songs.json')))
if a.song:
    hit = [s for s in songs if a.song.lower() in (s['name'] + ' ' + (s.get('title') or '')).lower()]
    if not hit: sys.exit('No song like that. Songs: ' + '; '.join(s['name'] for s in songs))
    songs = hit
random.shuffle(songs)
seed = a.seed or random.randint(1, 999999)
THEMES = ['blue', 'rainbow', 'silver', 'gold', 'sunset', 'ocean', 'aurora', 'neon', 'fire', 'ice', 'emerald', 'candy', 'violet', 'lava', 'mint', 'rose', 'cyber', 'peach', 'forest', 'cosmic']
if a.theme and a.theme not in THEMES: sys.exit('No such colours. Choose from: ' + ', '.join(THEMES))
theme = a.theme or random.choice(THEMES)
env.update(SEED=str(seed), THEME=theme)

# ---- the song: downloaded to this computer, kept for next time ----
os.makedirs(os.path.join(HOME, 'songs'), exist_ok=True); song = None
for s in songs[:5]:
    f = os.path.join(HOME, 'songs', re.sub(r'[^a-z0-9]+', '_', s['name'].lower()).strip('_') + '.mp3')
    if not os.path.exists(f):
        say(f"getting the song: {s['name']}")
        subprocess.run([py, '-m', 'yt_dlp', '-q', '--no-warnings', '-x', '--audio-format', 'mp3', '--audio-quality', '5', '-o', f[:-4] + '.%(ext)s', s['url']])
    if os.path.exists(f): song = (s, f); break
if not song: sys.exit('Could not download a song. Check the internet connection.')

# ---- build ----
t0 = time.time(); name = re.sub(r'[^a-z0-9]+', '_', song[0]['name'].lower()).strip('_')[:30] + f'_{theme}_{seed}'
work = os.path.join(HOME, 'run'); shutil.rmtree(work, ignore_errors=True); shutil.copytree(os.path.join(HERE, 'sim'), os.path.join(work, 'sim')); os.makedirs(os.path.join(work, 'frames'))
open(os.path.join(work, 'sim', 'song_data.js'), 'w').write('')
sim = os.path.join(work, 'sim'); cues = os.path.join(work, 'cues.json')
out = run(['node', 'render.mjs', 'eval', 'x', '({FRAMES:SHOW.FRAMES,END:SHOW.END,escapes:SHOW.escapes,rounds:SHOW.rounds,counts:SHOW.counts})'], cwd=sim, env=env, capture_output=True, text=True).stdout
open(cues, 'w').write(out.strip().split('\n')[-1]); c = json.loads(open(cues).read())
say(f"picture {seed}: {c['rounds']} rounds, {c['FRAMES'] / 60:.0f} s, colours {theme}, song {song[0]['name']}")
run([py, os.path.join(HERE, 'make_sound.py'), song[1], cues, os.path.join(work, 'sound.wav'), os.path.join(sim, 'song_data.js'), str(a.start)])
jobs = max(2, min(8, os.cpu_count() or 4)); FR = c['FRAMES']
say(f'drawing {FR} frames on {jobs} processes...')
procs = [subprocess.Popen(['node', 'render.mjs', 'frames', os.path.join(work, 'frames'), str(FR * k // jobs / 60), str(FR * (k + 1) // jobs / 60)], cwd=sim, env=env, stdout=subprocess.DEVNULL) for k in range(jobs)]
if any(pr.wait() for pr in procs): sys.exit('Drawing failed.')
os.makedirs(a.out, exist_ok=True); video = os.path.join(a.out, name + '.mp4')
run(['ffmpeg', '-v', 'error', '-y', '-framerate', '60', '-i', os.path.join(work, 'frames', '%05d.jpg'), '-i', os.path.join(work, 'sound.wav'), '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', video])
shutil.rmtree(os.path.join(work, 'frames'), ignore_errors=True)
say(f'done in {time.time() - t0:.0f} s: {video}')
