import React from 'react'
import { AccessiblePage } from './routes/accessible/AccessiblePage'
import { ScannerPage } from './routes/scanner/ScannerPage'

export function App() {
  if (/^\/accessible\/?$/.test(window.location.pathname)) {
    document.title = 'Live Scanner Audio'
    return <AccessiblePage />
  }

  return <ScannerPage />
}
