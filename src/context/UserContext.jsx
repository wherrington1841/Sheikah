import React, { createContext, useContext, useState, useEffect } from 'react'
import { syncPushSubscription } from '../utils/pushManager'

const UserContext = createContext(null)

export function UserProvider({ children }) {
  const [users, setUsers] = useState(() => {
    try {
      const savedUsers = localStorage.getItem('sheikah_users')
      if (savedUsers) {
        const parsed = JSON.parse(savedUsers)
        if (Array.isArray(parsed)) {
          return parsed
        }
      }
      return []
    } catch (e) {
      return []
    }
  })

  const getStoredAuthUser = () => {
    try {
      // 1. Try localStorage
      const localUser = localStorage.getItem('sheikah_authenticated_user_id') || localStorage.getItem('sheikah_active_user_id')
      if (localUser) return localUser

      // 2. Try sessionStorage
      const sessionUser = sessionStorage.getItem('sheikah_authenticated_user_id')
      if (sessionUser) return sessionUser

      // 3. Try document.cookie
      const match = document.cookie.match(/(?:^|;\s*)sheikah_authenticated_user_id=([^;]*)/)
      if (match && match[1]) return decodeURIComponent(match[1])

      return ''
    } catch (e) {
      return ''
    }
  }

  const [currentUserId, setCurrentUserId] = useState(() => getStoredAuthUser())

  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(getStoredAuthUser()))

  // Fetch users from PostgreSQL database on mount & sync
  const fetchUsers = async () => {
    try {
      const res = await fetch('/users-api')
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data.users)) {
          setUsers(data.users)
          try {
            localStorage.setItem('sheikah_users', JSON.stringify(data.users))
          } catch (e) {}
        }
      }
    } catch (err) {
      console.warn('Unable to fetch users from database:', err)
    }
  }

  useEffect(() => {
    fetchUsers()
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem('sheikah_users', JSON.stringify(users))
    } catch (e) {
      console.error('Failed to save users to localStorage:', e)
    }
  }, [users])

  useEffect(() => {
    try {
      if (isAuthenticated && currentUserId) {
        sessionStorage.setItem('sheikah_authenticated_user_id', currentUserId)
        localStorage.setItem('sheikah_authenticated_user_id', currentUserId)
        localStorage.setItem('sheikah_active_user_id', currentUserId)

        // 1 year persistent cookie
        const maxAge = 365 * 24 * 60 * 60
        document.cookie = `sheikah_authenticated_user_id=${encodeURIComponent(currentUserId)}; max-age=${maxAge}; path=/; SameSite=Lax`

        // Automatically sync & verify push subscription for this user in background
        syncPushSubscription(currentUserId).catch(err => {
          console.debug('[UserContext] Auto push sync check:', err?.message)
        })
      } else {
        sessionStorage.removeItem('sheikah_authenticated_user_id')
        localStorage.removeItem('sheikah_authenticated_user_id')
        document.cookie = 'sheikah_authenticated_user_id=; max-age=0; path=/; SameSite=Lax'
      }
    } catch (e) {
      console.error('Failed to save active user id:', e)
    }
  }, [currentUserId, isAuthenticated])

  const currentUser = isAuthenticated
    ? (users.find(u => u.id === currentUserId) || null)
    : null

  const loginUser = async (userId, password = '') => {
    const user = users.find(u => u.id === userId)
    if (!user) {
      return { success: false, error: 'User not found' }
    }

    if (!password || !password.trim()) {
      return { success: false, error: 'Password is required' }
    }

    try {
      const res = await fetch('/users-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verifyPassword',
          userId,
          password: password.trim()
        })
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Incorrect password' }
      }
    } catch (err) {
      console.error('Password verification error:', err)
      return { success: false, error: 'Failed to verify password' }
    }

    setCurrentUserId(userId)
    setIsAuthenticated(true)
    return { success: true }
  }

  const logout = () => {
    setIsAuthenticated(false)
    setCurrentUserId('')
    try {
      sessionStorage.removeItem('sheikah_authenticated_user_id')
      localStorage.removeItem('sheikah_authenticated_user_id')
      localStorage.removeItem('sheikah_active_user_id')
      document.cookie = 'sheikah_authenticated_user_id=; max-age=0; path=/; SameSite=Lax'
    } catch (e) {}
  }

  const setUserPassword = async (userId, newPassword) => {
    if (!newPassword || !newPassword.trim()) {
      return { success: false, error: 'Password is required' }
    }

    const cleanPassword = newPassword.trim()
    try {
      const res = await fetch('/users-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'setUserPassword',
          userId,
          password: cleanPassword
        })
      })

      if (res.ok) {
        await fetchUsers()
        return { success: true }
      } else {
        const errData = await res.json().catch(() => ({}))
        return { success: false, error: errData.error || 'Failed to update password' }
      }
    } catch (err) {
      console.error('Failed to update password in database:', err)
      return { success: false, error: 'Failed to update password' }
    }
  }

  const addUser = async ({ name, color, password }) => {
    if (!name || !name.trim()) return { success: false, error: 'Name is required' }
    if (!password || !password.trim()) return { success: false, error: 'Password is required' }

    const cleanName = name.trim()
    const cleanPassword = password.trim()

    try {
      const res = await fetch('/users-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'addUser',
          name: cleanName,
          color: color || '#3b82f6',
          password: cleanPassword
        })
      })

      if (res.ok) {
        const data = await res.json()
        if (data.user) {
          setUsers(prev => [...prev.filter(u => u.id !== data.user.id), data.user])
          setCurrentUserId(data.user.id)
          setIsAuthenticated(true)
          return { success: true, user: data.user }
        }
      } else {
        const errData = await res.json().catch(() => ({}))
        return { success: false, error: errData.error || 'Failed to create user' }
      }
    } catch (err) {
      console.error('Failed to create user in database:', err)
      return { success: false, error: 'Failed to create user' }
    }
  }

  const updateUser = async ({ userId, name, color, password }) => {
    if (!userId) return { success: false, error: 'User ID is required' }

    try {
      const res = await fetch('/users-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateUser',
          userId,
          name: name ? name.trim() : undefined,
          color,
          password: password ? password.trim() : undefined
        })
      })

      if (res.ok) {
        const data = await res.json()
        await fetchUsers()
        return { success: true, user: data.user }
      } else {
        const errData = await res.json().catch(() => ({}))
        return { success: false, error: errData.error || 'Failed to update user' }
      }
    } catch (err) {
      console.error('Failed to update user in database:', err)
      return { success: false, error: 'Failed to update user' }
    }
  }

  return (
    <UserContext.Provider value={{
      currentUser,
      currentUserId,
      isAuthenticated,
      users,
      loginUser,
      logout,
      setUserPassword,
      addUser,
      updateUser,
      refreshUsers: fetchUsers
    }}>
      {children}
    </UserContext.Provider>
  )
}

export function useUser() {
  const context = useContext(UserContext)
  if (!context) {
    throw new Error('useUser must be used within a UserProvider')
  }
  return context
}
