import React from 'react'
import { streamUrl } from '../api'

export function LiveAudio({ player, controls = false }) {
  return (
    <audio
      ref={player.playerRef}
      controls={controls}
      hidden={!controls}
      preload="none"
      aria-label={controls ? 'Live scanner audio' : undefined}
      src={streamUrl}
      onPlay={controls ? player.handlePlay : undefined}
      onPause={controls ? player.handlePause : undefined}
      onPlaying={controls ? undefined : player.handlePlaying}
    />
  )
}
