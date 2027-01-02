# Builds the cut-plan page: inlines the waveform peaks into the template.
#   python3 build.py   (run from this folder; publish index.html + the two mp3s)
data = open('peaks.json').read()
open('index.html', 'w').write(open('template.html').read().replace('__DATA__', data))
