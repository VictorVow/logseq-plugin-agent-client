import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react'

import { type AgentSettings, readSettings } from '../../settings'

const SettingsContext = createContext<AgentSettings>(readSettings())

export const SettingsProvider = ({ children }: { children: ReactNode }) => {
  const [settings, setSettings] = useState<AgentSettings>(readSettings())

  useEffect(() => {
    const off = logseq.onSettingsChanged(() => setSettings(readSettings()))
    return () => {
      try {
        off?.()
      } catch {
        /* ignore */
      }
    }
  }, [])

  return (
    <SettingsContext.Provider value={settings}>
      {children}
    </SettingsContext.Provider>
  )
}

export const useSettings = (): AgentSettings => useContext(SettingsContext)
