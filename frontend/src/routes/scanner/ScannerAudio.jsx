import React from 'react'
import { LiveAudio } from '../../components/LiveAudio'
import { useAudioPlayer } from '../../hooks/useAudioPlayer'

export function ScannerAudio({ audio }) {
  const player = useAudioPlayer(audio)
  const { boost, boostError, playbackMessage, changeBoost } = player

  return (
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
      <LiveAudio player={player} controls />
      <div className="boost-control">
        <label htmlFor="audio-boost">Audio boost</label>
        <input id="audio-boost" type="range" min="0" max="24" step="1" value={boost} onChange={changeBoost} />
        <output htmlFor="audio-boost">+{boost} dB</output>
      </div>
      {boostError && <p className="playback-message" role="status">{boostError}</p>}
      {playbackMessage && <p className="playback-message" role="status">{playbackMessage}</p>}
    </div>
  )
}
