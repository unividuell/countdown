import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
// Bundles the viewer into one offline page, with the vite and three of webapp-vue (run `pnpm install` there first).
// usage: node build.mjs
const here = import.meta.dirname, app = fs.realpathSync(here + '/../../../webapp-vue')
const { build } = await import(pathToFileURL(app + '/node_modules/vite/dist/node/index.js'))
const three = fs.realpathSync(app + '/node_modules/three')
const clip = { name: 'clip', resolveId: (id) => (id === 'virtual:clip' ? '\0clip' : null), load: (id) => (id === '\0clip' ? `export default "${fs.readFileSync(here + '/clip.f32').toString('base64')}"` : null) }
const r = await build({ root: here, configFile: false, plugins: [clip], logLevel: 'warn', resolve: { alias: [{ find: /^three$/, replacement: three + '/build/three.module.js' }, { find: /^three\/examples/, replacement: three + '/examples' }] },
  build: { write: false, lib: { entry: here + '/main.js', formats: ['es'] }, minify: true, chunkSizeWarningLimit: 5000 } })
const js = r[0].output[0].code.replaceAll('</script', '<\\/script')
fs.writeFileSync(here + '/../trophy-3d.html', fs.readFileSync(here + '/shell.html', 'utf8').replace('/*JS*/', () => js))
