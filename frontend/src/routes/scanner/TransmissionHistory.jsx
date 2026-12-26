import React from 'react'

export function TransmissionHistory({ history }) {
  return (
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
  )
}
