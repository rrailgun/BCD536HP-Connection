import React from 'react'
import { streamUrl } from '../api'

const boostSupported = Boolean(window.AudioContext || window.webkitAudioContext) &&
  new URL(streamUrl, window.location.origin).origin === window.location.origin

export function useAudioPlayer(audio) {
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
    if (new URL(streamUrl, window.location.origin).origin !== window.location.origin) {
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
    updateBoost(Number(event.target.value))
  }

  function updateBoost(value) {
    setBoost(value)
    if (gainRef.current) gainRef.current.gain.setTargetAtTime(10 ** (value / 20), audioContextRef.current.currentTime, 0.02)
  }

  function changeVolume(event) {
    const value = Number(event.target.value)
    setVolume(value)
    playerRef.current.volume = Math.min(value, 100) / 100
    const gainDb = Math.max(0, value - 100)
    updateBoost(gainDb)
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

  function handlePlay() {
    wantsPlayback.current = true
    enableBoost()
  }

  function handlePause(event) {
    if (reconnecting.current || event.currentTarget.ended || event.currentTarget.error) return
    wantsPlayback.current = false
    window.clearTimeout(retryTimer.current)
    retryTimer.current = null
    setPlaybackMessage('')
    // Close the live request while paused so it cannot buffer old audio.
    event.currentTarget.load()
  }

  function handlePlaying() {
    if (!wantsPlayback.current) return
    setPlaying(true)
    reconnecting.current = false
    setPlaybackMessage('')
  }

  return {
    playerRef, boost, boostError, boostSupported, volume, playRequested, playing,
    playbackMessage, changeBoost, changeVolume, togglePlayback,
    handlePlay, handlePause, handlePlaying,
  }
}
