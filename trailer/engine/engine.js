// Trailer engine: renders one frame of an edit list onto a 1080x1920 stage.
// A classic script, not a module: comp.html is opened over file://, where module imports are blocked.
//
//   comp.html ── Trailer.start({ fps, end, music, clips, timeline }) ──▶ window.renderFrame(n)
//                                                                       window.totalFrames
//   render.mjs ── screenshots renderFrame(0 … totalFrames-1) into ffmpeg
;(() => {
  // Camera: (cx, cy) = centre in image fractions, w = fraction of the image width that fills
  // the frame, rot in degrees. 9:16 frame, so the visible height is w * 16/9 image widths.
  const cam = (cx, cy, w, rot = 0) => ({ cx, cy, w, rot })
  const lerp = (a, b, p) => a + (b - a) * p
  const clamp01 = (v) => Math.min(1, Math.max(0, v))

  const LAYERS = `
    <div class="layer" id="fill"><img id="imgC" /></div>
    <div class="layer" id="sharp"><img id="imgA" /></div>
    <div class="layer" id="soft"><img id="imgB" /></div>
    <div class="layer" id="grade"></div>
    <div class="layer" id="card"></div>
    <div class="layer" id="term"></div>
    <div class="layer" id="caption"></div>
    <div class="layer" id="white"></div>
    <div class="layer" id="black"></div>`

  const $ = (id) => document.getElementById(id)
  const images = new Map()

  async function load(src) {
    if (!images.has(src)) {
      const img = new Image()
      img.src = src
      await img.decode()
      images.set(src, img)
      // Oldest out: a clip is hundreds of large frames.
      if (images.size > 6) images.delete(images.keys().next().value)
    }
    return images.get(src)
  }

  const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

  function place(el, img, c) {
    const s = 1080 / (c.w * img.naturalWidth)
    el.style.transform =
      `translate(540px, 960px) rotate(${c.rot}deg) scale(${s}) ` +
      `translate(${-c.cx * img.naturalWidth}px, ${-c.cy * img.naturalHeight}px)`
  }

  /**
   * cfg.timeline: shots, each running from `t` (seconds) to the next one's. A shot is a card
   * (`card`: html, or (secondsIn) => html), a still (`src`) or a `clip` played from frame `from`
   * at `rate` clip frames per video frame, a `placeholder` (name of what is still missing) or a
   * `terminal` (lines for terminalState, needs terminal.js). cfg.clips: frame count per folder under
   * clips/. A shot's `grade: 'sepia'` tints picture and card, for the farewell. `dissolve: s` fades
   * a preceding terminal out over the shot's first s seconds, `holes` keep it in circles longer, closing with a flip; `ease: 'in' | 'out'` shapes the cams. cfg.music: track path or { music, overlays } (audio.mjs). cfg.theme: 'dark' (default) or 'light' — stage, cards, captions and fades follow it.
   */
  function start({ fps = 30, end, music, clips = {}, timeline, theme = 'dark' }) {
    // comp.html calls this from its head, before the parser has opened a body.
    const body = document.body ?? document.documentElement.appendChild(document.createElement('body'))
    body.insertAdjacentHTML('afterbegin', `<div id="stage" data-theme="${theme}">${LAYERS}</div>`)

    // Frame-exact shot borders, so a cut never falls between two frames.
    const frameOf = (seconds) => Math.round(seconds * fps)
    timeline.forEach((shot, i) => {
      shot.first = frameOf(shot.t)
      shot.last = frameOf(timeline[i + 1]?.t ?? end)
    })

    window.timeline = timeline
    // A track path, or an audio edit list for audio.mjs: { music, overlays }.
    window.AUDIO = typeof music === 'string' ? { music } : music
    window.totalFrames = frameOf(end)

    // A terminal shot's lines `seconds` in, into #term.
    const drawTerm = (lines, seconds) => {
      // Columns from the font's real character width, so apt's bar spans the whole line; rows from
      // the height, so the terminal fills the frame before it scrolls.
      const term = $('term')
      if (!term.dataset.cols) {
        const probe = document.createElement('span')
        probe.textContent = '0'.repeat(100)
        probe.style.whiteSpace = 'pre'
        term.append(probe)
        const inner = term.clientWidth - parseFloat(getComputedStyle(term).paddingLeft) * 2
        term.dataset.cols = Math.floor(inner / (probe.getBoundingClientRect().width / 100))
        probe.remove()
        const style = getComputedStyle(term)
        const high = term.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
        term.dataset.rows = Math.floor(high / parseFloat(style.lineHeight))
      }
      const { rows, cursor } = window.terminalState(lines, seconds, { cols: +term.dataset.cols, maxLines: +term.dataset.rows })
      term.innerHTML = rows
        .map((r, i) => `<div class="${r.startsWith('$ ') ? 'cmd' : 'log'}">${escapeHtml(r).replace('✔', '<span class="ok">✔</span>').replace(/^([\w-]+ +\|)/, '<span class="svc">$1</span>').replace(/^(Progress: \[[ \d]{3}%\])/, '<span class="apt">$1</span>')}${cursor && i === rows.length - 1 ? '▍' : ''}</div>`)
        .join('')
    }

    // The holes of frame n of a shot: one list for all, or one per frame (the last one holding).
    const holesAt = (at, n) => (Array.isArray(at[0]?.[0]) ? at[Math.min(at.length - 1, n)] : at)

    window.renderFrame = async (frame) => {
      const shot = timeline.findLast((s) => frame >= s.first) ?? timeline[0]
      const p = clamp01((frame - shot.first) / (shot.last - shot.first))
      const secondsIn = (frame - shot.first) / fps
      const secondsLeft = (shot.last - frame) / fps

      const isTerm = shot.terminal !== undefined
      const isCard = shot.card !== undefined || shot.placeholder !== undefined
      $('card').style.display = isCard ? 'flex' : 'none'
      $('term').style.display = isTerm ? 'block' : 'none'
      $('soft').style.display = shot.dof ? 'block' : 'none'
      $('stage').dataset.grade = shot.grade ?? ''
      $('fill').style.display = isCard || isTerm ? 'none' : 'block'

      let view = cam(0.5, 0.5, 1)
      if (isTerm) {
        drawTerm(shot.terminal, secondsIn)
      } else if (isCard) {
        $('card').innerHTML = shot.placeholder !== undefined
          ? `<div class="placeholder">Platzhalter · ${escapeHtml(shot.placeholder)}</div>`
          : typeof shot.card === 'function' ? shot.card(secondsIn) : shot.card
        // A card breathes: it creeps towards the viewer while it stands.
        const [from, to] = shot.scale ?? [1, 1.05]
        $('card').style.transform = `scale(${lerp(from, to, p)})`
      } else {
        // Video frame -> clip frame, clamped to the clip's last one.
        const k = Math.min(clips[shot.clip] - 1, Math.round(shot.from + (frame - shot.first) * (shot.rate ?? 1)))
        const src = shot.clip ? `clips/${shot.clip}/${String(k).padStart(4, '0')}.jpg` : shot.src
        const img = await load(src)
        const q = shot.ease === 'in' ? p * p * p : shot.ease === 'out' ? 1 - (1 - p) ** 3 : p
        // cams: [from, to] across the shot, or (clip frame) => cam for a clip.
        const [from, to] = typeof shot.cams === 'function' ? [shot.cams(k), shot.cams(k)] : shot.cams
        const c = {
          cx: lerp(from.cx, to.cx, q),
          cy: lerp(from.cy, to.cy, q),
          // Zoom interpolates in log space, so a push-in keeps a steady pace.
          w: Math.exp(lerp(Math.log(from.w), Math.log(to.w), q)),
          rot: lerp(from.rot, to.rot, q),
        }
        view = c
        for (const id of ['imgA', 'imgB', 'imgC']) {
          const el = $(id)
          if (el.dataset.src !== src) { el.src = src; el.dataset.src = src; await el.decode() }
          // The fill copy is blown up around the same centre until it covers the frame.
          place(el, img, id === 'imgC' ? { ...c, w: c.w / 2.4 } : c)
        }
      }

      // A dissolve out of a terminal: the previous shot's terminal runs on over the picture, fading.
      // With holes it stays inside them, as if seen through the picture, until they close:
      //   holes: { at: [[x, y, r], …] (x, y of the frame, r of its width), flip: s }
      // `at` may also hold one such list per frame of the shot, for holes moving with a camera.
      // They close like the second half of a flip-dot turn (FLIP_MS 170, ease-in-out): from s on,
      // the picture opens in each hole from its edge, scaleY 0.12 → 1, the terminal left around it.
      //   ◯ → ⊖ → ⬭ → ●
      const prev = timeline[timeline.indexOf(shot) - 1]
      // Holes are given in the clip's frame; the cam moves them with the picture.
      const seen = ([x, y, r]) => [(x - view.cx) / view.w + 0.5, (y - view.cy) / view.w + 0.5, r / view.w]
      const outside = shot.dissolve ? 1 - clamp01(secondsIn / shot.dissolve) : 0
      const turn = shot.holes ? clamp01((secondsIn - shot.holes.flip) / 0.085) : 1
      const closing = secondsIn >= (shot.holes?.flip ?? Infinity) ? 0.12 + 0.88 * Math.sin((turn * Math.PI) / 2) : 0
      const holes = turn < 1 ? 1 : 0
      const through = prev?.terminal && !isTerm && Math.max(outside, holes) > 0
      if (through) {
        $('term').style.display = 'block'
        drawTerm(prev.terminal, (frame - prev.first) / fps)
      }
      const [w, h] = [$('stage').clientWidth, $('stage').clientHeight]
      $('term').style.maskImage = through && shot.holes
        ? [...holesAt(shot.holes.at, frame - shot.first).map(seen).flatMap(([x, y, r]) => [
          ...(closing ? [`radial-gradient(${r * w}px ${r * w * closing}px at ${x * w}px ${y * h}px, #000 calc(100% - 1.5px), transparent)`] : []),
          `radial-gradient(circle at ${x * w}px ${y * h}px, #000 ${r * w}px, transparent ${r * w + 1.5}px)`]),
        `linear-gradient(rgba(0,0,0,${outside}), rgba(0,0,0,${outside}))`].join(', ')
        : ''
      // Each opening ellipse cuts its hole (exclude: it lies inside the circle under it).
      $('term').style.maskComposite = through && shot.holes && closing
        ? [...holesAt(shot.holes.at, frame - shot.first).flatMap(() => ['exclude', 'add']), 'add'].join(', ')
        : ''
      $('term').style.opacity = through && !shot.holes ? outside : 1

      const cap = shot.caption && secondsIn < shot.captionUntil
      $('caption').textContent = cap ? shot.caption : ''
      if (cap) $('caption').style.opacity = Math.min(clamp01((secondsIn - 0.5) / 0.6), clamp01((shot.captionUntil - secondsIn) / 0.5))

      let black = 0
      if (shot.fadeIn) black = Math.max(black, 1 - clamp01(secondsIn / shot.fadeIn))
      if (shot.fadeOut) black = Math.max(black, 1 - clamp01(secondsLeft / shot.fadeOut))
      $('black').style.opacity = black
      $('white').style.opacity = shot.flash ? 1 - clamp01(secondsIn / shot.flash) : 0
    }
  }

  Object.assign(window, { cam, lerp, clamp01 })
  window.Trailer = { start }
})()
