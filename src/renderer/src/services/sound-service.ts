/**
 * SoundService: Zero-dependency Web Audio API synthesized audio notifications
 * Generates pleasant, non-intrusive chimes without any external audio asset files.
 */
class SoundServiceClass {
  private ctx: AudioContext | null = null

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      try {
        const AudioCtx = window.AudioContext
        if (AudioCtx) {
          this.ctx = new AudioCtx()
        }
      } catch (e) {
        console.warn('[SoundService] AudioContext not available:', e)
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => null)
    }
    return this.ctx
  }

  /**
   * Play an uplifting major arpeggio chime on successful publish
   */
  public playSuccess(volume = 0.5): void {
    try {
      const ctx = this.getContext()
      if (!ctx) return

      const now = ctx.currentTime
      const vol = Math.max(0, Math.min(1, volume))

      // Master gain node
      const masterGain = ctx.createGain()
      masterGain.gain.setValueAtTime(vol * 0.35, now)
      masterGain.connect(ctx.destination)

      // 3 ascending notes: C5 (523Hz), E5 (659Hz), G5 (784Hz)
      const notes = [
        { freq: 523.25, time: 0, duration: 0.15 },
        { freq: 659.25, time: 0.1, duration: 0.18 },
        { freq: 783.99, time: 0.22, duration: 0.35 }
      ]

      notes.forEach((note) => {
        const osc = ctx.createOscillator()
        const noteGain = ctx.createGain()

        osc.type = 'sine'
        osc.frequency.setValueAtTime(note.freq, now + note.time)

        // Smooth envelope
        noteGain.gain.setValueAtTime(0, now + note.time)
        noteGain.gain.linearRampToValueAtTime(1, now + note.time + 0.03)
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + note.time + note.duration)

        osc.connect(noteGain)
        noteGain.connect(masterGain)

        osc.start(now + note.time)
        osc.stop(now + note.time + note.duration + 0.05)
      })
    } catch (err) {
      console.warn('[SoundService] playSuccess error:', err)
    }
  }

  /**
   * Play a gentle low 2-tone error chime when a post fails
   */
  public playError(volume = 0.5): void {
    try {
      const ctx = this.getContext()
      if (!ctx) return

      const now = ctx.currentTime
      const vol = Math.max(0, Math.min(1, volume))

      const masterGain = ctx.createGain()
      masterGain.gain.setValueAtTime(vol * 0.4, now)
      masterGain.connect(ctx.destination)

      // 2 descending notes: F3 (174Hz), D3 (146Hz)
      const notes = [
        { freq: 174.61, time: 0, duration: 0.2 },
        { freq: 146.83, time: 0.15, duration: 0.35 }
      ]

      notes.forEach((note) => {
        const osc = ctx.createOscillator()
        const noteGain = ctx.createGain()

        osc.type = 'triangle'
        osc.frequency.setValueAtTime(note.freq, now + note.time)

        noteGain.gain.setValueAtTime(0, now + note.time)
        noteGain.gain.linearRampToValueAtTime(1, now + note.time + 0.04)
        noteGain.gain.exponentialRampToValueAtTime(0.001, now + note.time + note.duration)

        osc.connect(noteGain)
        noteGain.connect(masterGain)

        osc.start(now + note.time)
        osc.stop(now + note.time + note.duration + 0.05)
      })
    } catch (err) {
      console.warn('[SoundService] playError error:', err)
    }
  }

  /**
   * Play a clean bell ping on session notice / reminder
   */
  public playNotice(volume = 0.5): void {
    try {
      const ctx = this.getContext()
      if (!ctx) return

      const now = ctx.currentTime
      const vol = Math.max(0, Math.min(1, volume))

      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(880, now) // A5

      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(vol * 0.3, now + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(now)
      osc.stop(now + 0.35)
    } catch (err) {
      console.warn('[SoundService] playNotice error:', err)
    }
  }
}

export const SoundService = new SoundServiceClass()
