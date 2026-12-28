const { app, BrowserWindow, dialog, session, ipcMain, Menu } = require('electron')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const base = path.resolve(__dirname, '..')
const root = process.env.MANAGER_SMOKE_DIR
assert.ok(
  root && path.isAbsolute(root) && path.basename(root).startsWith('Manager QA '),
  'Run npm run test:ui'
)
assert.equal(fs.readdirSync(root).length, 0)
// Set discovery roots inside Electron: Windows can repopulate ProgramFiles at process startup.
const minimal = process.platform === 'win32' && process.env.MANAGER_SMOKE_MINIMAL === '1'
if (minimal) {
  for (const key of ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA']) process.env[key] = root
  process.env.PATH = path.join(process.env.SystemRoot, 'System32')
}
app.setPath('userData', root)
app.setPath('sessionData', root)
app.setPath('logs', root)
app.disableHardwareAcceleration()
const stop = (e) => {
  console.error('FAILED:', e)
  app.exit(1)
}
process.on('uncaughtException', stop)
process.on('unhandledRejection', stop)
setTimeout(() => stop('timeout'), 70000)
dialog.showErrorBox = (title, msg) => stop([title, msg])
dialog.showMessageBox = async () => ({ response: 0 })
dialog.showMessageBoxSync = () => 0
const zip = path.join(root, 'planning.zip')
const csv = path.join(root, 'campaign.csv')
fs.writeFileSync(
  csv,
  'ID,PostType,PublishMode,TargetPageId,Caption\r\n1,text,draft,90123,"Two lines,\nاردو"'
)
dialog.showSaveDialog = async () => ({ canceled: false, filePath: zip })
dialog.showOpenDialog = async (_, opts) => {
  const ext = opts.filters?.[0]?.extensions[0]
  const selected = opts.properties.includes('openDirectory')
    ? root
    : ext === 'txt'
      ? path.join(root, 'captions.txt')
      : ext === 'csv'
        ? csv
        : zip
  return { canceled: false, filePaths: [selected] }
}
for (const n of ['maximize', 'show', 'focus']) BrowserWindow.prototype[n] = () => {}
// Capture the same callbacks passed to the native tray; do not automate the user's desktop.
let trayItems = []
const buildMenu = Menu.buildFromTemplate.bind(Menu)
Menu.buildFromTemplate = (items) => {
  if (items.some((item) => item.label === 'Open Facebook Manager')) trayItems = items
  return buildMenu(items)
}
const errors = []
app
  .whenReady()
  .then(() =>
    session.defaultSession.webRequest.onBeforeRequest(
      { urls: ['https://*/*', 'http://*/*'] },
      (_, done) => done({ cancel: true })
    )
  )
app.on('browser-window-created', (_, win) => {
  const web = win.webContents
  web.on('console-message', (details) => {
    if (details.level === 'error' || details.level === 3) errors.push(details.message.slice(0, 300))
  })
  web.on('did-fail-load', (_, errno, desc) => stop([errno, desc]))
  web.on('render-process-gone', (_, info) => stop(info))
  web.once('did-finish-load', async () => {
    const run = (s) => web.executeJavaScript(`(async()=>{${s}})()`)
    const data = await run('return window.api.getDataPath()')
    assert.ok(data.startsWith(root))
    console.log('Isolated workspace ready')
    const originalUrl = web.getURL()
    const navigationTimeout = setTimeout(
      () => stop(`Navigation check stalled at ${web.getURL()}`),
      5000
    )
    const blocked = new Promise((resolve) => {
      web.once('will-navigate', (event) => resolve(event.defaultPrevented))
    })
    await run(`window.location.assign('?navigation-test')`)
    assert.equal(await blocked, true)
    clearTimeout(navigationTimeout)
    assert.equal(web.getURL(), originalUrl)
    console.log('PASS navigation outside the exact app URL blocked')
    const browsers = await run('return (await window.api.getInstalledBrowsers()).map(b=>b.name)')
    console.log('Found', browsers)
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    await wait(2800)
    async function tab(n) {
      await run(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'${n}',ctrlKey:true}))`)
      await wait(220)
      let body = await run('return document.body.innerText')
      if (!body || errors.length) throw new Error(JSON.stringify(errors) || 'Empty body')
      return body
    }
    const click = async (label, selector = 'button') => {
      const clicked = await run(
        `const buttons=[...document.querySelectorAll(${JSON.stringify(selector)})].filter(n=>n.offsetHeight>0);
         const node=buttons.find(el=>el.innerText.trim().split('\\n')[0].toLowerCase()===${JSON.stringify(label.toLowerCase())});
         if(!node)return buttons.map(n=>n.innerText.trim()).filter(Boolean).slice(-28);
         if(node.disabled)return 'Disabled';
         node.click();return true`
      )
      assert.equal(clicked, true, `Could not click ${label}: ${JSON.stringify(clicked)}`)
      await wait(250)
    }
    const clickAndReload = async (label, selector) => {
      const onNavigate = (event) => {
        if (event.defaultPrevented) stop(`Navigation blocked after ${label}`)
      }
      web.on('will-navigate', onNavigate)
      const deadline = setTimeout(() => stop(`Renderer did not reload after ${label}`), 10000)
      try {
        const loaded = new Promise((resolve) => web.once('did-finish-load', resolve))
        await click(label, selector)
        await loaded
      } finally {
        clearTimeout(deadline)
        web.off('will-navigate', onNavigate)
      }
      assert.equal(web.getURL(), originalUrl)
      console.log(`PASS renderer reloaded after ${label}`)
      await wait(2800)
    }
    const input = async (selector, value) => {
      await run(
        `const el=[...document.querySelectorAll(${JSON.stringify(selector)})].find(n=>n.offsetHeight>0);if(!el)throw new Error('Visible input missing');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))`
      )
      await wait(80)
    }
    await tab(4)
    await input('input[aria-label="Profile name"]', 'QA local')
    await click('Add profile')
    assert.equal(await run('return (await window.api.getActiveProfile()).name'), 'QA local')
    await click('Use profile')
    await click('Rename')
    await input('input[aria-label="Profile name"]', 'Renamed workspace')
    await click('Save name')
    assert.equal(
      await run('return (await window.api.getActiveProfile()).name'),
      'Renamed workspace'
    )
    await run('window.confirm=()=>false')
    await click('Remove')
    await run('delete window.confirm')
    assert.equal(await run('return (await window.api.getProfiles()).length'), 2)
    await click('Use profile')
    assert.equal(await run('return (await window.api.getActiveProfile()).name'), 'QA local')
    await tab(6)
    await input('form input[maxlength="120"]', 'Sample Garden')
    await input(
      'form input[placeholder^="https://business"]',
      'https://business.facebook.com/latest/home?business_id=1'
    )
    await click('Add Page')
    assert.equal(await run('return (await window.api.getActiveProfile()).pages.length'), 0)
    await input('form input[placeholder^="https://business"]', '90123')
    await click('Add Page')
    assert.equal(await run('return (await window.api.getActiveProfile()).pages[0].pageId'), '90123')
    const bodies = []
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) bodies.push(await tab(n))
    assert.equal(new Set(bodies).size, 10)
    assert.ok(bodies[9].includes('Browser for external links'))
    const key = async (key, ctrlKey = false) => {
      await run(
        `document.activeElement.dispatchEvent(new KeyboardEvent('keydown',${JSON.stringify({ key, ctrlKey, bubbles: true, cancelable: true })}))`
      )
      await wait(150)
    }
    await key('F1')
    assert.equal(
      await run(`return document.querySelector('[role="dialog"]').ariaLabel`),
      'Keyboard Shortcuts'
    )
    await key('Escape')
    await key('k', true)
    assert.equal(await run('return document.activeElement.ariaLabel'), 'Search commands')
    await run(
      `document.querySelectorAll('[data-active]')[1].dispatchEvent(new MouseEvent('mousemove',{bubbles:true}))`
    )
    await wait(120)
    assert.match(
      await run(`return document.querySelector('[data-active="true"]').innerText`),
      /Auto-Pilot Channels/
    )
    await key('Enter')
    assert.match(await run('return document.body.innerText'), /No Monitored TikTok Channels Yet/i)
    await click('Add TikTok Channel')
    assert.equal(
      await run('return document.activeElement.ariaLabel'),
      'TikTok Username or Channel Link'
    )
    await key('Escape')
    assert.equal(await run(`return !!document.querySelector('[role="dialog"]')`), false)
    await key('t', true)
    assert.equal(await run('return document.documentElement.dataset.theme'), 'light')
    await key('t', true)
    assert.equal(await run('return document.documentElement.dataset.theme'), 'dark')
    await tab(0)
    console.log(
      'PASS shortcuts, command focus, pointer selection, Enter, channel cancellation and both themes'
    )
    if (minimal) {
      assert.deepEqual(browsers, [])
      assert.equal(await run('return window.api.getBestBrowser()'), null)
      assert.match(bodies[9], /Browser unavailable/)
      assert.match(bodies[9], /FFmpeg missing.*FFprobe missing.*yt-dlp missing/)
      // Only the local file check is exercised. Never launch the discovery fixture.
      const chrome = path.join(root, 'Google/Chrome/Application/chrome.exe')
      fs.mkdirSync(path.dirname(chrome), { recursive: true })
      fs.writeFileSync(chrome, 'MZ')
      await click('Rescan')
      assert.match(
        await run('return document.querySelector("footer").innerText'),
        /Browser: Google Chrome/
      )
      await input('select[aria-label="Browser"]', chrome)
      await click('Save Changes')
      fs.unlinkSync(chrome)
      await click('Rescan')
      assert.equal(await run('return (await window.api.getSettings()).browserPath'), chrome)
      assert.equal(await run('return window.api.getBestBrowser()'), null)
      assert.match(await run('return document.body.innerText'), /Browser unavailable/)
      assert.match(
        await run('return document.querySelector("footer").innerText'),
        /Browser: Unavailable/
      )
      await input('select[aria-label="Browser"]', '')
      await click('Save Changes')
      assert.equal(await run('return (await window.api.getSettings()).browserPath'), '')
      console.log('PASS no browser or optional media tools')
    }
    if (browsers.length > 1) {
      const selected = await run(
        'return (await window.api.getInstalledBrowsers())[1].executablePath'
      )
      await input('select[aria-label="Browser"]', selected)
      assert.equal(await run('return (await window.api.getBestBrowser()).name'), browsers[0])
      assert.ok(
        (await run('return document.querySelector("footer").innerText')).includes(browsers[0])
      )
      await click('Save Changes')
      assert.equal(await run('return (await window.api.getBestBrowser()).name'), browsers[1])
      assert.ok(
        (await run('return document.querySelector("footer").innerText')).includes(browsers[1])
      )
    }
    const savedBrowser = await run('return (await window.api.getSettings()).browserPath')
    await click('Rescan')
    await click('🔔 Alerts & Logs')
    await run(
      `const weekly=[...document.querySelectorAll('label')].find(n=>n.innerText.trim()==='Weekly report');weekly.querySelector('input').click()`
    )
    await wait(100)
    await input('select[aria-label="Weekly report day"]', '3')
    await tab(5)
    assert.ok((await tab(0)).includes('Unsaved preferences'))
    const replace = fs.renameSync
    try {
      fs.renameSync = (from, to) => {
        if (to === path.join(data, 'store.json')) throw new Error('Simulated replacement failure')
        return replace(from, to)
      }
      await click('Save Changes')
      assert.equal(
        await run('return (await window.api.getSettings()).discordWeeklyReportEnabled'),
        false
      )
      assert.ok(await run(`return document.body.innerText.includes('Unsaved preferences')`))
      assert.equal(
        await run(`return document.querySelector('select[aria-label="Weekly report day"]').value`),
        '3'
      )
    } finally {
      fs.renameSync = replace
    }
    await click('Save Changes')
    const prefs = await run('return window.api.getSettings()')
    assert.equal(prefs.discordWeeklyReportEnabled, true)
    assert.equal(prefs.discordWeeklyReportDay, 3)
    assert.equal(prefs.browserPath, savedBrowser)
    await click('Queue & media')
    await tab(1)
    await click('Quick Composer')
    await click('Text Post')
    await input('select:has(option[value="page_90123"])', 'page_90123')
    await input('textarea[placeholder="Write post caption..."]', 'Manual fixture')
    for (const name of ['Reels', 'Videos', 'Images']) {
      await run(
        `const b=[...document.querySelectorAll('button')].find(b=>b.offsetHeight && b.innerText.includes('${name} Dispatcher')); b.click()`
      )
      await wait(150)
      assert.match(await run('return document.body.innerText'), /Multi-Page Dispatcher/i)
    }
    await click('Quick Composer')
    assert.equal(
      await run(
        `return document.querySelector('textarea[placeholder="Write post caption..."]').value`
      ),
      'Manual fixture'
    )
    await click('Add local draft to queue')
    assert.equal(await run('return (await window.api.getQueue())[0]?.caption'), 'Manual fixture')
    assert.match(await run('return document.body.innerText'), /0 pending/)
    await run(`document.querySelector('button[title="Edit post captions & tags"]').click()`)
    await wait(200)
    await input('select:has(option[value="now"]):has(option[value="draft"])', 'now')
    await click('Save Changes')
    assert.equal(await run('return (await window.api.getQueue())[0].publishMode'), 'now')
    assert.equal(await run('return window.api.startQueue()'), false)
    await run('return window.api.clearQueue()')
    const beforeExample = fs.readFileSync(csv)
    fs.copyFileSync(path.join(base, 'examples/campaign.csv'), csv)
    await tab(7)
    await click('Import CSV')
    await click('Queue (2)')
    await wait(550)
    const drafts = await run('return window.api.getQueue()')
    assert.deepEqual(
      drafts.map((d) => [d.publishMode, d.targetPageName]),
      [
        ['draft', 'Sample Garden'],
        ['draft', 'Sample Garden']
      ]
    )
    assert.match(drafts[1].caption, /\nWhat are you growing/)
    assert.ok(
      await run(
        `return [...document.querySelectorAll('button')].some(b=>b.offsetHeight>0 && b.innerText.trim()==='Start Queue Automation' && b.disabled)`
      )
    )
    await click('Clear Queue')
    assert.equal(await run('return document.activeElement.innerText.trim()'), 'Keep Queue')
    assert.match(
      await run(`return document.querySelector('[role="dialog"]').innerText`),
      /2 local drafts/
    )
    await key('Escape')
    assert.equal(await run('return (await window.api.getQueue()).length'), 2)
    await run('return window.api.clearQueue()')
    fs.writeFileSync(csv, beforeExample)
    console.log('PASS preference save failure, retry and README practice campaign')
    await tab(7)
    await click('Import CSV')
    await click('Queue (1)')
    await wait(550)
    assert.equal(await run('return (await window.api.getQueue())[0]?.caption'), 'Two lines,\nاردو')
    await run('return window.api.clearQueue()')
    const moment = '2099-09-13T21:19:45.678+05:30'
    fs.writeFileSync(
      csv,
      'ID,PostType,PublishMode,TargetPageId,TargetPageName,Caption,ScheduleDateTime\r\n2,text,schedule,90123,Old name,Timing,' +
        moment
    )
    const exportPath = path.join(root, 'scheduled.csv')
    const originalSave = dialog.showSaveDialog
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: exportPath })
    await tab(7)
    await click('Import CSV')
    const target = 'select[aria-label="Target Page, row 1"]'
    assert.equal(await run(`return document.querySelector('${target}').value`), '')
    await click('Queue (1)')
    assert.equal(await run('return (await window.api.getQueue()).length'), 0)
    await input(target, '90123')
    const picker = dialog.showOpenDialog
    dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] })
    await run('window.confirm=()=>true')
    await click('Import CSV')
    dialog.showOpenDialog = picker
    await run('delete window.confirm')
    await click('Export CSV')
    assert.ok(fs.readFileSync(exportPath, 'utf8').includes(moment))
    dialog.showSaveDialog = originalSave
    let prompts = 0
    dialog.showMessageBox = async () => {
      prompts++
      await wait(150)
      return { response: 0 }
    }
    try {
      fs.renameSync = (from, to) => {
        if (to === path.join(data, 'store.json')) throw new Error('Simulated replacement failure')
        return replace(from, to)
      }
      await click('Queue & Review Start')
      assert.equal(prompts, 0)
      assert.equal(await run('return (await window.api.getQueue()).length'), 0)
      assert.equal(await run(`return document.querySelector('${target}').value`), '90123')
    } finally {
      fs.renameSync = replace
    }
    await run(
      `const b=[...document.querySelectorAll('button')].find(n=>n.innerText.trim().toLowerCase()==='queue & review start'); b.click(); b.click()`
    )
    await wait(1050)
    assert.equal(prompts, 1)
    assert.equal(await run('return (await window.api.getQueue()).length'), 1)
    assert.equal(await run('return (await window.api.getQueueStatus()).isRunning'), false)
    await run(`document.querySelector('button[title="Edit post captions & tags"]').click()`)
    await wait(200)
    await click('Save Changes')
    assert.equal(
      await run('return (await window.api.getQueue())[0].scheduledTime'),
      new Date(moment).toISOString()
    )
    // Only a far-future fixture can be approved. No Page is connected.
    assert.deepEqual(await run('return window.api.connectedPages()'), [])
    const tray = async (label) => {
      const item = trayItems.find((candidate) => candidate.label === label)
      assert.ok(item && item.enabled !== false, `Missing tray action: ${label}`)
      item.click()
      await wait(250)
    }
    let runs = 0
    dialog.showMessageBox = async (_, options) => {
      assert.equal(options.title, 'Confirm Facebook publishing')
      assert.match(options.detail, /2099/)
      runs++
      return { response: 1 }
    }
    await click('Start Queue Automation')
    assert.equal(await run('return (await window.api.getQueueStatus()).isResting'), true)
    await tray('Pause Queue Automation')
    const reloaded = new Promise((resolve) => web.once('did-finish-load', resolve))
    web.reload()
    await reloaded
    await wait(2800)
    assert.match(await tab(8), /Resume Queue/i)
    assert.equal(await run('return (await window.api.getQueueStatus()).isPaused'), true)
    assert.equal(await run('return (await window.api.getSettings()).browserPath'), savedBrowser)
    assert.equal(await run('return (await window.api.getActiveProfile()).name'), 'QA local')
    await click('Resume Queue')
    await tab(9)
    assert.match(await tab(8), /Pause Queue/i)
    await tray('Stop Queue Automation')
    assert.equal(await run('return (await window.api.getQueueStatus()).isRunning'), false)
    await tray('Start Queue Automation')
    await click('Pause Queue')
    await tray('Resume Queue Automation')
    await click('Emergency Stop')
    assert.equal(await run('return (await window.api.getQueueStatus()).isRunning'), false)
    assert.equal(await run('return (await window.api.getQueue())[0].status'), 'idle')
    assert.equal(runs, 2)
    dialog.showMessageBox = async () => ({ response: 0 })
    console.log(
      'PASS future run, tray callbacks, paused reload, navigation, resume and emergency stop'
    )
    await run('return window.api.clearQueue()')
    console.log(
      'PASS preference edits, draft totals, stale Page correction, CSV cancel, save retry, exact schedule and single confirmation'
    )
    const media = path.join(root, 'clip 01.mp4')
    const bytes = Buffer.alloc(2048)
    bytes.write('\x00\x00\x00\x18ftypisom')
    fs.writeFileSync(media, bytes)
    fs.writeFileSync(path.join(root, 'bad.mp4'), 'short')
    fs.writeFileSync(path.join(root, 'captions.txt'), 'Example title')
    const batch = await run(
      `const id=(await window.api.getActiveProfile()).id;await window.api.updatePage(id,'page_90123',{videoFolder:${JSON.stringify(root)}});const rows=await window.api.generateMultiPageBatch({pageIds:['page_90123'],postType:'reel',publishMode:'schedule',intervalHours:1});await window.api.addToQueue(rows);return rows`
    )
    assert.equal(batch.length, 1)
    assert.equal(batch[0].caption, 'Example title')
    assert.ok(Date.parse(batch[0].scheduledTime) > Date.now())
    assert.equal(batch[0].videoPath, media)
    const preview = 'media-stream://file?path=' + encodeURIComponent(media)
    const response = await session.defaultSession.fetch(preview, {
      headers: { Range: 'bytes=4-7' }
    })
    assert.equal(response.status, 206)
    assert.equal(response.headers.get('content-range'), 'bytes 4-7/2048')
    assert.equal(await response.text(), 'ftyp')
    for (const range of ['bytes=-4', 'bytes=2044-', 'bytes=2044-9999']) {
      const part = await session.defaultSession.fetch(preview, { headers: { Range: range } })
      assert.equal(part.status, 206)
      assert.equal((await part.arrayBuffer()).byteLength, 4)
    }
    assert.equal(
      (await session.defaultSession.fetch(preview, { headers: { Range: 'bytes=2048-' } })).status,
      416
    )
    assert.equal(
      (await (await session.defaultSession.fetch(preview)).arrayBuffer()).byteLength,
      2048
    )
    fs.unlinkSync(media)
    assert.equal((await session.defaultSession.fetch(preview)).status, 404)
    await run('return window.api.clearQueue()')
    assert.equal((await session.defaultSession.fetch(preview)).status, 403)
    fs.copyFileSync(path.join(base, 'resources/icon.png'), path.join(root, 'example.png'))
    fs.writeFileSync(media, bytes)
    await tab(7)
    await click('Reel folder')
    await input('select[aria-label="Video type"]', 'video')
    await click('Image folder')
    await click('Text file')
    await input('select:has(option[value="90123"])', '90123')
    await click('Set Page')
    await click('Queue (3)')
    await wait(550)
    assert.deepEqual(
      await run(
        'return (await window.api.getQueue()).map(r=>[r.postType,r.publishMode,r.targetPageId])'
      ),
      ['video', 'image', 'text'].map((type) => [type, 'draft', '90123'])
    )
    await run('return window.api.clearQueue()')
    await tab(0)
    await run(`document.querySelector('fieldset input[type=checkbox]').click()`)
    await click('Save Changes')
    assert.ok(await run('return (await window.api.getSettings()).autoWatchFoldersEnabled'))
    const dropped = path.join(root, 'fresh.webm')
    const encode = spawnSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-nostdin',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=160x90:rate=10',
        '-t',
        '2',
        '-an',
        '-c:v',
        'libvpx',
        '-f',
        'webm',
        'pipe:1'
      ],
      { windowsHide: true, timeout: 10000 }
    )
    if (encode.error?.code === 'ENOENT') fs.writeFileSync(path.join(root, 'fresh.mp4'), bytes)
    else {
      assert.equal(encode.status, 0, encode.stderr?.toString())
      fs.writeFileSync(dropped, encode.stdout.subarray(0, 600))
      await wait(350)
      fs.appendFileSync(dropped, encode.stdout.subarray(600))
    }
    await wait(3600)
    const watched = await run('return window.api.getQueue()')
    assert.equal(watched.length, 1)
    assert.equal(watched[0].publishMode, 'draft')
    await click('Uncheck all folders')
    await click('Save Changes')
    assert.equal(
      await run('return (await window.api.getSettings()).autoWatchFoldersEnabled'),
      false
    )
    if (encode.status === 0) {
      assert.equal(watched[0].videoPath, dropped)
      await tab(8)
      await run(`document.querySelector('button[title="Preview video and metadata"]').click()`)
      await wait(500)
      const playback = await run(
        `const video=document.querySelector('video');video.muted=true;await video.play();return [video.videoWidth,video.videoHeight]`
      )
      assert.deepEqual(playback, [160, 90])
      await run(`const v=document.querySelector('video');v.pause();v.currentTime=1`)
      await wait(400)
      assert.equal(
        await run(
          `const v=document.querySelector('video');return !v.seeking && Math.abs(v.currentTime-1)<0.1`
        ),
        true
      )
      await run(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`)
      await wait(150)
      assert.equal(await run(`return !!document.querySelector('video')`), false)
      await run(`document.querySelector('button[title="Preview video and metadata"]').click()`)
      await wait(500)
      assert.equal(await run(`return document.querySelector('video').videoWidth`), 160)
      await run(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`)
      console.log('PASS real WebM playback, seek, close and reopen through the queue preview')
    } else console.log('SKIP real playback: FFmpeg missing')
    await run('return window.api.clearQueue()')
    console.log('PASS image, text and video campaigns, folder watching and stop')
    // Exercise the real renderer and preload against a controlled offline provider.
    ipcMain.removeHandler('downloader:download-batch-advanced')
    ipcMain.removeHandler('downloader:cancel')
    let cancel,
      attempt = 0
    ipcMain.handle('downloader:download-batch-advanced', async (event, req) => {
      const row = {
        id: req.itemIds[0],
        url: req.urls[0],
        resolution: req.resolution,
        progress: 15,
        status: 'downloading'
      }
      event.sender.send('downloader:progress', row)
      attempt++
      if (attempt === 1)
        await new Promise((resolve) => {
          cancel = resolve
        })
      const result =
        attempt === 1
          ? { ...row, status: 'cancelled', error: 'Cancelled' }
          : attempt === 2
            ? { ...row, status: 'failed', error: 'Fixture failure' }
            : {
                ...row,
                status: 'completed',
                progress: 100,
                savedPath: media,
                fileSize: bytes.length
              }
      event.sender.send('downloader:item-completed', result)
      return [result]
    })
    ipcMain.handle('downloader:cancel', () => {
      cancel()
      return true
    })
    await tab(3)
    await input('textarea[aria-label="Video links"]', 'https://youtu.be/fixture')
    await click('Start Bulk Download (1 link)')
    await tab(8)
    await tab(3)
    await click('Cancel downloads')
    assert.ok(await run(`return document.body.innerText.includes('1 Cancelled')`))
    await click('Retry')
    assert.ok(await run(`return document.body.innerText.includes('Fixture failure')`))
    await click('Retry')
    await input('select[aria-label="Download Page"]', '90123')
    await run(`document.querySelector('input[aria-label="Auto-Queue After Download"]').click()`)
    await click('Start Bulk Download (1 link)')
    const downloads = await run('return window.api.getQueue()')
    assert.equal(downloads.length, 1)
    assert.equal(downloads[0].publishMode, 'draft')
    assert.equal(downloads[0].targetPageId, '90123')
    assert.ok((await tab(3)).includes('2 Completed'))
    await run('return window.api.clearQueue()')
    console.log('PASS offline downloader cancellation, retries, repeat URL and local draft')
    const queue = await run(
      `const id=(await window.api.getActiveProfile()).id;return window.api.saveCampaignAndQueue([{id:'q1',postType:'text',caption:'Draft\\n✓',hashtags:[],tags:[],targetProfileId:id,targetPageId:'90123',targetPageName:'Sample Garden',fileName:'Text',filePath:'',fileSize:0,crossPostToInstagram:false,publishMode:'draft',scheduleDateTime:''}],true)`
    )
    assert.equal(queue.length, 1)
    assert.equal(queue[0].publishMode, 'draft')
    assert.equal(await run('return (await window.api.getQueueStatus()).isRunning'), false)
    const db = JSON.parse(fs.readFileSync(path.join(data, 'store.json'), 'utf8'))
    assert.equal(db.queue[0].caption, 'Draft\n✓')
    assert.ok(await run('return (await window.api.exportFullWorkspaceZip()).success'))
    await run('return window.api.clearQueue()')
    assert.equal(
      await run('return (await window.api.restoreFullWorkspaceZip()).error'),
      'User cancelled restore'
    )
    assert.equal(await run('return (await window.api.getQueue()).length'), 0)
    dialog.showMessageBoxSync = () => 1
    await tab(0)
    await click('💾 Storage & Backup')
    await clickAndReload('Restore Backup (.ZIP)')
    assert.equal(await run('return (await window.api.getQueue())[0].targetPageId'), '90123')
    assert.equal(
      await run('return (await window.api.getSettings()).discordWeeklyReportEnabled'),
      false
    )
    assert.match(await tab(8), /Draft\s+✓/)
    // Download into the disposable folder and inspect actual files, including '#' in the header.
    async function capture(label, file) {
      const location = path.join(root, file)
      const finished = new Promise((resolve, reject) => {
        session.defaultSession.once('will-download', (_, item) => {
          item.setSavePath(location)
          item.once('done', (_, state) =>
            state === 'completed' ? resolve() : reject(new Error(state))
          )
        })
      })
      await click(label)
      await finished
      return fs.readFileSync(location, 'utf8')
    }
    const parseReport = (text) =>
      require('csv-parse/sync').parse(text, { columns: true, bom: true })
    await tab(5)
    const pages = parseReport(await capture('Export CSV', 'pages.csv'))
    assert.equal(pages[0]['Page ID'], '90123')
    assert.equal(pages[0]['Page #'], '1')
    await run(`document.querySelector('button[title="Remove page from manager"]').click()`)
    await wait(150)
    await click('Cancel')
    assert.equal(await run('return (await window.api.getActiveProfile()).pages.length'), 1)
    await click('Select All')
    await input('input[placeholder^="Search by page"]', '90123')
    await click('Select All')
    await click('Pause All')
    assert.equal(
      await run('return (await window.api.getActiveProfile()).pages[0].isEnabled'),
      false
    )
    await click('Select All')
    await click('Activate All')
    assert.equal(await run('return (await window.api.getActiveProfile()).pages[0].isEnabled'), true)
    // Synthetic completed events only. No account or provider is contacted.
    for (const id of ['101', '102'])
      web.send('queue:item-completed', {
        ...queue[0],
        id,
        caption: 'Day #' + id + ', "yes"\n🌱',
        targetPageId: id,
        status: 'completed',
        publishMode: 'now',
        outcome: 'published',
        publishedAt: new Date().toISOString()
      })
    for (const id of ['alpha', 'beta'])
      web.send('automation:log', {
        id,
        timestamp: '10:00',
        message: 'Fixture ' + id,
        level: 'info',
        step: 'idle'
      })
    const analytics = await tab(9)
    const logLabel = analytics.match(/Live Automation Logs \(\d+\)/i)?.[0]
    await click('Post History (2)')
    await input('select:has(option[value="102"])', '102')
    const report = parseReport(await capture('Export CSV Report', 'history.csv'))
    assert.equal(report.length, 1)
    assert.equal(report[0]['Page ID'], '102')
    assert.equal(report[0].Caption, 'Day #102, "yes"\n🌱')
    await click(logLabel)
    await input('input[placeholder^="Search logs"]', 'alpha')
    const lines = await capture('Export Logs', 'events.txt')
    assert.match(lines, /Fixture alpha/)
    assert.doesNotMatch(lines, /Fixture beta/)
    await click('Clear Logs')
    await click('Clear All')
    assert.match(await run('return document.body.innerText'), /Live Automation Logs \(0\)/i)
    await click('Post History (2)')
    await click('Clear History')
    await click('Clear All')
    assert.match(await run('return document.body.innerText'), /Post History \(0\)/i)
    console.log('PASS Page selection, activation, Page CSV and filtered history and log exports')
    const backupDir = path.join(data, 'Backups')
    const old = path.join(backupDir, 'manual.zip.00000000-0000-0000-0000-000000000000.tmp')
    fs.writeFileSync(old, 'fixture')
    fs.utimesSync(old, 1, 1)
    await tab(0)
    await click('💾 Storage & Backup')
    await run('window.confirm=()=>false')
    await click('Clean backup temp files')
    await run('delete window.confirm')
    assert.ok(fs.existsSync(old))
    await click('Reset database')
    assert.match(
      await run('return document.body.innerText'),
      /Original media, browser data and backups remain/
    )
    await click('Cancel')
    assert.equal(await run('return (await window.api.getQueue()).length'), 1)
    const checkpoints = () =>
      fs.readdirSync(backupDir).filter((n) => n.startsWith('before-change-')).length
    const beforeReset = checkpoints()
    await click('Reset database')
    await clickAndReload('Reset database', 'button[type="button"]')
    assert.equal(checkpoints(), beforeReset + 1)
    assert.equal(await run('return (await window.api.getQueue()).length'), 0)
    assert.equal(await run('return (await window.api.getProfiles()).length'), 1)
    assert.doesNotMatch(await tab(8), /Draft\s+✓/)
    assert.ok(fs.existsSync(zip) && fs.existsSync(old) && fs.existsSync(media))
    console.log(
      'PASS cleanup and reset cancellation, checkpoint, reset, original media and manual backup'
    )
    assert.deepEqual(errors, [])
    console.log(
      'PASS 10 screens, profile, Page, browser choice, manual draft, edit, cancellation, CSV queue, folder scan, media ranges and ZIP restore'
    )
    app.exit(0)
  })
})
require(path.join(base, 'out/main/index.js'))
