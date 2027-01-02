# Loudness per second, tempo and beat phase of an audio file.
#   python3 analyze.py t1-silvester/music/nature-report-146972.mp3
import numpy as np, subprocess, sys
sr = 11025
pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '1', '-ar', str(sr), '-f', 's16le', '-'], capture_output=True, check=True).stdout
x = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768
n = len(x) // sr
rms = np.sqrt((x[:n*sr].reshape(n, sr) ** 2).mean(axis=1))
print('rms per second (x100):')
for i in range(0, n, 10):
    print(f'{i:4d}', ' '.join(f'{int(v*100):3d}' for v in rms[i:i+10]))

hop = 64; fps = sr / hop
frames = len(x) // hop
e = np.log1p(100 * np.sqrt((x[:frames*hop].reshape(frames, hop) ** 2).mean(axis=1)))
o = np.maximum(0, np.diff(e)); o -= o.mean()
ac = np.correlate(o, o, 'full')[len(o)-1:]
lo, hi = int(fps*60/200), int(fps*60/70)
lag = lo + np.argmax(ac[lo:hi])
print('tempo candidates:', [round(60*fps/(lo+i), 1) for i in np.argsort(ac[lo:hi])[::-1][:6]])
