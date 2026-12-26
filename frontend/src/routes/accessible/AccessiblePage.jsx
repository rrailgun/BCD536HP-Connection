import React from 'react'
import { LiveAudio } from '../../components/LiveAudio'
import { useAudioPlayer } from '../../hooks/useAudioPlayer'
import { useScannerState } from '../../hooks/useScannerState'
import './accessible.css'

export function AccessiblePage() {
  const { audio } = useScannerState()
  const player = useAudioPlayer(audio)
  const { volume, boostSupported, playRequested, playing, playbackMessage, boostError, togglePlayback, changeVolume } = player

  const volumeText = volume <= 100 ? `${volume} percent` : `100 percent, plus ${volume - 100} decibels boost`
  return (
    <main className="shell accessible-player">
      <h1>Live scanner audio</h1>
      <LiveAudio player={player} />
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
