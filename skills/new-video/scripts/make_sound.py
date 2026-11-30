# Puts a song under a show. The picture decides everything: while the ball is trapped the song is muffled,
# the moment it escapes the full song hits. Also writes the sound data the ending's bars need.
# usage: make_sound.py song.mp3 cues.json out.wav sim/song_data.js [start_second]
import sys, json, subprocess, wave, numpy as np
song, cues_path, out_wav, out_js = sys.argv[1:5]
cues = json.load(open(cues_path)); FR = cues['FRAMES']; dur = FR / 60; sr = 44100
start = sys.argv[5] if len(sys.argv) > 5 else 'auto'
if start == 'auto':
    # Take the strongest stretch of the song: slide the video along the song and keep the spot
    # where the escapes (the parts heard at full power) are loudest and the first escape lands on a jump in loudness.
    full = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', song, '-ac', '1', '-ar', '11025', '-f', 's16le', '-'], capture_output=True).stdout, dtype=np.int16).astype(np.float64) / 32768
    hop = 1102; env = np.sqrt(np.array([(full[i:i + hop] ** 2).mean() for i in range(0, len(full) - hop, hop)]))   # loudness every 0.1 s
    n = int(dur * 10); best = (-1, 0.0)
    for i0 in range(0, max(1, len(env) - n - 20)):
        e = env[i0:i0 + n]; sc = 0; w = 0
        for a, b in cues['escapes'] + [[cues['END'], FR]]:
            ia, ib = int((a - 1) / 6), max(int((b - 1) / 6), int((a - 1) / 6) + 1); sc += e[ia:ib].sum(); w += ib - ia
        a0 = int((cues['escapes'][0][0] - 1) / 6)
        jump = e[a0:a0 + 10].mean() - e[max(0, a0 - 10):a0].mean()
        score = sc / w + 0.6 * jump
        if score > best[0]: best = (score, i0 / 10)
    start = best[1]; print('song starts at', start, 's of', round(len(full) / 11025), 's')
start = float(start)
def decode(af):
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(dur + 0.1), '-i', song] + (['-af', af] if af else []) + ['-ac', '2', '-ar', str(sr), '-f', 's16le', '-']
    a = np.frombuffer(subprocess.run(cmd, capture_output=True).stdout, dtype=np.int16).astype(np.float64).reshape(-1, 2) / 32768
    n = int(dur * sr); return np.vstack([a, np.zeros((max(0, n - len(a)), 2))])[:n]
clean = decode(None)
if np.abs(clean).max() < 1e-4: sys.exit('no sound decoded from ' + song)
# muffled: highs gone above about 1 kHz, bass thinned, like the reference's trapped sound
muff = decode('highpass=f=170,lowpass=f=1000,lowpass=f=1000,lowpass=f=1100')
rms = lambda x: np.sqrt((x ** 2).mean()) + 1e-9
muff *= 0.37 * rms(clean) / rms(muff)                      # trapped sound sits at about a third of the level
t = np.arange(len(clean)) / sr
g = np.zeros(len(clean))                                    # 1 = full song, 0 = muffled
LAG = 1.0   # frames. The full sound opens when the ball is seen on the ring line, one frame after it reaches the wall
for a, b in cues['escapes']:
    ta, tb = (a - 1 + LAG) / 60, (b - 1) / 60
    g = np.maximum(g, np.clip((t - ta) / 0.003, 0, 1) * np.clip((tb + 0.17 - t) / 0.17, 0, 1))   # on at once, off in 10 frames
g[t >= (cues['END'] - 1) / 60 - 0.17] = np.maximum(g[t >= (cues['END'] - 1) / 60 - 0.17], 1)        # the ending is full sound
mg = np.ones(len(clean))
t1 = (cues['escapes'][0][0] - 1) / 60                       # optional: the trapped sound sinks to silence just before the first escape
if '--presilence' in sys.argv: mg *= np.where(t < t1, np.clip((t1 - 0.25 - t) / 0.6, 0, 1), 1)   # the reference does this; off by default, so nothing changes before a crossing
mix = clean * g[:, None] + muff * ((1 - g) * mg)[:, None]
mix *= np.clip((dur - t) / 1.6, 0, 1)[:, None]              # fade out at the end
mix *= min(1.0, 0.97 / (np.abs(mix).max() + 1e-9))
w = wave.open(out_wav, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((mix * 32767).astype(np.int16).tobytes()); w.close()
# sound data for the ending: 70 bar heights per frame and two wave loops
mono = mix.mean(1); N = 2048; win = np.blackman(N); idx = 40 * (8000 / 40) ** (np.arange(70) / 69) / (sr / N)
e0 = FR - 320; S = None; bars = []; wav = []
for f in range(e0, FR + 1):
    e = int(f / 60 * sr); x = mono[max(0, e - N):e]; x = np.r_[np.zeros(N - len(x)), x]
    mag = np.abs(np.fft.rfft(x * win)) / N; S = mag if S is None else 0.3 * S + 0.7 * mag
    db = np.interp(idx, np.arange(len(S)), 20 * np.log10(S + 1e-9))
    bars.append([int(v) for v in np.clip(20 + 167 * (db + 71) / 62, 20, 187)])
    row = []
    for back in (0, 4096):
        seg = mono[max(0, e - back - 8192):max(0, e - back)]; seg = np.r_[np.zeros(8192 - len(seg)), seg]
        v = seg.reshape(128, 64).mean(1); v = np.convolve(np.r_[v[-2:], v, v[:2]], np.ones(5) / 5, 'valid'); row.append([round(float(q), 3) for q in v])
    wav.append(row)
open(out_js, 'w').write('// sound data of the current song for the ending (written by tools/make_sound.py)\nwindow.SONG=' + json.dumps({'endStart': e0, 'bars': bars, 'wave': wav}, separators=(',', ':')) + ';\n')
print('sound ok', round(dur, 2), 's  trapped/full level', round(rms(muff) / rms(clean), 2))
