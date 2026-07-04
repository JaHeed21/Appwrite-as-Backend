import { useState, useEffect } from 'react'
import Auth from './components/Auth'
import Dashboard from './components/Dashboard'
import { account } from './lib/appwrite'
import './App.css'

interface User {
  id: string;
  name: string;
  email: string;
}

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)

  // Check for active session in Appwrite on mount
  useEffect(() => {
    account
      .get()
      .then((activeUser) => {
        setUser({ id: activeUser.$id, name: activeUser.name, email: activeUser.email })
      })
      .catch((e) => {
        console.debug('No active Appwrite session:', e.message)
      })
      .finally(() => {
        setCheckingSession(false)
      })
  }, [])

  const handleAuthSuccess = (authenticatedUser: User) => {
    setUser(authenticatedUser)
  }

  const handleLogout = async () => {
    try {
      await account.deleteSession({ sessionId: 'current' })
      setUser(null)
    } catch (e) {
      console.error('Failed to log out of Appwrite', e)
      setUser(null) // Fallback to clear local state
    }
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#07080d] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-brand/30 border-t-brand rounded-full animate-spin"></div>
          <span className="text-xs text-slate-500 font-semibold tracking-wider uppercase">Loading Session...</span>
        </div>
      </div>
    )
  }

  return (
    <>
      {user ? (
        <Dashboard user={user} onLogout={handleLogout} />
      ) : (
        <Auth onAuthSuccess={handleAuthSuccess} />
      )}
    </>
  )
}

export default App
