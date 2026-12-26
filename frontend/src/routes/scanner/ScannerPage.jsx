import React from 'react'
import { useScannerState } from '../../hooks/useScannerState'
import { ScannerDisplay } from './ScannerDisplay'
import { ScannerAudio } from './ScannerAudio'
import { TransmissionHistory } from './TransmissionHistory'
import './scanner.css'

export function ScannerPage() {
  const { audio, display, history, error } = useScannerState()

  return (
    <main className="shell">
      {error && <p role="alert" className="error">{error}</p>}
      <section className="console" aria-label="Scanner console">
        <ScannerDisplay display={display} />
        <ScannerAudio audio={audio} />
      </section>
      <TransmissionHistory history={history} />
    </main>
  )
}
