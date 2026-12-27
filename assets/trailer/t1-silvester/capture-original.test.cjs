// The full-page capture of the original is kept like its clips: never overwritten without --force.
const { test } = require('node:test')
const assert = require('node:assert')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync } = require('node:fs')
const { spawnSync } = require('node:child_process')
const { tmpdir } = require('node:os')

test('an existing full-page capture blocks a run without --force', () => {
  const cwd = mkdtempSync(`${tmpdir()}/orig-`)
  mkdirSync(`${cwd}/shots`)
  writeFileSync(`${cwd}/shots/orig-full.png`, 'kept')
  const run = spawnSync('node', [`${__dirname}/capture-original.mjs`], {
    cwd, env: { ...process.env, CLIPS_DIR: `${cwd}/clips`, SCALE: '1' }, timeout: 6000,
  })
  assert.equal(run.status, 1)
  assert.match(run.stderr.toString(), /--force/)
  assert.equal(readFileSync(`${cwd}/shots/orig-full.png`, 'utf8'), 'kept')
})
