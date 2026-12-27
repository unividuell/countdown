# Each poster's shape (height / width) and where its white name band sits, as a fraction of its
# height (null for raster posters). Rows averaged across the width: the band is the brightest
# stretch, far above the blue around it. A script, not JSON: comp.html runs from file://.
#   cd t1-silvester && python3 poster-focus.py > shots/posters.js
import glob, json, re, subprocess

focus = {}
for path in sorted(glob.glob('shots/poster*-*.png')):
    w, h = map(int, subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path],
                                   capture_output=True, check=True, text=True).stdout.split(','))
    rows = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vf', 'scale=1:ih/8,format=gray', '-f', 'rawvideo', '-'],
                          capture_output=True, check=True).stdout
    best = max(range(len(rows)), key=lambda i: sum(rows[max(0, i - 4):i + 5]))
    window = rows[max(0, best - 4):best + 5]
    # Raster posters are half white everywhere: no stretch stands out.
    band = sum(window) / len(window) > 1.6 * (sum(rows) / len(rows))
    focus[re.search(r'shots/(poster2?-.+)\.png', path)[1]] = {'aspect': round(h / w, 3), 'band': round(best / len(rows), 3) if band else None}
print('window.POSTERS = ' + json.dumps(focus, indent=1))
