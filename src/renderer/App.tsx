import { ChatPanel } from './ChatPanel'
import { Resizer } from './Resizer'
import { ChatProvider } from './state/ChatContext'
import { SettingsProvider } from './state/SettingsContext'

export const App = () => {
  return (
    <SettingsProvider>
      <ChatProvider>
        <div className="agent-shell">
          <Resizer />
          <ChatPanel />
        </div>
      </ChatProvider>
    </SettingsProvider>
  )
}
