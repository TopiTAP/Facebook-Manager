const { test, beforeEach, after, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const ts = require('typescript')
const { zipSync, unzipSync, strToU8, strFromU8 } = require('fflate')

// Compile only modules under test. Do not load Electron, launch a browser or use the network.
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'manager QA 漢 '))
const dialog = { showMessageBox: async () => ({ response: 0 }), showErrorBox: assert.fail }
const fake = {
  app: { getPath: () => root, getAppPath: () => root },
  dialog,
  Notification: { isSupported: () => false },
  safeStorage: {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => 'test',
    encryptString: (s) => Buffer.from(s),
    decryptString: (b) => b.toString()
  }
}
const electronPath = require.resolve('electron')
require.cache[electronPath] = {
  id: electronPath,
  filename: electronPath,
  loaded: true,
  exports: fake
}
require.extensions['.ts'] = (mod, file) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  })
  mod._compile(outputText, file)
}
const { AppStore } = require('../src/main/db/store.ts')
const { moveVisible } = require('../src/shared/reorder.ts')
const { campaignTime, scheduleInput } = require('../src/shared/schedule-input.ts')
const {
  reportCsv,
  historyPage,
  publishedRows,
  publicationDay
} = require('../src/shared/reports.ts')
const { localDate, validateDatabase } = require('../src/main/db/persistence.ts')
const { BrowserFinder } = require('../src/main/automation/browser-finder.ts')
const { BinResolver } = require('../src/main/services/bin-resolver.ts')
const { CsvService, isValidSchedule } = require('../src/main/services/csv-service.ts')
const {
  ScheduleOptimizerService: Schedule
} = require('../src/main/services/schedule-optimizer-service.ts')
const { MediaDoctorService } = require('../src/main/services/media-doctor-service.ts')
const { MediaIndex } = require('../src/main/services/media-index.ts')
const { AutoPilotFeederService } = require('../src/main/services/auto-pilot-feeder.ts')
const { FolderWatcherService: Watcher } = require('../src/main/services/folder-watcher-service.ts')
const { VideoDownloaderService } = require('../src/main/services/video-downloader-service.ts')
const { TikTokMonitorService } = require('../src/main/services/tiktok-monitor-service.ts')
const { PageApi } = require('../src/main/services/page-api.ts')
const { QueueService: Queue, archivePublished } = require('../src/main/services/queue-service.ts')
const { CrashRecoveryService } = require('../src/main/services/crash-recovery-service.ts')
const { BackupService: Backup } = require('../src/main/services/backup-service.ts')
const {
  DiscordWebhookService: Discord
} = require('../src/main/services/discord-webhook-service.ts')
const {
  TelegramNotificationService: Telegram
} = require('../src/main/services/telegram-service.ts')
const store = AppStore.getInstance()
const data = path.join(root, 'Development', 'Data'),
  db = path.join(data, 'store.json')
const windowStub = { isDestroyed: () => false, webContents: { send: () => {} } }
const url = (id) => 'https://business.facebook.com/latest/home?asset_id=' + id
let profile, page
const post = (id, extra = {}) => ({
  id,
  caption: 'Hello, "world"\nاردو',
  hashtags: ['news'],
  tags: [],
  fileName: 'Text',
  fileSize: 0,
  postType: 'text',
  targetPageId: '100',
  targetPageName: 'Demo',
  status: 'idle',
  progress: 0,
  publishMode: 'now',
  createdAt: new Date().toISOString(),
  ...extra
})
const json = (data, status = 200) => Response.json(data, { status })
const networkOff = async () => {
  throw new Error('No network allowed')
}
const connect = async () => {
  global.fetch = async () => json({ id: '100', name: 'Demo' })
  await PageApi.connect('100', 'fixture')
  global.fetch = networkOff
}
function fixture(name, header = '\x00\x00\x00\x18ftypisom') {
  const file = path.join(root, name),
    bytes = Buffer.alloc(2048)
  bytes.write(header)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, bytes)
  return file
}
const settled = async () => {
  for (let i = 0; i < 100 && Queue.isQueueRunning(); i++)
    await new Promise((resolve) => setImmediate(resolve))
  assert.equal(Queue.isQueueRunning(), false)
}
beforeEach(() => {
  global.fetch = networkOff
  dialog.showMessageBox = async () => ({ response: 1 })
  PageApi.clear()
  Queue.resetCircuitBreaker()
  store.resetAllData()
  profile = store.getActiveProfile()
  page = store.addPageToProfile(profile.id, { name: 'Demo', metaUrl: url('100') })
})
afterEach(async () => {
  Watcher.stopWatching()
  Queue.stopQueue()
  await settled()
})
after(() => fs.rmSync(root, { recursive: true, force: true }))

test('Page parser rejects ambiguous ID parameters and unrelated sites', () => {
  assert.equal(AppStore.parseMetaUrl(url('100') + '&business_id=9').businessId, '9')
  for (const u of [
    url('1') + '&page_id=2',
    url('2') + '&asset_id=2',
    url('x'),
    url('1').replace('facebook.com', 'example.org')
  ])
    assert.equal(AppStore.parseMetaUrl(u).valid, false)
})
test('reports quote multiline labels, distinguish Page IDs and count only confirmed posts on the local day', () => {
  const text = reportCsv(
    ['Page #', 'Name'],
    [
      [1, 'A, "B"\n#C'],
      [2, ' =1+2']
    ]
  )
  assert.deepEqual(require('csv-parse/sync').parse(text, { bom: true }), [
    ['Page #', 'Name'],
    ['1', 'A, "B"\n#C'],
    ['2', "' =1+2"]
  ])
  const done = post('a', { status: 'completed', outcome: 'published' })
  assert.notEqual(historyPage(done), historyPage(post('b', { targetPageId: '101' })))
  assert.equal(historyPage(done), historyPage(post('c', { targetPageId: 'page_100' })))
  assert.deepEqual(
    publishedRows([
      done,
      post('d', { status: 'completed' }),
      post('e', { outcome: 'draft' }),
      post('f', { outcome: 'submitted' })
    ]),
    [done]
  )
  assert.equal(publicationDay(new Date(2026, 1, 20, 0, 1).toISOString()), '2026-2-20')
  assert.equal(publicationDay(new Date(2026, 1, 20, 23, 59).toISOString()), '2026-2-20')
})
test('weekly digest counts confirmed posts, excludes drafts from backlog and reports held items', async (t) => {
  const date = new Date().toISOString()
  store.addToHistory(post('one', { publishedAt: date, status: 'completed', outcome: 'published' }))
  store.addToHistory(post('two', { publishedAt: date, status: 'completed', outcome: 'draft' }))
  store.addToQueue([post('a'), post('b', { publishMode: 'draft' }), post('c')])
  store.updateQueueItem('c', { status: 'review' })
  const send = t.mock.method(Discord, 'sendWebhook', async () => true)
  assert.equal(
    (await Discord.sendWeeklyReport('https://discord.com/api/webhooks/123/example')).success,
    true
  )
  const fields = send.mock.calls[0].arguments[0].embeds[0].fields
  assert.deepEqual(
    fields.slice(0, 3).map((f) => f.value),
    ['**1** confirmed', '**1** failed or awaiting review', '**1** pending posts']
  )
})
test('multi-profile changes validate the whole selection and commit once, including removal', (t) => {
  const other = store.createProfile('Other')
  const second = store.addPageToProfile(other.id, { name: 'Demo', metaUrl: url('200') })
  const selection = [
    { profileId: other.id, pageId: second.id },
    { profileId: profile.id, pageId: page.id }
  ]
  store.addToQueue(post('linked'))
  assert.throws(() => store.applyPageSelection(selection, 'delete'), /queued/)
  assert.ok(store.getPageById('200'))
  store.clearQueue()
  const write = t.mock.method(fs, 'renameSync')
  store.applyPageSelection(selection, 'disable')
  store.applyPageSelection(selection, { category: 'Images' })
  store.reloadFromDisk()
  assert.equal(store.getPageById('100').isEnabled, false)
  assert.equal(store.getPageById('200').category, 'Images')
  store.applyPageSelection(selection, 'delete')
  assert.equal(write.mock.callCount(), 3)
  assert.ok(store.getProfiles().every((p) => !p.pages.length && !p.fbPageId))
})
test('the local schedule control preserves seconds and milliseconds when displaying an instant', () => {
  const date = new Date(2099, 0, 15, 8, 7, 6, 250)
  assert.equal(scheduleInput(date.toISOString()), '2099-01-15T08:07:06.250')
  assert.equal(scheduleInput('2099-01-15T08:07'), '2099-01-15T08:07')
  assert.equal(scheduleInput(undefined), '')
})
test('each notification opt-out blocks its automatic alert', async (t) => {
  store.saveSettings({
    discordNotifyOnSuccess: false,
    discordNotifyOnError: false,
    telegramNotifyOnSuccess: false,
    telegramNotifyOnError: false,
    telegramNotifyOnBreaker: false
  })
  const discord = t.mock.method(Discord, 'sendWebhook', async () => true)
  const telegram = t.mock.method(Telegram, 'sendMessage', async () => true)
  for (const provider of [Discord, Telegram]) {
    await provider.notifyPostPublished(post('a'), 0)
    await provider.notifyPostFailed(post('b'), 'fixture')
  }
  await Telegram.notifyCircuitBreaker(3)
  assert.equal(discord.mock.callCount() + telegram.mock.callCount(), 0)
})
test('the documented example imports two drafts for a fictional local Page', () => {
  store.addPageToProfile(profile.id, { name: 'Sample Garden', metaUrl: url('90123') })
  const rows = CsvService.importCampaignFromCsv(path.join(__dirname, '../examples/campaign.csv'))
  assert.equal(rows.length, 2)
  assert.match(rows[1].caption, /"Water early\."\r?\nWhat are you growing\? 🌱/)
  store.addToQueue(CsvService.convertBulkRowsToQueueItems(rows))
  assert.ok(
    store
      .getQueue()
      .every(
        (p) =>
          p.publishMode === 'draft' &&
          p.targetPageId === '90123' &&
          p.targetProfileId === profile.id
      )
  )
})
test('moving a filtered item across a pagination boundary leaves hidden slots fixed', () => {
  const queue = Array.from({ length: 105 }, (_, i) => post(String(i)))
  const visible = queue.filter((_, i) => i % 2 === 0)
  const moved = moveVisible(queue, visible, '0', '102')
  assert.equal(moved[102].id, '0')
  assert.equal(moved[100].id, '102')
  assert.equal(moved[104].id, '104')
  assert.ok(moved.every((p, i) => i % 2 === 0 || queue[i] === p))
  assert.deepEqual(
    moveVisible(
      moved,
      moved.filter((_, i) => i % 2 === 0),
      '102',
      'missing'
    ),
    moved
  )
})
test('clear completed saves once, leaves review untouched and rolls back on disk errors', (t) => {
  store.addToQueue(['a', 'b', 'c', 'd'].map((id) => post(id)))
  for (const id of ['a', 'c']) store.updateQueueItem(id, { status: 'completed' })
  store.updateQueueItem('b', { status: 'review' })
  const failure = t.mock.method(fs, 'renameSync', () => {
    throw new Error('disk full')
  })
  assert.throws(() => store.clearCompleted(), /Could not save/)
  failure.mock.restore()
  assert.equal(store.getQueue().length, 4)
  const write = t.mock.method(fs, 'renameSync')
  store.clearCompleted()
  assert.equal(write.mock.callCount(), 1)
  store.reloadFromDisk()
  assert.deepEqual(
    store.getQueue().map((p) => p.id),
    ['b', 'd']
  )
  assert.throws(() => store.clearQueue(), /Review/)
})
test('download cancellation interrupts retry waits, skips remaining links and releases the lock', async (t) => {
  const service = VideoDownloaderService
  let reached
  const retrying = new Promise((resolve) => {
    reached = resolve
  })
  const win = {
    ...windowStub,
    webContents: {
      send: (_, item) => {
        if (item.status === 'retrying') reached()
      }
    }
  }
  const fake = t.mock.method(service, 'downloadVideo', async () => ({
    success: false,
    error: 'Transient failure'
  }))
  const request = {
    urls: ['https://youtu.be/demoA', 'https://youtu.be/demoB'],
    itemIds: ['a', 'b'],
    autoQueue: false
  }
  const work = service.downloadBatchAdvanced(request, win)
  await retrying
  assert.ok(service.isDownloading())
  await assert.rejects(service.downloadBatchAdvanced(request), /already running/)
  assert.equal(service.cancelBatch(), true)
  assert.deepEqual(
    (await work).map((r) => [r.id, r.status]),
    [
      ['a', 'cancelled'],
      ['b', 'cancelled']
    ]
  )
  assert.equal(fake.mock.callCount(), 1)
  assert.equal(service.cancelBatch(), false)
  assert.equal(store.getQueue().length, 0)
  await assert.rejects(
    service.downloadBatchAdvanced({ ...request, itemIds: ['same', 'same'] }),
    /Invalid download IDs/
  )
})
test('partial downloads keep successful files and only those become drafts', async (t) => {
  const service = VideoDownloaderService
  const savedPath = fixture('dl-example.mp4')
  t.mock.method(service, 'downloadVideo', async (link) =>
    link.endsWith('A')
      ? { success: true, savedPath, fileSize: 2048 }
      : { success: false, error: 'unsupported media' }
  )
  const res = await service.downloadBatchAdvanced(
    {
      urls: ['https://youtu.be/demoA', 'https://youtu.be/demoB'],
      autoQueue: true,
      targetPageId: '100'
    },
    windowStub
  )
  assert.deepEqual(
    res.map((r) => r.status),
    ['completed', 'failed']
  )
  assert.equal(res[0].savedPath, savedPath)
  assert.deepEqual(
    store.getQueue().map((p) => [p.videoPath, p.publishMode]),
    [[savedPath, 'draft']]
  )
})
test('download output requires a matching local file and resolution caps apply to every fallback', async (t) => {
  const { EventEmitter } = require('node:events')
  const { PassThrough } = require('node:stream')
  const file = fixture('videos/dl.mp4'),
    folder = path.dirname(file)
  let reported = fixture('different-folder/wrong.mp4')
  const service = VideoDownloaderService
  t.mock.method(service, 'getBinPaths', () => ({
    ytDlpPath: 'fake',
    ffmpegPath: 'fake',
    ffmpegDir: 'fixture'
  }))
  const spawn = t.mock.method(require('node:child_process'), 'spawn', () => {
    const proc = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough()
    })
    queueMicrotask(() => {
      proc.stdout.end(JSON.stringify({ filepath: reported, title: 'Fixture' }) + '\n')
      proc.emit('close', 0)
    })
    return proc
  })
  const link = 'https://www.instagram.com/reel/example/'
  assert.equal((await service.downloadVideo(link, folder, '720p')).success, false)
  reported = file
  const res = await service.downloadVideo(link, folder, '720p')
  assert.equal(res.savedPath, file)
  const args = spawn.mock.calls[1].arguments[1]
  assert.equal(args[args.indexOf('-P') + 1], folder)
  assert.ok(args[args.indexOf('-f') + 1].split('/').every((s) => s.includes('[height<=720]')))
  assert.deepEqual(args.slice(-2), ['--', link])
})
test('auto captions skip oversized and non-text files', () => {
  const { findTitlesForFolder } = require('../src/main/services/auto-pilot-feeder.ts')
  const file = fixture('oversized/titles.txt')
  fs.truncateSync(file, 16 * 1024 * 1024 + 1)
  const folder = path.dirname(file)
  const valid = path.join(folder, 'captions.txt')
  fs.writeFileSync(valid, 'Caption A\nCaption B')
  assert.deepEqual(findTitlesForFolder(folder, fixture('wrong.dat')).titles, [
    'Caption A',
    'Caption B'
  ])
})
test('legacy local accounts keep their Page and queue without claiming authorization', () => {
  const legacy = {
    accounts: [{ id: profile.id, name: profile.name, availablePages: [page], isConnected: true }],
    activeAccountId: profile.id,
    queue: [post('legacy')],
    settings: { minPostGapHours: 4 }
  }
  fs.writeFileSync(db, JSON.stringify(legacy))
  store.reloadFromDisk()
  assert.equal(store.getActiveProfile().isConnected, false)
  assert.equal(store.resolveTarget(store.getQueue()[0]).page.pageId, '100')
  assert.equal(store.getSettings().minPostGapHours, 4)
  assert.equal(PageApi.connected().length, 0)
})
test('bulk limits validate every Page before changing the first one', () => {
  const first = { profileId: profile.id, pageId: page.id, limit: 14 }
  const old = store.getPageDailyLimit(page.id)
  for (const other of [first, { ...first, pageId: 'unknown' }, { ...first, limit: -1 }]) {
    assert.throws(() => store.setPageLimits([first, other]))
    assert.equal(store.getPageDailyLimit(page.id), old)
  }
  store.setPageLimits([first])
  store.reloadFromDisk()
  assert.equal(store.getPageDailyLimit('100'), 14)
})
test('invalid media, blank text, extra attachments and past schedules never enter a batch', () => {
  const video = fixture('mixed.mp4')
  for (const extra of [
    { caption: '  ' },
    { videoPath: video },
    { postType: 'other', videoPath: video },
    { postType: 'image', imagePaths: [video] },
    { postType: 'video', videoPath: video, imagePaths: [video] },
    { publishMode: 'schedule', scheduledTime: '2020-01-01T10:00:00Z' }
  ]) {
    assert.throws(() => store.addToQueue([post('good'), post('bad', extra)]))
    assert.equal(store.getQueue().length, 0)
  }
  for (const name of [
    fixture('mixed.png', 'GIF89a'),
    fixture('free.mp4', 'This is free text'),
    fixture('fake.mp4', '....ftyp'),
    fixture('wrong.webm')
  ])
    assert.equal(MediaDoctorService.validateMediaFile(name).isValid, false)
})
test('all four CSV types round-trip in every mode, including whitespace and embedded CRLF', () => {
  const rows = ['text', 'video', 'image', 'reel'].flatMap((postType) =>
    ['draft', 'now', 'schedule'].map((publishMode) =>
      post(postType + '-' + publishMode, {
        postType,
        publishMode,
        caption: '   Caption, "hello"\r\n🍊   ',
        scheduleDateTime: publishMode === 'schedule' ? '2099-09-21T13:00' : '',
        filePath:
          postType === 'text'
            ? ''
            : postType === 'image'
              ? fixture('round.gif', 'GIF89a')
              : fixture('round.mp4')
      })
    )
  )
  const file = path.join(root, 'matrix.csv')
  assert.ok(CsvService.exportCampaignToCsv(rows, file))
  store.addToQueue(CsvService.convertBulkRowsToQueueItems(CsvService.importCampaignFromCsv(file)))
  const summary = ({ caption, publishMode, postType, targetPageId }) => [
    caption,
    publishMode,
    postType,
    targetPageId
  ]
  assert.deepEqual(store.getQueue().map(summary), rows.map(summary))
})
test('folder captions follow natural order within each folder including queued files', () => {
  const first = fixture('captionsA/2.mp4'),
    later = fixture('captionsA/10.mp4'),
    other = fixture('captionsB/3.gif', 'GIF89a')
  fs.writeFileSync(path.join(path.dirname(first), 'titles.txt'), 'One\nTwo')
  fs.writeFileSync(path.join(path.dirname(other), 'captions.txt'), 'Cover\nNext')
  store.updatePage(profile.id, page.id, {
    videoFolder: path.dirname(first),
    imageFolder: path.dirname(other)
  })
  store.addToQueue(post('existing', { postType: 'video', videoPath: first }))
  assert.equal(AutoPilotFeederService.replenishQueue(store).replenishedCount, 2)
  assert.equal(store.getQueue().find((row) => row.videoPath === later).caption, 'Two')
  assert.equal(store.getQueue().find((row) => row.imagePaths?.[0] === other).caption, 'Cover')
  assert.equal(AutoPilotFeederService.replenishQueue(store).replenishedCount, 0)
})
test('watchers skip old files, deduplicate drop events and cancel pending drafts on stop', async (t) => {
  const old = fixture('drop/old.mp4'),
    folderPath = path.dirname(old)
  const cfg = {
    id: page.id,
    folderPath,
    targetPageId: page.id,
    targetPageName: page.name,
    postType: 'reel',
    isEnabled: true
  }
  assert.throws(() => Watcher.validateSelection([cfg]))
  store.updatePage(profile.id, page.id, { videoFolder: folderPath })
  Watcher.validateSelection([cfg])
  assert.throws(() => Watcher.validateSelection([cfg, cfg]))
  store.saveSettings({ watchedFolders: [cfg], autoWatchFoldersEnabled: true })
  assert.throws(() => store.deletePage(profile.id, page.id))
  assert.throws(() => store.updatePage(profile.id, page.id, { videoFolder: root }))
  const wait = t.mock.method(Watcher, 'waitForFileStable', async () => true)
  const events = []
  Watcher.initialize({
    isDestroyed: () => false,
    webContents: { send: (channel) => events.push(channel) }
  })
  await Watcher.pollWatchedFolders()
  assert.equal(store.getQueue().length, 0)
  const file = fixture('drop/new.mp4')
  await Promise.all([
    Watcher.handleNewFile(file, cfg),
    Watcher.handleNewFile(file, cfg),
    Watcher.pollWatchedFolders()
  ])
  assert.equal(wait.mock.callCount(), 1)
  assert.equal(store.getQueue().length, 1)
  assert.equal(store.getQueue()[0].publishMode, 'draft')
  assert.equal(store.getQueue()[0].targetPageId, '100')
  assert.deepEqual(events, ['queue:changed'])
  const pending = Watcher.handleNewFile(fixture('drop/later.mp4'), cfg)
  Watcher.stopWatching()
  await pending
  assert.equal(Watcher.watchers.size, 0)
  assert.equal(Watcher.pollTimer, null)
  assert.equal(store.getQueue().length, 1)
})
test('cancelling during a channel download leaves no new item, quota or last-run time', async (t) => {
  store.addMonitoredCreator({
    id: 'c',
    username: 'test',
    targetPageId: page.id,
    targetPageName: page.name,
    dailyLimit: 2,
    isEnabled: true,
    publishMode: 'queue',
    downloadedVideoIds: []
  })
  t.mock.method(TikTokMonitorService, 'fetchCreatorPreview', async () => ({
    success: true,
    latestVideo: { id: '123', title: 'Example', url: 'https://www.tiktok.com/@test/video/123' }
  }))
  t.mock.method(VideoDownloaderService, 'downloadVideo', async () => {
    TikTokMonitorService.cancelPending()
    return { success: true, savedPath: fixture('cancelled.mp4') }
  })
  const [result] = await TikTokMonitorService.syncAllCreators()
  assert.match(result.message, /cancelled/)
  store.reloadFromDisk()
  assert.equal(store.getMonitoredCreators()[0].syncedTodayCount, 0)
  assert.equal(store.getQueue().length, 0)
  assert.equal(TikTokMonitorService.getStatus().isRunning, false)
  assert.equal(TikTokMonitorService.getStatus().lastRun, '')
})
test('scoped starts omit drafts and unrelated rows and keep distinct hashtags', async () => {
  await connect()
  store.addToQueue([
    post('other'),
    post('draft', { publishMode: 'draft' }),
    post('selected', {
      caption: 'News #newspaper #LOCAL',
      hashtags: ['news', 'NEWS', 'local', '##']
    })
  ])
  const messages = []
  global.fetch = async (_, options) => {
    messages.push(options.body.get('message'))
    return json({ id: '100_1' })
  }
  assert.ok(await Queue.startQueue(windowStub, ['selected', 'draft', 'selected']))
  await settled()
  assert.deepEqual(messages, ['News #newspaper #LOCAL #news'])
  assert.deepEqual(
    store.getQueue().map((p) => p.id),
    ['other', 'draft']
  )
})
test('failed save after Meta confirmation retains a review receipt and never replays it', async (t) => {
  await connect()
  store.addToQueue(post('sent'))
  let calls = 0
  global.fetch = async () => {
    calls++
    const rename = t.mock.method(fs, 'renameSync', () => {
      rename.mock.restore()
      throw new Error('disk full')
    })
    return json({ id: '100_21' })
  }
  await Queue.startQueue(windowStub)
  await settled()
  store.reloadFromDisk()
  assert.equal(store.getQueue()[0].status, 'review')
  assert.match(store.getQueue()[0].livePostUrl, /100_21$/)
  assert.equal(store.getTodayPublishCount('100'), 0)
  assert.equal(store.getHistory().length, 0)
  assert.throws(() => store.clearQueue())
  assert.throws(() => store.retryQueueItem('sent'))
  assert.equal(await Queue.startQueue(windowStub), false)
  assert.equal(calls, 1)
})
test('persistent disk failure leaves a durable sharing marker for restart recovery', async (t) => {
  await connect()
  store.addToQueue(post('sent'))
  const error = t.mock.method(dialog, 'showErrorBox', () => {})
  let rename
  global.fetch = async () => {
    rename = t.mock.method(fs, 'renameSync', () => {
      throw new Error('disk full')
    })
    return json({ id: '100_22' })
  }
  await Queue.startQueue(windowStub)
  await settled()
  rename.mock.restore()
  assert.equal(error.mock.callCount(), 1)
  assert.throws(() => store.deleteFromQueue('sent'), /Restart/)
  store.reloadFromDisk()
  assert.equal(store.getQueue()[0].status, 'sharing')
  assert.equal(CrashRecoveryService.initialize(windowStub).recoveredCount, 1)
  assert.equal(store.getQueue()[0].status, 'review')
  assert.equal(await Queue.startQueue(windowStub), false)
})
test('publication hash and count persist in the same replacement as the receipt', () => {
  const item = post('video', { postType: 'video', videoPath: fixture('published.mp4') })
  store.addToQueue(item)
  store.addToHistory({ ...item, status: 'completed', outcome: 'published' }, 'fixturehash')
  store.reloadFromDisk()
  assert.equal(store.getQueue().length, 0)
  assert.equal(store.getHistory().length, 1)
  assert.equal(store.getTodayPublishCount('100'), 1)
  assert.ok(store.isHashPosted('fixturehash').isDuplicate)
})
test('duplicate registration and changing the numeric Page ID are blocked', () => {
  assert.throws(() => store.addPageToProfile(profile.id, { name: 'Other', metaUrl: url('100') }))
  assert.throws(() => store.updatePage(profile.id, page.id, { metaUrl: url('101') }))
  assert.equal(page.pageId, '100')
})
test('same-name Pages have independent local quotas and profile counters', () => {
  const other = store.createProfile('Second')
  store.addPageToProfile(other.id, { name: 'Demo', metaUrl: url('200') })
  store.updatePage(profile.id, page.id, { dailyPostLimit: 1 })
  store.recordDailyPublish('100')
  assert.equal(store.canPublishToday(page.id), false)
  assert.equal(store.getTodayPublishCount('200'), 0)
  assert.equal(store.getProfileTodayPublishCount(profile.id), 1)
  assert.equal(store.getProfileTodayPublishCount(other.id), 0)
  assert.equal(store.getAllDailyPublishCounts()['100'].date, localDate())
})
test('renaming preserves queue identity and removing a linked Page is blocked', () => {
  store.addToQueue(post('q'))
  store.updatePage(profile.id, page.id, { name: 'Updated' })
  assert.equal(store.getQueue()[0].targetPageName, 'Updated')
  assert.throws(() => store.deletePage(profile.id, '100'))
  store.clearQueue()
  assert.ok(store.deletePage(profile.id, '100'))
  assert.equal(profile.fbPageId, undefined)
})
test('all queue rows validate before any are saved', () => {
  for (const patch of [
    { targetPageId: '999' },
    { targetProfileId: 'bad' },
    { targetPageName: 'bad' },
    { publishMode: 'schedule' },
    { id: 'a' }
  ]) {
    assert.throws(() => store.addToQueue([post('a'), post('b', patch)]), /row 2/i)
    assert.equal(store.getQueue().length, 0)
  }
  store.updatePage(profile.id, page.id, { isEnabled: false })
  assert.throws(() => store.addToQueue(post('q')))
})
test('reordering requires an exact permutation and survives reloading', () => {
  store.addToQueue([post('a'), post('b')])
  for (const ids of [['a'], ['a', 'a'], ['a', 'z']]) assert.throws(() => store.reorderQueue(ids))
  store.reorderQueue(['b', 'a'])
  store.reloadFromDisk()
  assert.deepEqual(
    store.getQueue().map((r) => r.id),
    ['b', 'a']
  )
})
test('failed replacement rolls back changes, including in memory', (t) => {
  const before = fs.readFileSync(db)
  const rename = t.mock.method(fs, 'renameSync', () => {
    throw new Error('disk full')
  })
  try {
    assert.throws(() => store.addToQueue(post('q')), /Could not save/)
    assert.deepEqual(fs.readFileSync(db), before)
    assert.deepEqual(store.getQueue(), [])
    assert.ok(!fs.readdirSync(data).some((n) => n.endsWith('.tmp')))
  } finally {
    rename.mock.restore()
  }
  store.addToQueue(post('q'))
  store.reloadFromDisk()
  assert.equal(store.getQueue().length, 1)
})
test('interleaving alternates pending Pages and leaves drafts and held items in their slots', () => {
  store.addPageToProfile(profile.id, { name: 'Demo', metaUrl: url('200') })
  const scheduled = { publishMode: 'schedule', scheduledTime: '2099-04-01T01:00:00Z' }
  store.addToQueue([
    post('draft', { publishMode: 'draft' }),
    post('a'),
    post('review'),
    post('b', scheduled),
    post('failed'),
    post('c', { targetPageId: '200' }),
    post('d', { targetPageId: '200' })
  ])
  for (const status of ['failed', 'review']) store.updateQueueItem(status, { status })
  const before = store.exportDatabase().queue
  const expected = [0, 1, 2, 5, 4, 3, 6].map((i) => before[i])
  assert.deepEqual(store.interleaveQueue(), expected)
  store.reloadFromDisk()
  assert.deepEqual(store.getQueue(), expected)
})
test('a broken store is preserved byte for byte', () => {
  const before = fs.readFileSync(db)
  try {
    for (const value of ['{', '{}', '{"profiles":[]}']) {
      fs.writeFileSync(db, value)
      assert.throws(() => store.reloadFromDisk())
      assert.equal(fs.readFileSync(db, 'utf8'), value)
    }
  } finally {
    fs.writeFileSync(db, before)
  }
})
test('invalid snapshot values fail before restore', () => {
  const s = store.exportDatabase()
  s.profiles.push({ ...s.profiles[0], id: 'other' })
  assert.throws(() => validateDatabase(s))
  assert.throws(() => store.saveSettings({ backupRetentionDays: -1 }))
  assert.equal(store.getSettings().backupRetentionDays, 5)
})
test('notification values go through OS storage and fail closed when unavailable', (t) => {
  const value = 'fake-notification-value'
  store.saveSettings({ telegramBotToken: value })
  assert.ok(!fs.readFileSync(db, 'utf8').includes(value))
  store.reloadFromDisk()
  assert.equal(store.getSettings().telegramBotToken, value)
  t.mock.method(fake.safeStorage, 'isEncryptionAvailable', () => false)
  assert.throws(() => store.saveSettings({ telegramBotToken: 'new' }))
  assert.equal(store.getSettings().telegramBotToken, value)
})
test('portable backups omit integration data and restore with a checkpoint', () => {
  const file = path.join(root, 'plan.zip')
  store.saveSettings({
    telegramBotToken: 'private',
    discordWebhookUrl: 'private',
    browserPath: 'private',
    autoPilotEnabled: true
  })
  store.addLog({ level: 'info', message: 'private', step: 'idle' })
  store.addToQueue(post('a'))
  store.updateQueueItem('a', { status: 'sharing' })
  Backup.exportFullWorkspaceZip(file)
  const entries = unzipSync(fs.readFileSync(file))
  assert.deepEqual(Object.keys(entries).sort(), ['sha256.txt', 'workspace.json'])
  assert.ok(!strFromU8(entries['workspace.json']).includes('private'))
  assert.throws(() => store.clearQueue(), /verify/)
  store.resetAllData()
  Backup.restoreFullWorkspaceZip(file)
  assert.equal(store.getQueue()[0].status, 'review')
  assert.throws(() => store.clearQueue(), /verify/)
  assert.equal(store.getSettings().autoPilotEnabled, false)
  assert.match(store.getPageById('100').metaUrl, /asset_id=100/)
  assert.ok(fs.readdirSync(path.join(data, 'Backups')).some((n) => n.startsWith('before-change-')))
})
test('damaged or unrelated ZIPs cannot replace current records', () => {
  const file = path.join(root, 'invalid.zip')
  const before = fs.readFileSync(db)
  for (const zip of [
    { 'workspace.json': strToU8('{}'), 'sha256.txt': strToU8('bad') },
    { 'extra.txt': strToU8('no') }
  ]) {
    fs.writeFileSync(file, zipSync(zip))
    assert.throws(() => Backup.restoreFullWorkspaceZip(file))
    assert.deepEqual(fs.readFileSync(db), before)
  }
})
test('a failed checkpoint or restore write keeps the current workspace intact', (t) => {
  const backup = path.join(root, 'before-new-post.zip')
  Backup.exportFullWorkspaceZip(backup)
  store.addToQueue(post('keep-me', { publishMode: 'draft' }))
  const before = fs.readFileSync(db)
  const rename = fs.renameSync
  for (const failure of ['checkpoint', 'store']) {
    const stub = t.mock.method(fs, 'renameSync', (from, to) => {
      if (failure === 'checkpoint' ? path.basename(to).startsWith('before-change-') : to === db)
        throw new Error('Simulated disk error')
      return rename(from, to)
    })
    try {
      assert.throws(
        () => Backup.restoreFullWorkspaceZip(backup),
        /Simulated disk error|Could not save/
      )
    } finally {
      stub.mock.restore()
    }
    assert.deepEqual(fs.readFileSync(db), before)
    assert.equal(store.getQueue()[0].id, 'keep-me')
    store.reloadFromDisk()
    assert.equal(store.getQueue()[0].id, 'keep-me')
    assert.ok(!fs.readdirSync(path.join(data, 'Backups')).some((n) => n.endsWith('.tmp')))
  }
  Backup.restoreFullWorkspaceZip(backup)
  assert.equal(store.getQueue().length, 0)
})
test('a new local day resets limits, and skipped or failed backups remain due', (t) => {
  const midnight = new Date(2032, 0, 2, 0, 0, 0).getTime()
  t.mock.timers.enable({ apis: ['Date'], now: midnight - 1000 })
  store.saveSettings({ maxPostsPerPagePerDay: 1, autoDailyBackupEnabled: false })
  store.recordDailyPublish('100', profile.id)
  assert.equal(store.canPublishToday('100'), false)
  assert.equal(Backup.runScheduledBackupIfDue().performed, false)
  store.saveSettings({ autoDailyBackupEnabled: true })
  assert.equal(Backup.runScheduledBackupIfDue().performed, true)
  assert.equal(store.getSettings().lastBackupDate, '2032-01-01')
  t.mock.timers.tick(1000)
  store.reloadFromDisk()
  assert.equal(store.canPublishToday('100'), true)
  assert.equal(store.getProfileTodayPublishCount(profile.id), 0)
  const stub = t.mock.method(Backup, 'exportFullWorkspaceZip', () => {
    throw new Error('Cannot write archive')
  })
  assert.throws(() => Backup.runScheduledBackupIfDue(), /Cannot write archive/)
  stub.mock.restore()
  assert.equal(store.getSettings().lastBackupDate, '2032-01-01')
  assert.equal(Backup.runScheduledBackupIfDue().performed, true)
  assert.equal(store.getSettings().lastBackupDate, '2032-01-02')
  assert.equal(Backup.runScheduledBackupIfDue().performed, false)
})
test('daily backups run once, retention and cleanup spare personal files', () => {
  const dir = path.join(data, 'Backups')
  fs.mkdirSync(dir, { recursive: true })
  store.saveSettings({ backupRetentionDays: 1 })
  const old = path.join(dir, 'daily-2000-01-01.zip'),
    manual = path.join(dir, 'manual.zip'),
    tmp = path.join(dir, 'manual.zip.00000000-0000-0000-0000-000000000000.tmp')
  for (const f of [old, manual, tmp]) {
    fs.writeFileSync(f, 'file')
    fs.utimesSync(f, 1, 1)
  }
  assert.ok(Backup.runScheduledBackupIfDue().performed)
  assert.ok(!Backup.runScheduledBackupIfDue().performed)
  Backup.cleanupStorage()
  assert.ok(!fs.existsSync(old))
  assert.ok(!fs.existsSync(tmp))
  assert.ok(fs.existsSync(manual))
})
test('UTF-8, quotes, commas and multiline CSV round-trip without changing types or modes', () => {
  const csv = path.join(root, 'qa.csv'),
    file = fixture('sample.mp4')
  const rows = [
    post('a', { publishMode: 'draft' }),
    post('b', {
      postType: 'video',
      filePath: file,
      publishMode: 'schedule',
      scheduleDateTime: '2099-03-02T11:30'
    })
  ]
  assert.equal(CsvService.exportCampaignToCsv(rows, csv), true)
  const imported = CsvService.importCampaignFromCsv(csv)
  const converted = CsvService.convertBulkRowsToQueueItems(imported)
  assert.equal(converted[0].caption, rows[0].caption)
  assert.equal(converted[0].publishMode, 'draft')
  assert.equal(converted[1].postType, 'video')
  assert.equal(converted[1].scheduledDate, '2099-03-02')
  assert.equal(converted[1].videoPath, file)
})
test('CSV rejects bad columns, duplicate rows, missing media and malformed dates', () => {
  const csv = path.join(root, 'bad.csv')
  for (const input of [
    'ID,id\n1,2',
    'id,posttype,publishmode\na,text,draft\na,text,now',
    'id,posttype,publishmode\na,text,bad',
    'ID,PostType\n"oops'
  ]) {
    fs.writeFileSync(csv, input)
    assert.throws(() => CsvService.importCampaignFromCsv(csv))
  }
  assert.throws(() => CsvService.convertBulkRowsToQueueItems([post('x', { postType: 'image' })]))
  for (const time of ['2001-01-01T01:02', '2099-02-30T12:00Z', '2099-03-31T28:71', 'invalid'])
    assert.ok(!isValidSchedule(time))
})
test('a text campaign row cannot silently discard an attached file', () => {
  const csv = path.join(root, 'mixed-campaign.csv')
  const filePath = fixture('mistyped.mp4')
  const rows = [post('good'), post('bad', { filePath })]
  assert.equal(CsvService.exportCampaignToCsv(rows, csv), true)
  assert.throws(() => CsvService.importCampaignFromCsv(csv), /FilePath.*row 3/)
  assert.throws(() => CsvService.convertBulkRowsToQueueItems(rows), /FilePath.*row 2/)
  assert.equal(store.getQueue().length, 0)
})
test('peak times skip the spring clock gap and explicit fall offsets stay distinct', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2031-01-01T00:00Z') })
  const original = process.env.TZ
  try {
    process.env.TZ = 'America/New_York'
    const row = post('clock', { publishMode: 'schedule', scheduledTime: '2099-01-01T15:00Z' })
    const start = new Date('2031-03-09T01:00:00-05:00')
    assert.equal(
      Schedule.alignToPeakHours([row], ['02:30', '04:00'], start)[0].scheduledTime,
      '2031-03-09T08:00:00.000Z'
    )
    const times = ['2031-11-02T01:30:00-04:00', '2031-11-02T01:30:00-05:00']
    assert.equal(scheduleInput(times[0]), scheduleInput(times[1]))
    for (const [i, time] of times.entries()) {
      assert.equal(campaignTime('2031-11-02T00:30', 1, i + 1), new Date(time).toISOString())
    }
    assert.equal(campaignTime('2031-03-09T02:30', 1, 0), '')
    for (const hours of [0, 0.5, 73, Infinity])
      assert.equal(campaignTime('2031-01-01T12:00', hours, 1), '')
    const adjusted = Schedule.resolveConflictsWithSmartGaps(
      times.map((scheduledTime, i) => ({ ...row, id: String(i), scheduledTime })),
      2
    )
    assert.equal(
      Date.parse(adjusted[1].scheduledTime) - Date.parse(adjusted[0].scheduledTime),
      7200000
    )
  } finally {
    if (original === undefined) delete process.env.TZ
    else process.env.TZ = original
  }
})
test('alignment and gap repair affect pending schedules only, grouped by Page', () => {
  const timed = { publishMode: 'schedule', scheduledTime: '2099-01-01T13:00:00.000Z' }
  const rows = [
    post('a', timed),
    post('b', timed),
    post('c', { ...timed, targetPageId: '200' }),
    post('d', { publishMode: 'draft' }),
    post('e'),
    post('f', { ...timed, status: 'failed' })
  ]
  assert.equal(Schedule.detectScheduleConflicts(rows).conflicts.length, 1)
  const adjusted = Schedule.resolveConflictsWithSmartGaps(rows, 3)
  assert.equal(
    Date.parse(adjusted[1].scheduledTime) - Date.parse(adjusted[0].scheduledTime),
    10800000
  )
  assert.deepEqual(adjusted.slice(2), rows.slice(2))
  const aligned = Schedule.alignToPeakHours(rows, ['12:00', '14:00'])
  assert.deepEqual(aligned.slice(3), rows.slice(3))
  assert.throws(() => Schedule.alignToPeakHours(rows, ['25:00']))
})
test('browser preference rejects missing paths and unrelated websites', async () => {
  assert.equal(BrowserFinder.findBestBrowser(path.join(root, 'missing.exe')), null)
  assert.equal(BrowserFinder.findBestBrowser(root), null)
  await assert.rejects(BrowserFinder.open('https://facebook.com.example.org/'), /Unsupported/)
})
test('external tools are discovered independently in separate directories', () => {
  const original = process.env.PATH
  const files = ['ffprobe', 'yt-dlp', 'ffmpeg'].map((name) =>
    fixture('tools/' + name + '/' + name + (process.platform === 'win32' ? '.exe' : ''))
  )
  for (const f of files) fs.chmodSync(f, 0o700)
  try {
    for (let mask = 0; mask < 8; mask++) {
      const available = files.filter((_, index) => mask & (1 << index))
      process.env.PATH = available.map((f) => path.dirname(f)).join(path.delimiter)
      const tools = BinResolver.getBinaries()
      assert.deepEqual(
        [tools.ffprobePath, tools.ytDlpPath, tools.ffmpegPath],
        files.map((file) => (available.includes(file) ? file : undefined))
      )
    }
  } finally {
    process.env.PATH = original
  }
})
test('download routing uses the actual HTTPS hostname', () => {
  for (const url of [
    'https://example.org/?youtube.com',
    'https://notyoutube.com',
    'http://www.tiktok.com',
    'invalid'
  ])
    assert.equal(VideoDownloaderService.detectPlatform(url), 'unsupported')
  assert.equal(VideoDownloaderService.detectPlatform('https://youtu.be/fixture'), 'youtube')
  assert.equal(TikTokMonitorService.normalizeTikTokUrl('https://example.org/@demo').username, '')
  assert.equal(TikTokMonitorService.normalizeTikTokUrl('@Demo').username, 'demo')
})
test('folder scans only use assigned media and leave broken files untouched', async () => {
  const file = fixture('media/good.mp4'),
    bad = fixture('media/broken.mp4', 'bad'),
    bytes = fs.readFileSync(file)
  store.saveSettings({ lastVideoFolder: path.dirname(file) })
  assert.equal(AutoPilotFeederService.replenishQueue(store).replenishedCount, 0)
  store.updatePage(profile.id, page.id, { videoFolder: path.dirname(file) })
  assert.equal(AutoPilotFeederService.replenishQueue(store).replenishedCount, 1)
  assert.equal(store.getQueue()[0].publishMode, 'draft')
  assert.equal(AutoPilotFeederService.replenishQueue(store).replenishedCount, 0)
  assert.ok(!MediaDoctorService.validateMediaFile(bad).isValid)
  assert.ok(fs.existsSync(bad))
  assert.equal((await MediaIndex.getFileHash(file)).length, 64)
  assert.deepEqual(fs.readFileSync(file), bytes)
})
test('archive only copies a confirmed last reference without overwriting', () => {
  const file = fixture('original.mp4'),
    item = post('f', { videoPath: file, postType: 'video', outcome: 'published' }),
    copy = path.join(root, '_Used', 'original.mp4')
  archivePublished(item, store)
  assert.ok(!fs.existsSync(copy))
  store.saveSettings({ usedMediaArchiveEnabled: true })
  store.addToQueue(post('b', { videoPath: file, postType: 'video' }))
  archivePublished(item, store)
  assert.ok(!fs.existsSync(copy))
  store.clearQueue()
  archivePublished({ ...item, outcome: 'submitted' }, store)
  assert.ok(!fs.existsSync(copy))
  archivePublished(item, store)
  assert.deepEqual(fs.readFileSync(copy), fs.readFileSync(file))
  assert.throws(() => archivePublished(item, store))
})
test('token mismatch fails and disconnect clears in-process authorization', async () => {
  global.fetch = async () => json({ id: '200', name: 'Demo' })
  await assert.rejects(PageApi.connect('100', 'fixture'), /does not match/)
  assert.deepEqual(PageApi.connected(), [])
  await connect()
  assert.ok(!fs.readFileSync(db, 'utf8').includes('fixture'))
  PageApi.clear('100')
  assert.throws(() => PageApi.validate(post('q'), '100'))
})
test('draft-only and cancelled starts never submit', async () => {
  await connect()
  let calls = 0
  global.fetch = async () => {
    calls++
    return json({ id: '1' })
  }
  store.addToQueue(post('draft', { publishMode: 'draft' }))
  assert.ok(!(await Queue.startQueue(windowStub)))
  dialog.showMessageBox = async () => ({ response: 0 })
  store.addToQueue(post('x'))
  assert.ok(!(await Queue.startQueue(windowStub)))
  assert.equal(calls, 0)
})
test('confirmed text post moves to history and counts exactly once', async () => {
  await connect()
  let sent
  global.fetch = async (url, options) => {
    sent = { url, options }
    return json({ id: '100_101' })
  }
  store.addToQueue([post('a'), post('b')])
  assert.ok(await Queue.startQueue(windowStub, 'b'))
  await settled()
  assert.match(sent.url, /\/100\/feed$/)
  assert.equal(sent.options.body.get('message'), post('b').caption + ' #news')
  assert.equal(store.getTodayPublishCount('100'), 1)
  assert.equal(store.getQueue()[0].id, 'a')
  assert.equal(store.getHistory()[0].id, 'b')
  assert.throws(() => store.addToQueue(post('b')))
})
test('future jobs wait, pause and stop without submitting or approving new rows', async () => {
  await connect()
  store.addToQueue(post('f', { publishMode: 'schedule', scheduledTime: '2099-02-01T12:00:00Z' }))
  assert.ok(await Queue.startQueue(windowStub))
  assert.ok(Queue.getStatus().isResting)
  store.addToQueue(post('new'))
  Queue.pauseQueue()
  assert.ok(Queue.isQueuePaused())
  Queue.resumeQueue()
  Queue.stopQueue()
  await settled()
  assert.ok(store.getQueue().every((p) => p.status === 'idle'))
})
test('server rejection is retryable, unknown outcomes require manual review', async () => {
  await connect()
  store.addToQueue(post('a'))
  global.fetch = async () => json({}, 403)
  await Queue.startQueue(windowStub)
  await settled()
  assert.equal(store.getQueue()[0].status, 'failed')
  store.retryQueueItem('a')
  global.fetch = networkOff
  await Queue.startQueue(windowStub)
  await settled()
  assert.equal(store.getQueue()[0].status, 'review')
  store.retryAllFailed()
  assert.throws(() => store.retryQueueItem('a'))
  assert.ok(!(await Queue.startQueue(windowStub)))
  assert.equal(store.getHistory().length, 0)
})
test('stopping during submission places the item in review', async () => {
  await connect()
  global.fetch = async (_, opts) =>
    new Promise((_, reject) =>
      opts.signal.addEventListener('abort', () => reject(new Error('stopped')))
    )
  store.addToQueue(post('x'))
  await Queue.startQueue(windowStub)
  Queue.emergencyStop()
  await settled()
  assert.equal(store.getQueue()[0].status, 'review')
  assert.equal(store.getTodayPublishCount('100'), 0)
})
test('the circuit breaker blocks a new run until reset', async () => {
  store.saveSettings({ maxConsecutiveFailures: 1 })
  store.addToQueue(post('x'))
  await Queue.startQueue(windowStub)
  await settled()
  assert.ok(Queue.getCircuitBreakerStatus().isTripped)
  store.retryAllFailed()
  assert.ok(!(await Queue.startQueue(windowStub)))
  Queue.resetCircuitBreaker()
  assert.ok(!Queue.getCircuitBreakerStatus().isTripped)
})
test('interrupted rows are held after restart, without automatic replay', () => {
  for (const status of ['sharing', 'uploading', 'editing']) {
    store.addToQueue(post(status))
    store.updateQueueItem(status, { status })
  }
  store.reloadFromDisk()
  const report = CrashRecoveryService.initialize(windowStub)
  assert.equal(report.autoResumed, false)
  assert.equal(report.recoveredCount, 3)
  assert.ok(store.getQueue().every((row) => row.status === 'review'))
  assert.equal(CrashRecoveryService.dismissReport(), true)
  assert.equal(CrashRecoveryService.getLastReport(), null)
  store.reloadFromDisk()
  assert.ok(store.getQueue().every((row) => row.status === 'review'))
  assert.equal(CrashRecoveryService.initialize(windowStub), null)
  assert.equal(Queue.isQueueRunning(), false)
})
test('mock photo, video and Reel calls require receipts and published video state', async () => {
  await connect()
  const file = fixture('clip.mp4'),
    signal = new AbortController().signal
  const results = [
    { post_id: '100_10' },
    { id: '20' },
    { published: false },
    { video_id: '30', upload_url: 'https://rupload.facebook.com/video' },
    { success: true },
    { success: true },
    { published: true }
  ]
  const urls = []
  global.fetch = async (url, options) => {
    urls.push(url)
    assert.equal(options.redirect, 'error')
    return json(results.shift())
  }
  assert.equal(
    (
      await PageApi.publish(
        post('a', {
          postType: 'image',
          imagePaths: [path.resolve(__dirname, '../resources/icon.png')]
        }),
        '100',
        signal
      )
    ).confirmed,
    true
  )
  assert.equal(
    (await PageApi.publish(post('b', { postType: 'video', videoPath: file }), '100', signal))
      .confirmed,
    false
  )
  assert.equal(
    (await PageApi.publish(post('c', { postType: 'reel', videoPath: file }), '100', signal))
      .confirmed,
    true
  )
  assert.equal(urls.length, 7)
  assert.match(urls[4], /^https:\/\/rupload\.facebook\.com\//)
})
test('integration tests surface provider errors', async () => {
  global.fetch = async () => json({}, 403)
  assert.equal(
    (await Discord.sendTestNotification('https://discord.com/api/webhooks/123/example')).success,
    false
  )
  assert.equal((await Telegram.sendTestNotification('123:example', '100')).success, false)
})
test('all renderer invocations are backed by unique IPC handlers', () => {
  const channels = (file, re) =>
    [...fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8').matchAll(re)].map(
      (m) => m[1]
    )
  const main = channels('main/ipc/handlers.ts', /ipcMain\.handle\(\s*'([^']+)'/g)
  const bridge = channels('preload/index.ts', /ipcRenderer\.invoke\(\s*'([^']+)'/g)
  assert.ok(bridge.length > 50)
  assert.equal(main.length, new Set(main).size)
  assert.deepEqual(new Set(bridge), new Set(main))
})

test('folder scans distinguish equal basenames and ignore the wrong media type', () => {
  const one = fixture('first/shared.mp4'),
    two = fixture('second/shared.mp4')
  fixture('first/ignore.gif', 'GIF89a')
  store.updatePage(profile.id, page.id, { videoFolder: path.dirname(one) })
  const other = store.addPageToProfile(profile.id, { name: 'Demo', metaUrl: url('200') })
  store.updatePage(profile.id, other.id, { videoFolder: path.dirname(two) })
  assert.equal(AutoPilotFeederService.replenishQueue(store).replenishedCount, 2)
  assert.deepEqual(new Set(store.getQueue().map((p) => p.videoPath)), new Set([one, two]))
})
test('only approved rows can run if input changes during confirmation', async () => {
  await connect()
  let calls = 0
  global.fetch = async () => {
    calls++
    return json({ id: '10' })
  }
  store.addToQueue(post('a'))
  dialog.showMessageBox = async () => {
    assert.ok(Queue.isBusy())
    store.updateQueueItem('a', { caption: 'changed' })
    store.addToQueue(post('new'))
    return { response: 1 }
  }
  await Queue.startQueue(windowStub)
  await settled()
  assert.equal(calls, 0)
  dialog.showMessageBox = async () => {
    Queue.stopQueue()
    return { response: 1 }
  }
  assert.equal(await Queue.startQueue(windowStub), false)
  assert.equal(calls, 0)
})
test('a pending Page connection cannot return after a reset', async () => {
  global.fetch = async () => json({ id: '100', name: 'Demo' })
  const pending = PageApi.connect('100', 'fixture')
  PageApi.clear()
  await assert.rejects(pending, /changed/)
  assert.deepEqual(PageApi.connected(), [])
})
test('manual and scheduled channel checks share a daily quota and lock', async (t) => {
  const creator = {
    id: 'channel',
    username: 'demo',
    isEnabled: true,
    dailyLimit: 1,
    downloadedVideoIds: [],
    targetPageId: page.id,
    targetPageName: 'Demo',
    publishMode: 'queue'
  }
  store.addMonitoredCreator(creator)
  store.updatePage(profile.id, page.id, { name: 'New name' })
  const file = fixture('sync.mp4')
  const preview = t.mock.method(TikTokMonitorService, 'fetchCreatorPreview', async () => ({
    success: true,
    latestVideo: { id: 'v1', url: 'https://www.tiktok.com/@demo/video/1', title: 'Local' }
  }))
  t.mock.method(VideoDownloaderService, 'downloadVideo', async () => ({
    success: true,
    savedPath: file
  }))
  const first = TikTokMonitorService.syncCreator('channel')
  assert.ok(!(await TikTokMonitorService.syncCreator('channel')).success)
  assert.equal((await first).newVideosCount, 1)
  assert.equal((await TikTokMonitorService.syncCreator('channel')).skippedCount, 1)
  assert.equal(preview.mock.callCount(), 1)
  store.reloadFromDisk()
  assert.equal(store.getMonitoredCreators()[0].syncedTodayCount, 1)
  assert.equal(store.getQueue().length, 1)
  assert.equal(store.getQueue()[0].targetPageName, 'New name')
  assert.equal(store.getQueue()[0].publishMode, 'draft')
  store.updateMonitoredCreator('channel', { isEnabled: false })
  assert.equal((await TikTokMonitorService.syncCreator('channel')).success, false)
})
test('a failed channel commit persists neither the counter nor the post', (t) => {
  store.addMonitoredCreator({
    id: 'a',
    username: 'sample',
    isEnabled: true,
    targetPageId: '100',
    targetPageName: 'Demo',
    dailyLimit: 1,
    downloadedVideoIds: []
  })
  store.getMonitoredCreators()
  const rename = t.mock.method(fs, 'renameSync', () => {
    throw new Error('disk full')
  })
  try {
    assert.throws(() => store.queueCreatorSync('a', '1', post('item')), /Could not save/)
  } finally {
    rename.mock.restore()
  }
  assert.equal(store.getQueue().length, 0)
  assert.equal(store.getMonitoredCreators()[0].syncedTodayCount, 0)
  store.reloadFromDisk()
  assert.equal(store.getQueue().length, 0)
  assert.equal(store.getMonitoredCreators()[0].downloadedVideoIds.length, 0)
})
test('CSV date validation runs before any normalization in the UI', () => {
  const csv = path.join(root, 'invalid-date.csv')
  fs.writeFileSync(csv, 'PostType,PublishMode,ScheduleDateTime\ntext,schedule,2099-02-30T11:30')
  assert.throws(() => CsvService.importCampaignFromCsv(csv), /Invalid schedule/)
})
test('browser launch uses one argument and never invokes a shell', async (t) => {
  const { EventEmitter } = require('node:events')
  const cp = require('node:child_process')
  const fakePath = path.join(root, 'browser')
  t.mock.method(BrowserFinder, 'findBestBrowser', () => ({ executablePath: fakePath }))
  const launch = t.mock.method(cp, 'spawn', () => {
    const child = new EventEmitter()
    child.unref = () => {}
    queueMicrotask(() => child.emit('spawn'))
    return child
  })
  const link = 'https://business.facebook.com/latest/home?asset_id=100&business_id=9'
  assert.ok(await BrowserFinder.open(link))
  const [exe, args, options] = launch.mock.calls[0].arguments
  assert.equal(exe, fakePath)
  assert.deepEqual(args, [link])
  assert.equal(options.shell, false)
})
test(
  'browser discovery handles a missing default and a custom install on Windows',
  { skip: process.platform !== 'win32' },
  (t) => {
    const keys = ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA']
    const original = keys.map((k) => process.env[k])
    const base = path.join(root, 'browser fixtures')
    try {
      keys.forEach((k) => (process.env[k] = base))
      assert.equal(BrowserFinder.findBestBrowser(), null)
      const custom = fixture('browser fixtures/Custom 漢/chrome.exe', 'MZ')
      assert.equal(BrowserFinder.findBestBrowser(custom).executablePath, custom)
      for (const file of [
        base,
        fixture('browser fixtures/unrelated.exe', 'MZ'),
        fixture('browser fixtures/firefox.exe', 'text')
      ])
        assert.equal(BrowserFinder.findBestBrowser(file), null)
      store.saveSettings({ browserPath: custom })
      store.saveSettings({ enableAudioChimes: false })
      store.reloadFromDisk()
      assert.equal(store.getSettings().browserPath, custom)
      fixture('browser fixtures/Google/Chrome/Application/chrome.exe', 'MZ')
      assert.equal(BrowserFinder.findBestBrowser().type, 'chrome')
      const edge = fixture('browser fixtures/Microsoft/Edge/Application/msedge.exe', 'MZ')
      assert.equal(BrowserFinder.findBestBrowser().type, 'edge')
      assert.equal(BrowserFinder.getAllInstalledBrowsers().length, 2)
      const access = fs.accessSync
      const locked = t.mock.method(fs, 'accessSync', (file, mode) => {
        if (file === edge) throw new Error('Access denied')
        return access(file, mode)
      })
      assert.equal(BrowserFinder.findBestBrowser(edge), null)
      assert.equal(BrowserFinder.findBestBrowser().type, 'chrome')
      locked.mock.restore()
      assert.equal(BrowserFinder.findBestBrowser(custom).executablePath, custom)
      fs.unlinkSync(custom)
      assert.equal(BrowserFinder.findBestBrowser(store.getSettings().browserPath), null)
      fs.unlinkSync(path.join(base, 'Google/Chrome/Application/chrome.exe'))
      assert.equal(BrowserFinder.findBestBrowser().type, 'edge')
    } finally {
      keys.forEach((k, i) => {
        if (original[i] === undefined) delete process.env[k]
        else process.env[k] = original[i]
      })
    }
  }
)
