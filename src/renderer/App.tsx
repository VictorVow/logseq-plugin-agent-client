import { useRef } from 'react'

import { ChatPanel } from './ChatPanel'
import { FloatingFrame } from './FloatingFrame'
import { Resizer } from './Resizer'
import { ChatProvider } from './state/ChatContext'
import { SettingsProvider, useSettings } from './state/SettingsContext'

const AppBody = () => {
  const settings = useSettings()
  const headerRef = useRef<HTMLElement | null>(null)

  if (settings.floatingMode) {
    return (
      <FloatingFrame dragHandleRef={headerRef}>
        <div className="agent-shell agent-shell--floating">
          <ChatPanel headerRef={headerRef} />
        </div>
      </FloatingFrame>
    )
  }

  return (
    <div className="agent-shell">
      <Resizer />
      <ChatPanel headerRef={headerRef} />
    </div>
  )
}

export const App = () => {
  return (
    <SettingsProvider>
      <ChatProvider>
        <AppBody />
      </ChatProvider>
    </SettingsProvider>
  )
}
