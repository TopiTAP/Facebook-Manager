// Run after build:win on a disposable Windows x64 checkout. Never execute the installer.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const asar = require('@electron/asar')
const manifest = require('../package.json')
const root = path.resolve(__dirname, '..')
assert.equal(process.platform, 'win32')
assert.equal(process.arch, 'x64')
const unpacked = path.join(root, 'dist/win-unpacked')
const resources = path.join(unpacked, 'resources')
const installer = path.join(root, 'dist', `${manifest.name}-${manifest.version}-setup.exe`)
const archive = path.join(resources, 'app.asar')
const digest = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex')
function files(dir) {
  return fs
    .readdirSync(dir, { recursive: true })
    .filter((name) => fs.lstatSync(path.join(dir, name)).isFile())
    .map((name) => name.split(path.sep).join('/'))
    .sort()
}

const entries = asar
  .listPackage(archive)
  .map((name) => name.replaceAll('\\', '/').replace(/^\//, ''))
const packed = entries.filter((name) => !asar.statFile(archive, path.normalize(name)).files)
const outputs = files(path.join(root, 'out')).map((name) => 'out/' + name)
for (const name of ['out/main/index.js', 'out/preload/index.js', 'out/renderer/index.html'])
  assert.ok(outputs.includes(name), `Build missing ${name}`)
for (const ext of ['js', 'css', 'png'])
  assert.ok(
    outputs.some((name) => name.startsWith('out/renderer/assets/') && name.endsWith('.' + ext))
  )
assert.deepEqual(
  packed.filter((name) => !name.startsWith('node_modules/')).sort(),
  [...outputs, 'package.json', 'resources/icon.png'].sort()
)
for (const name of [...outputs, 'resources/icon.png']) {
  assert.ok(
    asar.extractFile(archive, path.normalize(name)).equals(fs.readFileSync(path.join(root, name))),
    `Stale ${name}`
  )
}
const app = JSON.parse(asar.extractFile(archive, 'package.json'))
for (const key of ['name', 'version', 'main', 'dependencies'])
  assert.deepEqual(app[key], manifest[key])
assert.deepEqual(
  packed
    .filter((name) => name.startsWith('node_modules/') && name.endsWith('/package.json'))
    .sort(),
  Object.keys(manifest.dependencies)
    .map((name) => `node_modules/${name}/package.json`)
    .sort()
)
assert.deepEqual(files(resources), [
  'app.asar',
  'app.asar.unpacked/resources/icon.png',
  'elevate.exe'
])
const contents = fs.readFileSync(archive)
for (const value of [
  root,
  root.replaceAll('\\', '/'),
  root.replaceAll('\\', '\\\\'),
  'PRIVATE_PACKAGE_FIXTURE'
])
  assert.ok(
    !contents.includes(value),
    'Build path or private fixture reached the application archive'
  )
console.log(`PASS ${outputs.length} production files, icon, metadata and runtime packages`)

// electron-winstaller ships 7-Zip in the locked Windows builder toolchain.
const tool = path.join(root, 'node_modules/electron-winstaller/vendor/7z-x64.exe')
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'Manager installer QA '))
try {
  execFileSync(tool, ['e', '-y', installer, '$PLUGINSDIR\\app-64.7z', `-o${scratch}`])
  const payload = path.join(scratch, 'payload')
  execFileSync(tool, ['x', '-y', path.join(scratch, 'app-64.7z'), `-o${payload}`])
  const names = files(unpacked)
  assert.ok(names.includes(`${manifest.name}.exe`))
  assert.deepEqual(files(payload), names)
  for (const name of names) {
    assert.equal(digest(path.join(unpacked, name)), digest(path.join(payload, name)), name)
  }
  console.log(`PASS ${names.length} Windows payload files match win-unpacked`)
  console.log(`${digest(installer)}  ${path.basename(installer)}`)
} finally {
  fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 4 })
}
