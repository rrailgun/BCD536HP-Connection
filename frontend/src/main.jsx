import React from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

const apiBase = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? ''
const streamUrl = `${apiBase}/api/v1/audio/stream`
const accessible = /^\/accessible\/?$/.test(window.location.pathname)
const boostSupported = Boolean(window.AudioContext || window.webkitAudioContext) &&
  new URL(streamUrl, window.location.origin).origin === window.location.origin

function App() {
  const [audio, setAudio] = React.useState(null)
  const [display, setDisplay] = React.useState(null)
  const [history, setHistory] = React.useState([])
  const [error, setError] = React.useState('')
  const [playbackMessage, setPlaybackMessage] = React.useState('')
  const playerRef = React.useRef(null)
  const audioContextRef = React.useRef(null)
  const gainRef = React.useRef(null)
  const [boost, setBoost] = React.useState(0)
  const [boostError, setBoostError] = React.useState('')
  const [volume, setVolume] = React.useState(100)
  const [playRequested, setPlayRequested] = React.useState(false)
  const [playing, setPlaying] = React.useState(false)

  function enableBoost() {
    if (new URL(`${apiBase}/api/v1/audio/stream`, window.location.origin).origin !== window.location.origin) {
      setBoostError('Audio boost requires the frontend and API to share an origin.')
      return
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) {
      setBoostError('Audio boost is unavailable in this browser.')
      return
    }
    try {
      if (!audioContextRef.current) {
        const context = new AudioContext()
        const gain = context.createGain()
        const source = context.createMediaElementSource(playerRef.current)
        source.connect(gain)
        gain.connect(context.destination)
        gain.gain.value = 10 ** (boost / 20)
        audioContextRef.current = context
        gainRef.current = gain
      }
      audioContextRef.current.resume().catch(() => setBoostError('Audio boost could not start.'))
    } catch {
      setBoostError('Audio boost is unavailable in this browser.')
    }
  }

  function changeBoost(event) {
    const value = Number(event.target.value)
    setBoost(value)
    if (gainRef.current) gainRef.current.gain.setTargetAtTime(10 ** (value / 20), audioContextRef.current.currentTime, 0.02)
  }

  function changeVolume(event) {
    const value = Number(event.target.value)
    setVolume(value)
    playerRef.current.volume = Math.min(value, 100) / 100
    const gainDb = Math.max(0, value - 100)
    setBoost(gainDb)
    if (gainRef.current) gainRef.current.gain.setTargetAtTime(10 ** (gainDb / 20), audioContextRef.current.currentTime, 0.02)
  }

  function togglePlayback() {
    const player = playerRef.current
    if (wantsPlayback.current) {
      wantsPlayback.current = false
      reconnecting.current = false
      window.clearTimeout(retryTimer.current)
      retryTimer.current = null
      setPlayRequested(false)
      setPlaying(false)
      setPlaybackMessage('')
      player.pause()
      player.load()
      return
    }
    wantsPlayback.current = true
    setPlayRequested(true)
    setPlaybackMessage('Connecting audio…')
    if (boostSupported) enableBoost()
    player.play().catch((error) => {
      if (!wantsPlayback.current || error.name === 'AbortError') return
      if (error.name === 'NotAllowedError') {
        wantsPlayback.current = false
        setPlayRequested(false)
        setPlaybackMessage('Press Play to resume audio.')
        return
      }
      reconnecting.current = true
      setPlaybackMessage('Reconnecting audio…')
      retryPlayback.current?.()
    })
  }
  const wantsPlayback = React.useRef(false)
  const reconnecting = React.useRef(false)
  const retryTimer = React.useRef(null)
  const audioAvailable = React.useRef(false)
  const retryPlayback = React.useRef(null)

  React.useEffect(() => {
    let active = true
    const player = playerRef.current

    function scheduleRetry() {
      if (!active || !wantsPlayback.current || !audioAvailable.current || retryTimer.current) return
      retryTimer.current = window.setTimeout(() => {
        retryTimer.current = null
        if (!active || !wantsPlayback.current || !audioAvailable.current) return
        reconnecting.current = true
        setPlaybackMessage('Reconnecting audio…')
        player.load()
        player.play().then(() => {
          if (!active || !wantsPlayback.current) return
          reconnecting.current = false
          setPlaybackMessage('')
        }).catch((error) => {
          if (!active || !wantsPlayback.current) return
          if (error.name === 'NotAllowedError') {
            reconnecting.current = false
            wantsPlayback.current = false
            setPlayRequested(false)
            setPlaying(false)
            setPlaybackMessage('Press play to resume audio.')
          } else {
            scheduleRetry()
          }
        })
      }, 2000)
    }

    retryPlayback.current = scheduleRetry
    function interrupted() {
      if (!wantsPlayback.current) return
      setPlaying(false)
      reconnecting.current = true
      setPlaybackMessage('Reconnecting audio…')
      scheduleRetry()
    }
    function stayLive() {
      if (!wantsPlayback.current || reconnecting.current || player.paused || !player.buffered.length) return
      const liveEdge = player.buffered.end(player.buffered.length - 1)
      if (liveEdge - player.currentTime <= 8) return
      try {
        player.currentTime = Math.max(player.buffered.start(player.buffered.length - 1), liveEdge - 1)
      } catch {
        interrupted()
      }
    }
    player.addEventListener('timeupdate', stayLive)
    player.addEventListener('ended', interrupted)
    player.addEventListener('error', interrupted)
    return () => {
      active = false
      retryPlayback.current = null
      window.clearTimeout(retryTimer.current)
      retryTimer.current = null
      player.removeEventListener('timeupdate', stayLive)
      player.removeEventListener('ended', interrupted)
      player.removeEventListener('error', interrupted)
    }
  }, [])

  React.useEffect(() => {
    audioAvailable.current = audio?.audio_connected === true
    if (audio?.audio_connected === false && wantsPlayback.current) {
      reconnecting.current = true
      setPlaybackMessage('Reconnecting audio…')
    }
    if (audioAvailable.current && reconnecting.current) retryPlayback.current?.()
  }, [audio?.audio_connected])

  React.useEffect(() => {
    let active = true
    let socket
    let timer
    function connect() {
      const url = new URL(`${apiBase}/api/v1/scanner/state`, window.location.origin)
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
      socket = new WebSocket(url)
      socket.onmessage = (event) => {
        if (!active) return
        const state = JSON.parse(event.data)
        setAudio(state.audio)
        setDisplay(state.display)
        setHistory(state.history ?? [])
        setError('')
      }
      socket.onclose = () => {
        if (!active) return
        setAudio(null)
        setDisplay(null)
        setError('Reconnecting to the API…')
        timer = window.setTimeout(connect, 3000)
      }
      socket.onerror = () => socket.close()
    }
    connect()
    return () => {
      active = false
      window.clearTimeout(timer)
      socket?.close()
    }
  }, [])

  if (accessible) {
    const volumeText = volume <= 100 ? `${volume} percent` : `100 percent, plus ${volume - 100} decibels boost`
    return (
      <main className="shell accessible-player">
        <h1>Live scanner audio</h1>
        <audio
          ref={playerRef}
          hidden
          preload="none"
          src={streamUrl}
          onPlaying={() => {
            if (!wantsPlayback.current) return
            setPlaying(true)
            reconnecting.current = false
            setPlaybackMessage('')
          }}
        />
        <button type="button" onClick={togglePlayback}>{playRequested ? 'Pause' : 'Play'}</button>
        <div className="accessible-volume">
          <label htmlFor="accessible-volume">Volume</label>
          <input id="accessible-volume" type="range" min="0" max={boostSupported ? 124 : 100} step="1"
            value={volume} aria-valuetext={volumeText} aria-describedby="volume-help" onChange={changeVolume} />
          <span aria-hidden="true">{volumeText}</span>
          <p id="volume-help">Use the arrow keys to adjust volume. {boostSupported ? 'Above 100 percent adds up to 24 decibels of boost.' : 'Audio boost is unavailable.'}</p>
        </div>
        <p role="status">{playbackMessage || (playing ? 'Playing' : audio?.audio_connected === false ? 'Paused. Audio unavailable.' : 'Paused')}</p>
        {boostError && <p role="alert">{boostError}</p>}
      </main>
    )
  }

  return (
    <main className="shell">
      {error && <p role="alert" className="error">{error}</p>}
      <section className="console" aria-label="Scanner console">
        <div className="console-heading">
          <h1><span>Uniden</span> BCD536HP</h1>
          <span className={`connection ${display?.connected ? 'online' : ''}`}>
            <i />{display?.connected ? 'Connected' : 'Offline'}
          </span>
        </div>
        <div className="display-bezel">
          <div className="radio-lcd" aria-label="Live scanner display">
            {display?.connected
              ? display.lines.map((line, index) => <div key={index}>{line || ' '}</div>)
              : <div className="display-placeholder">Scanner display offline</div>}
          </div>
        </div>
        <div className="radio-metrics">
          <div className="metric">
            <span>Frequency</span>
            <strong>{display?.frequency?.trim() || '—'}</strong>
          </div>
          <div className="metric">
            <span>Signal</span>
            <div className="signal-bars" aria-label={display?.signal == null ? 'Signal unavailable' : `Signal ${display.signal} of 5`}>
              {[1, 2, 3, 4, 5].map(level => <i key={level} className={level <= (display?.signal ?? 0) ? 'filled' : ''} />)}
              <span className="signal-value">{display?.signal == null ? '—' : `${display.signal}/5`}</span>
            </div>
          </div>
          <div className="metric">
            <span>Receive status</span>
            <strong className={display?.receiving ? 'receiving' : ''}>{display?.receiving === true ? 'Receiving' : display?.receiving === false ? 'Muted' : '—'}</strong>
          </div>
        </div>
        <div className="playback">
          <div className="playback-header">
            <h2>Live audio</h2>
            <div className="status" role="status">
              <span className={`connection ${audio?.audio_connected ? 'online' : ''}`}>
                <i />{audio?.audio_connected ? 'Available' : 'Offline'}
              </span>
              {audio && <span className="listener-count">{audio.listeners} {audio.listeners === 1 ? 'listener' : 'listeners'}</span>}
            </div>
          </div>
          <audio
            ref={playerRef}
            controls
            preload="none"
            aria-label="Live scanner audio"
            src={streamUrl}
            onPlay={() => { wantsPlayback.current = true; enableBoost() }}
            onPause={(event) => {
              if (reconnecting.current || event.currentTarget.ended || event.currentTarget.error) return
              wantsPlayback.current = false
              window.clearTimeout(retryTimer.current)
              retryTimer.current = null
              setPlaybackMessage('')
              // Close the live request while paused so it cannot buffer old audio.
              event.currentTarget.load()
            }}
          />
          <div className="boost-control">
            <label htmlFor="audio-boost">Audio boost</label>
            <input id="audio-boost" type="range" min="0" max="24" step="1" value={boost} onChange={changeBoost} />
            <output htmlFor="audio-boost">+{boost} dB</output>
          </div>
          {boostError && <p className="playback-message" role="status">{boostError}</p>}
          {playbackMessage && <p className="playback-message" role="status">{playbackMessage}</p>}
        </div>
      </section>
      <section className="console history" aria-label="Recent transmissions">
        <h2>Recent transmissions</h2>
        {history.length === 0
          ? <p className="empty-history">No transmissions received yet.</p>
          : <ul>{history.map((entry, index) => (
              <li key={`${entry.started_at}-${index}`}>
                <div>
                  <strong>{entry.channel || entry.talkgroup || entry.frequency || 'Unknown channel'}</strong>
                  <span>{[entry.department, entry.frequency].filter(Boolean).join(' · ')}</span>
                </div>
                <time dateTime={entry.started_at}>{new Date(entry.started_at).toLocaleTimeString()}</time>
              </li>
            ))}</ul>}
      </section>
    </main>
  )
}

if (accessible) document.title = 'Live Scanner Audio'
createRoot(document.getElementById('root')).render(<App />)
