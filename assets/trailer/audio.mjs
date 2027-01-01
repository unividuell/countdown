// The audio half of the ffmpeg call: inputs from index 1 on (0 is the piped video), filter, map.
//
//   music   ────────╮ volume: 1 ─╲___ level ___╱─ 1        (one dip per overlay that ducks)
//   overlay ─ trim ─ delay ─────────── amix ──▶ [a]
//
// spec = { music, gain?, overlays?: [{ src, at, from?, gain?, duck?: { level, down, up, until } }] },
// seconds; gain in dB: the music's for a track mastered too hot, an overlay's for a quiet recording
// laid over a mastered track.
// The music dips from `at - down` to `at`, holds `level`, and climbs back from `until - up` to `until`.

export function audioArgs({ music, gain, overlays = [] }) {
  const level = gain ? `volume=${gain}dB` : null
  if (overlays.length === 0) return level ? ['-i', music, '-filter_complex', `[1:a]${level}[a]`, '-map', '[a]'] : ['-i', music, '-map', '1:a']

  const inputs = ['-i', music, ...overlays.flatMap((o) => ['-i', o.src])]

  const ducks = overlays.filter((o) => o.duck).map(({ at, duck: { level: l, down, up, until } }) => {
    const r = (v) => +v.toFixed(3)
    const [a, b, c] = [r(at - down), r(at), r(until - up)]
    return `volume='if(lt(t,${a}),1,if(lt(t,${b}),1-${r(1 - l)}*(t-${a})/${r(down)},` +
      `if(lt(t,${c}),${l},if(lt(t,${until}),${l}+${r(1 - l)}*(t-${c})/${r(up)},1))))':eval=frame`
  })
  const chain = [level, ...ducks].filter(Boolean)
  const chains = [`[1:a]${chain.length ? chain.join(',') : 'anull'}[m]`]

  overlays.forEach((o, i) => {
    const ms = Math.round(o.at * 1000)
    chains.push(`[${i + 2}:a]atrim=start=${o.from ?? 0},asetpts=PTS-STARTPTS,aformat=channel_layouts=stereo,${o.gain ? `volume=${o.gain}dB,` : ''}adelay=${ms}:all=1[o${i}]`)
  })
  const mix = `[m]${overlays.map((_, i) => `[o${i}]`).join('')}amix=inputs=${overlays.length + 1}:normalize=0:duration=first[a]`

  return [...inputs, '-filter_complex', [...chains, mix].join(';'), '-map', '[a]']
}
