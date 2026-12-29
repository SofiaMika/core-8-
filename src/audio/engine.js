import processorSource from './synth.js?raw'
import { Synth } from './synth.js'
import { score } from '../music/score.js'
import { STEP } from '../music/arrangement.js'
import { defaults, limit, applyPatch } from './settings.js'

const initial = () => ({ settings: defaults(), transport: 'idle', error: '' })
const zero = () => ({ seconds: 0, modulation: [] })

export class Engine {
  state = initial()
  frame = zero()
  listeners = new Set()
  displays = new Set()
  session = null
  sequence = 0

  // Only user actions and transport transitions invalidate the main UI.
  // Meter/status subscribers are separate from control state.
  snapshot = () => this.state
  status = () => this.frame
  subscribe = fn => { this.listeners.add(fn); return () => this.listeners.delete(fn) }
  observe = fn => { this.displays.add(fn); return () => this.displays.delete(fn) }
  update(fields) {
    this.state = { ...this.state, ...fields }
    this.listeners.forEach(fn => fn())
  }
  display(frame) {
    this.frame = frame
    this.displays.forEach(fn => fn())
  }

  async attach(session) {
    const ctx = session.context
    const options = () => ({ score, step: STEP, settings: this.state.settings })
    const report = frame => {
      if (session === this.session) this.display(frame)
    }
    if (ctx.audioWorklet && typeof AudioWorkletNode === 'function') {
      const local = location.protocol === 'file:'
      const url = local ? 'data:text/javascript;charset=utf-8,' + encodeURIComponent(processorSource)
        : URL.createObjectURL(new Blob([processorSource], { type: 'text/javascript' }))
      try {
        await ctx.audioWorklet.addModule(url)
        if (session !== this.session) return
        const node = new AudioWorkletNode(ctx, 'core-8', {
          numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: options(),
        })
        node.port.onmessage = e => report(e.data)
        node.onprocessorerror = () => { if (session === this.session) this.fail() }
        session.node = node
        session.send = value => node.port.postMessage(value)
      } catch (error) {
        if (session !== this.session) return
        console.warn('AudioWorklet unavailable, using Web Audio compatibility mode.', error)
      } finally {
        if (!local) URL.revokeObjectURL(url)
      }
    }
    // Non-secure origins and older browsers can lack AudioWorklet.
    if (!session.node) {
      const synth = new Synth(ctx.sampleRate, options())
      const node = ctx.createScriptProcessor(1024, 0, 2)
      node.onaudioprocess = ({ outputBuffer }) => {
        synth.render(outputBuffer.getChannelData(0), outputBuffer.getChannelData(1))
        report(synth.status())
      }
      session.send = value => { synth.settings = value }
      session.node = node
    }
    session.node.connect(session.output).connect(ctx.destination)
  }

  async play() {
    if (['playing', 'starting'].includes(this.state.transport)) return
    const request = ++this.sequence
    this.update({ transport: 'starting', error: '' })
    try {
      if (!this.session) {
        const Context = window.AudioContext || window.webkitAudioContext
        const context = new Context({ latencyHint: 'interactive' })
        const output = context.createGain()
        output.gain.value = 0
        this.session = { context, output }
      }
      const s = this.session
      const resume = s.context.resume()
      s.ready ??= this.attach(s)
      await Promise.all([s.ready, resume])
      if (request !== this.sequence) return
      const { currentTime } = s.context
      s.output.gain.cancelScheduledValues(currentTime)
      s.output.gain.setTargetAtTime(1, currentTime, .003)
      this.update({ transport: 'playing' })
    } catch (error) {
      console.error(error)
      if (request === this.sequence) this.fail()
    }
  }

  pause() {
    const s = this.session
    if (!s || this.state.transport === 'paused') return
    const request = ++this.sequence
    s.output.gain.setTargetAtTime(0, s.context.currentTime, .002)
    this.update({ transport: 'paused' })
    // Suspend the audio clock itself. Sustain, oscillator phases and both
    // feedback paths resume at exactly the sample at which they stopped.
    setTimeout(() => {
      if (request === this.sequence) s.context.suspend().catch(() => {})
    }, 14)
  }

  reset() {
    ++this.sequence
    const old = this.session
    this.session = null
    if (old) {
      old.output.gain.setTargetAtTime(0, old.context.currentTime, .002)
      setTimeout(() => {
        old.node?.disconnect()
        old.node?.port?.close()
        old.context.close().catch(() => {})
      }, 18)
    }
    this.display(zero())
    this.update(initial())
  }
  fail() {
    this.reset()
    this.update({ error: 'Не удалось включить звук. Разрешите воспроизведение в браузере и нажмите Play.' })
  }

  change(patch) {
    const settings = { ...this.state.settings, ...patch }
    this.session?.send?.(settings)
    this.update({ settings })
  }
  channel(index, key, value) {
    const channels = this.state.settings.channels.map((ch, i) =>
      i === index ? { ...ch, [key]: value } : ch)
    this.change({ channels, preset: null })
  }
  octave(step, target = -1) {
    const channels = this.state.settings.channels.map((ch, i) =>
      i < 3 && (target === -1 || i === target)
        ? { ...ch, octave: limit(ch.octave + step, -2, 2) } : ch)
    this.change({ channels })
  }
  effect(key, value) {
    const { fx, preset } = this.state.settings
    this.change({ fx: { ...fx, [key]: value }, preset: key === 'master' ? preset : null })
  }
  togglePart(index) {
    this.change({ parts: this.state.settings.parts.map((value, i) => i === index ? !value : value) })
  }
  patch(name) {
    this.change(applyPatch(this.state.settings, name))
  }
}
export const engine = new Engine()
if (import.meta.hot) import.meta.hot.dispose(() => engine.reset())
