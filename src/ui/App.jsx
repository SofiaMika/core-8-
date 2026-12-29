import { useEffect, useSyncExternalStore } from 'react'
import { engine } from '../audio/engine.js'
import { ids, names, presets } from '../audio/settings.js'
import { BPM, DURATION, sections, STEP, TITLE } from '../music/arrangement.js'
import { Knob, Octaver, Popover, Range, useFrame, WaveSelect } from './Controls.jsx'
import play from '../assets/play.svg'
import pause from '../assets/pause.svg'
import separator from '../assets/fx-col.svg'

const assets = import.meta.glob('../assets/*.svg', { eager: true, query: '?url', import: 'default' })
const art = (id, part) => assets['../assets/' + id + '-' + part + '.svg']
const colors = ['purple', 'cyan', 'lime']
const time = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' +
  String(Math.floor(s % 60)).padStart(2, '0')

function Progress({ paused }) {
  const { seconds } = useFrame()
  const section = sections.find(part => seconds < part.end * STEP * 16) ?? sections[0]
  return <>
    <div className="clock">
      <span>{section.name}</span>
      <span>{paused ? 'II ' : ''}{time(seconds)} / {time(DURATION)}</span>
    </div>
    <div className="timeline" style={{ width: (seconds / DURATION * 100) + '%' }} />
  </>
}

function Transport({ transport, muted }) {
  const live = transport === 'playing' || transport === 'starting'
  const paused = transport === 'paused'
  return <header className="transport">
    <div className="panel transport-buttons">
      <button aria-label="Play" title="Play · Пробел" aria-pressed={live} onClick={() => engine.play()}>
        <img className="play" src={play} alt="" draggable={false} />
      </button>
      <button aria-label="Pause" title="Pause · Пробел" aria-pressed={paused} onClick={() => engine.pause()}>
        <img className="pause" src={pause} alt="" draggable={false} />
      </button>
    </div>
    <div className={'panel brand' + (paused || live ? ' active' : '')} title={TITLE + ' • ' + BPM + ' BPM'}>
      <h1>CORE-8 Synth</h1>
      {(paused || live) && <Progress paused={paused} />}
    </div>
    <div className="panel utility">
      <button className="key cyan mute" aria-label="Mute All" aria-pressed={muted}
        title={muted ? 'Вернуть звук' : 'Выключить звук без паузы'} onClick={() => engine.change({ muted: !muted })}>
        <span className="mono">{muted ? 'Unmute' : 'Mute All'}</span>
      </button>
      <button className="key cyan" title="Остановить и вернуть исходные настройки" onClick={() => engine.reset()}>
        <span className="mono">Reset</span>
      </button>
    </div>
  </header>
}

function Layer({ index, channel, automated, playing }) {
  const id = ids[index]
  const name = names[index]
  const motion = useFrame(automated && playing)?.modulation[index]
  return <section className={'panel layer ' + id} aria-labelledby={id}>
    <div className="layer-header">
      <h2 id={id}><span className="mono">{name}</span></h2>
      {index < 3 && <WaveSelect index={index} value={channel.wave} />}
      <img className="row-line" src={art(id, 'row')} alt="" />
    </div>
    <div className="parameters">
      <div className="volume">
        <Range label={name + ' Volume'} value={channel.volume} onChange={v => engine.channel(index, 'volume', v)}>
          {motion && <i className="mod" style={{ left: motion.volume + '%' }} />}
        </Range>
        <div className="volume-title">Volume{automated && <span className="auto-indicator">Auto</span>}</div>
      </div>
      {index < 4 && <div className="dials">
        <img className="col-line" src={art(id, 'col')} alt="" />
        {(index === 3 ? ['detune'] : ['detune', 'pan']).map(param =>
          <Knob key={param} index={index} param={param} value={channel[param]}
            image={art(id, 'knob')} live={motion?.[param]} />)}
      </div>}
    </div>
  </section>
}

function Effects({ settings }) {
  const { fx, preset, channels } = settings
  const divider = <img className="fx-line" src={separator} alt="" />
  return <div className="effects panel">
    <section className="filter">
      <h2><span className="mono">Effects</span></h2>
      <span>Filter</span>
      <Range label="Filter" value={fx.filter} onChange={v => engine.effect('filter', v)} />
    </section>
    <div className="fx-sliders">
      {divider}
      {[['master', 'Master Volume'], ['delay', 'Delay'], ['bitcrush', 'Bitcrush']].map(([key, label]) =>
        <div className={'fx-item ' + key} key={key}><span>{label}</span>
          <Range label={label} value={fx[key]} onChange={v => engine.effect(key, v)} />
        </div>)}
    </div>
    <div className="octave-wrap">{divider}<Octaver channels={channels} /></div>
    <section className="presets">
      {divider}
      <h2>Presets</h2>
      {Object.keys(presets).map((name, i) =>
        <button className={'key ' + colors[i]} aria-pressed={preset === name} key={name}
          onClick={() => engine.patch(name)}><span className="mono">{name}</span></button>)}
    </section>
  </div>
}

function Automation({ settings: { auto, parts } }) {
  const count = parts.filter(Boolean).length
  return <section className="automation panel">
    <h2><span className="mono">Automation</span></h2>
    <div className={'switches' + (auto ? ' enabled' : '')}>
      <button className="key purple auto" aria-label="Auto" aria-pressed={auto}
        title="Автоматизировать выбранные партии" onClick={() => engine.change({ auto: !auto })}>
        <span className="mono">Auto</span>
      </button>
      <Popover className="parts-menu" label="Выбрать партии AUTO" trigger={<span>{count}</span>}>
        <h3>Auto <span>{count}/5</span></h3>
        {names.map((name, i) => <label key={name} className="menu-row">
          <input type="checkbox" checked={parts[i]} onChange={() => engine.togglePart(i)} />
          <span>{name}</span>
        </label>)}
        <p>Снятая галочка отключает автоматизацию партии. Партия продолжает звучать.</p>
      </Popover>
    </div>
    <button className="key lime random" title="Изменить тембры, баланс и рисунок арпеджио"
      onClick={() => engine.patch('random')}><span className="mono">Random</span></button>
  </section>
}

export function App() {
  const { settings, transport, error } = useSyncExternalStore(engine.subscribe, engine.snapshot)
  useEffect(() => {
    function onKey(e) {
      if (e.code !== 'Space' || e.altKey || e.ctrlKey || e.metaKey ||
        e.target.closest('button:not(.transport-buttons button), input, select, [role=slider]')) return
      e.preventDefault()
      if (e.repeat) return
      if (engine.snapshot().transport === 'playing') engine.pause()
      else engine.play()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const layers = settings.channels.map((channel, index) =>
    <Layer key={ids[index]} channel={channel} index={index}
      playing={transport === 'playing'} automated={settings.auto && settings.parts[index]} />)
  return <main aria-label={TITLE}>
    <div className="instrument">
      <Transport transport={transport} muted={settings.muted} />
      {error && <div role="alert">{error}</div>}
      <div className="upper">{layers.slice(0, 2)}</div>
      <div className="lower">{layers.slice(2)}</div>
      <div className="footer">
        <Effects settings={settings} />
        <Automation settings={settings} />
      </div>
    </div>
  </main>
}
