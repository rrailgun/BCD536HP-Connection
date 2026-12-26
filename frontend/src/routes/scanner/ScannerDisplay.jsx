import React from 'react'

export function ScannerDisplay({ display }) {
  return (
    <>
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
    </>
  )
}
