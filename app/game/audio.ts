export class CombatAudio {
  private context: AudioContext | null = null
  enabled = true
  unlock() { try { this.context ??= new AudioContext(); void this.context.resume().catch(() => {}) } catch { /* Audio is optional. */ } }
  play(kind: 'shot' | 'missile' | 'impact' | 'end', enemy = false) {
    if (!this.enabled || !this.context || this.context.state !== 'running') return
    const ctx = this.context, start = ctx.currentTime, duration = kind === 'end' ? 1.4 : kind === 'missile' ? .3 : kind === 'impact' ? .16 : .08
    const oscillator = ctx.createOscillator(), gain = ctx.createGain()
    oscillator.type = kind === 'shot' ? 'sawtooth' : 'triangle'
    oscillator.frequency.setValueAtTime(kind === 'shot' ? (enemy ? 90 : 170) : kind === 'missile' ? 320 : 70, start)
    oscillator.frequency.exponentialRampToValueAtTime(22, start + duration)
    gain.gain.setValueAtTime(kind === 'end' ? .18 : enemy ? .025 : .055, start)
    gain.gain.exponentialRampToValueAtTime(.001, start + duration)
    oscillator.connect(gain); gain.connect(ctx.destination); oscillator.start(start); oscillator.stop(start + duration)
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
  }
  dispose() { void this.context?.close().catch(() => {}) }
}
