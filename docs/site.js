const video = document.querySelector('video')
const play = document.querySelector('#play')
const chapter = document.querySelector('#chapter')
const marks = Array.from(chapter.options, (option) => Number(option.value))
const requested = Number(new URLSearchParams(location.search).get('t'))
if (marks.includes(requested)) chapter.value = String(requested)

function start() {
  play.hidden = true
  video.controls = true
  video.currentTime = Number(chapter.value)
  video.play().catch((error) => {
    if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') {
      document.querySelector('#error').hidden = false
    }
  })
}

// Leave the native player and links available if JavaScript is disabled.
video.controls = false
play.hidden = false
chapter.disabled = false
play.addEventListener('click', () => {
  start()
  video.focus({ preventScroll: true })
})
chapter.addEventListener('change', start)
video.addEventListener('play', () => {
  play.hidden = true
  video.controls = true
})
video.addEventListener('timeupdate', () => {
  if (document.activeElement !== chapter && !video.seeking) {
    chapter.selectedIndex = marks.findLastIndex((time) => time <= video.currentTime)
  }
})
video.addEventListener('ended', () => {
  chapter.selectedIndex = 0
  play.hidden = false
  video.controls = false
  play.querySelector('b').textContent = 'Replay demo'
})

const screenshot = document.querySelector('#screen')
const links = document.querySelectorAll('.steps a')
for (const link of links) {
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    for (const item of links) item.removeAttribute('aria-current')
    link.setAttribute('aria-current', 'step')
    document.querySelector('#full').href = link.href
    screenshot.src = link.href
    screenshot.alt = link.dataset.alt
    document.querySelector('#detail').textContent = screenshot.alt
  })
}
