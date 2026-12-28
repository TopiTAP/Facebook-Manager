const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { spawnSync } = require('node:child_process')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'Manager QA 漢 '))
try {
  const child = spawnSync(require('electron'), [path.join(__dirname, 'electron-smoke.cjs')], {
    env: { ...process.env, MANAGER_SMOKE_DIR: dir, ELECTRON_RENDERER_URL: '' },
    encoding: 'utf8',
    timeout: 85000
  })
  if (child.stdout) console.log(child.stdout.trim())
  if (child.stderr) console.error(child.stderr.trim())
  if (child.error) throw child.error
  if (child.status !== 0 || !child.stdout.includes('PASS 10 screens'))
    throw new Error('UI verification failed')
} finally {
  fs.rmSync(dir, { force: true, recursive: true, maxRetries: 5 })
}
