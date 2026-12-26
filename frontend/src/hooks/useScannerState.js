import React from 'react'
import { apiBase } from '../api'

export function useScannerState() {
  const [audio, setAudio] = React.useState(null)
  const [display, setDisplay] = React.useState(null)
  const [history, setHistory] = React.useState([])
  const [error, setError] = React.useState('')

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

  return { audio, display, history, error }
}
