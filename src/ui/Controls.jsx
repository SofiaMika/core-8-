import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { engine } from '../audio/engine.js'
import { ids, limit, names, waves } from '../audio/settings.js'
import down from '../assets/down.svg'
import up from '../assets/up.svg'
import surfaceWave from '../assets/surface-wave.svg'
import deepWave from '../assets/deep-wave.svg'
import stringWave from '../assets/string-wave.svg'

export function Chevron({ direction = 'down' }) {
  return <img className="chevron" src={direction === 'down' ? down : up} alt="" draggable={false} />
}

export function Range({ label, value, onChange, children, style }) {
  return <div className="range" style={{ ...style, '--amount': value + '%' }}>
    <div className="rail">
      <input aria-label={label} type="range" min="0" max="100" step="1" value={value}
        aria-valuetext={value + '%'} onChange={e => onChange(+e.target.value)} />
      {children}
    </div>
    <span className="percent" aria-hidden="true"><span className="mono">{value}%</span></span>
  </div>
}

export function WaveSelect({ index, value }) {
  return <label className="wave">
    <span className="mono">{waves[value]}</span>
    <img alt="" className="chevron" src={[surfaceWave, deepWave, stringWave][index]} />
    <select aria-label={names[index] + ' Wave'} value={value}
      onChange={e => engine.channel(index, 'wave', e.target.value)}>
      {Object.entries(waves).filter(([id]) => index === 2 || id !== 'bow').map(([id, name]) =>
        <option value={id} key={id}>{id === 'triangle' ? 'Треугольник' : name}</option>)}
    </select>
  </label>
}

const signed = value => (value > 0 ? '+' : '') + value
export function Knob({ index, param, value, image, live }) {
  const [dragging, setDragging] = useState(false)
  const drag = useRef(null)
  const pan = param === 'pan'
  const bound = index === 3 ? 600 : pan ? 100 : 50
  const title = pan ? 'Pan' : 'Detune'
  const display = pan ? (value === 0 ? 'C' : Math.abs(value) + (value > 0 ? 'R' : 'L')) : signed(value) + '¢'
  const set = amount => engine.channel(index, param, limit(Math.round(amount), -bound, bound))
  function start(e) {
    if (e.button !== 0 || drag.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus({ preventScroll: true })
    drag.current = { x: e.clientX, y: e.clientY, value, id: e.pointerId }
    setDragging(true)
  }
  function move(e) {
    const origin = drag.current
    if (!origin || origin.id !== e.pointerId) return
    const distance = (origin.y - e.clientY) + (e.clientX - origin.x)
    set(origin.value + distance * bound / (e.shiftKey ? 480 : 96))
  }
  function end() {
    drag.current = null
    setDragging(false)
  }
  function key(e) {
    const step = e.shiftKey ? 1 : Math.ceil(bound / 50)
    const next = {
      ArrowUp: value + step, ArrowRight: value + step, ArrowLeft: value - step, ArrowDown: value - step,
      PageUp: value + bound / 5, PageDown: value - bound / 5, Home: -bound, End: bound, '0': 0, Enter: 0,
    }[e.key]
    if (typeof next === 'number') { e.preventDefault(); set(next) }
  }
  const rotation = limit((dragging ? value : live ?? value) / bound, -1, 1) * 145
  return <div className={'knob' + (dragging ? ' dragging' : '')} tabIndex={0} role="slider"
    aria-label={names[index] + ' ' + title} aria-valuemin={-bound} aria-valuemax={bound}
    aria-valuenow={value} aria-valuetext={display} aria-orientation="vertical"
    title="Тяните вверх или вниз. Двойной щелчок сбрасывает значение"
    onKeyDown={key} onPointerDown={start} onPointerMove={move}
    onLostPointerCapture={end} onDoubleClick={() => set(0)}>
    <img className="dial" alt="" src={image} style={{ transform: 'rotate(' + rotation + 'deg)' }} draggable={false} />
    <span className="dial-title">{title}</span>
    <span className="dial-value">{display}</span>
  </div>
}

export function useFrame(active = true) {
  return useSyncExternalStore(active ? engine.observe : idle, active ? engine.status : noFrame)
}
const idle = () => () => {}
const noFrame = () => null

// A light dismiss popover attached to the associated panel. Focus returns
// to its opener on Escape, and tabbing away closes it without trapping focus.
export function Popover({ label, trigger, children, className = '' }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const toggle = useRef(null)
  useEffect(() => {
    if (!open) return
    const outside = e => { if (!root.current?.contains(e.target)) setOpen(false) }
    function escape(e) {
      if (e.key === 'Escape') { setOpen(false); toggle.current?.focus() }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return <div className={'popup ' + className} ref={root}>
    <button className="opener" ref={toggle} aria-label={label} title={label}
      onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={open ? id : undefined}>
      {trigger}<Chevron direction={open ? 'up' : 'down'} />
    </button>
    {open && <div className="popover" id={id} role="group" aria-label={label}>{children}</div>}
  </div>
}

export function Octaver({ channels }) {
  const values = channels.slice(0, 3).map(ch => ch.octave)
  const value = values.every(n => n === values[0]) ? signed(values[0]) : '±'
  return <section className="octaver">
    <h2>Octaver</h2>
    <div className="octave-keys">
      {[1, -1].map(delta => <button className="key cyan" key={delta}
        aria-label={delta === 1 ? 'Octave up' : 'Octave down'}
        title={delta === 1 ? 'Три синтезатора на октаву выше' : 'Три синтезатора на октаву ниже'}
        disabled={values.every(v => v === 2 * delta)} onClick={() => engine.octave(delta)}>
        <Chevron direction={delta === 1 ? 'up' : 'down'} />
      </button>)}
      <Popover className="octave-menu" label="Октавы по партиям" trigger={<span>{value}</span>}>
        <h3>Octaver</h3>
        {values.map((n, i) => <div className="menu-row" key={ids[i]}>
          <span>{names[i]}</span>
          <button disabled={n <= -2} aria-label={names[i] + ' octave down'} onClick={() => engine.octave(-1, i)}>−</button>
          <output>{signed(n)}</output>
          <button disabled={n >= 2} aria-label={names[i] + ' octave up'} onClick={() => engine.octave(1, i)}>+</button>
        </div>)}
      </Popover>
    </div>
  </section>
}
