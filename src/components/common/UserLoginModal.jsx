import React, { useState } from 'react'
import { X, UserPlus, Check, User, Lock, Key, Eye, EyeOff, ShieldAlert, Pencil } from 'lucide-react'
import { useUser } from '../../context/UserContext'
import ColorPicker from './ColorPicker'

const DEFAULT_AVATAR_COLOR = '#3B82F6'

export default function UserLoginModal({ isOpen, onClose }) {
  const { users, currentUser, isAuthenticated, loginUser, logout, setUserPassword, addUser, updateUser } = useUser()
  const [activeTab, setActiveTab] = useState('switch') // 'switch' | 'add'

  // Selection / Login state
  const [selectedUser, setSelectedUser] = useState(null)
  const [passwordInput, setPasswordInput] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  // New user state
  const [newUserName, setNewUserName] = useState('')
  const [selectedColor, setSelectedColor] = useState(DEFAULT_AVATAR_COLOR)
  const [newPassword, setNewPassword] = useState('')

  // Set/change password state
  const [targetUserForPassword, setTargetUserForPassword] = useState(null)
  const [updatedPassword, setUpdatedPassword] = useState('')

  // Edit user state
  const [editingUser, setEditingUser] = useState(null)
  const [editUserName, setEditUserName] = useState('')
  const [editUserColor, setEditUserColor] = useState('')
  const [editUserPassword, setEditUserPassword] = useState('')

  const [error, setError] = useState('')

  if (!isOpen) return null

  const resetState = () => {
    setSelectedUser(null)
    setPasswordInput('')
    setError('')
    setNewUserName('')
    setNewPassword('')
    setTargetUserForPassword(null)
    setUpdatedPassword('')
    setShowPassword(false)
    setEditingUser(null)
    setEditUserName('')
    setEditUserColor('')
    setEditUserPassword('')
  }

  const forceClose = () => {
    resetState()
    onClose()
  }

  const handleClose = () => {
    if (!isAuthenticated) return
    forceClose()
  }

  const handleUserClick = (user) => {
    setError('')
    setPasswordInput('')
    if (user.id === currentUser?.id && isAuthenticated) {
      return
    }

    if (user.hasPassword || user.password) {
      // User has a password, prompt for login
      setSelectedUser(user)
    } else {
      // User has no password configured yet, prompt to set one first
      setTargetUserForPassword(user)
    }
  }

  const handleStartEditUser = (user, e) => {
    e.stopPropagation()
    setError('')
    setEditingUser(user)
    setEditUserName(user.name || '')
    setEditUserColor(user.color || DEFAULT_AVATAR_COLOR)
    setEditUserPassword('')
  }

  const handleSaveEditUser = async (e) => {
    e.preventDefault()
    if (!editingUser) return
    if (!editUserName.trim()) {
      setError('Please enter a profile name')
      return
    }

    const res = await updateUser({
      userId: editingUser.id,
      name: editUserName.trim(),
      color: editUserColor,
      password: editUserPassword.trim() || undefined
    })

    if (res && res.success) {
      resetState()
    } else {
      setError((res && res.error) || 'Failed to update user profile')
    }
  }

  const handlePasswordSubmit = async (e) => {
    e.preventDefault()
    if (!selectedUser) return
    if (!passwordInput.trim()) {
      setError('Please enter your password')
      return
    }

    const res = await loginUser(selectedUser.id, passwordInput.trim())
    if (res && res.success) {
      forceClose()
    } else {
      setError((res && res.error) || 'Incorrect password')
    }
  }

  const handleCreateUser = async (e) => {
    e.preventDefault()
    if (!newUserName.trim()) {
      setError('Please enter a profile name')
      return
    }
    if (!newPassword.trim()) {
      setError('Please enter a password for this account')
      return
    }

    const res = await addUser({
      name: newUserName.trim(),
      color: selectedColor,
      password: newPassword.trim()
    })

    if (res && res.success) {
      forceClose()
    } else {
      setError((res && res.error) || 'Failed to create user')
    }
  }

  const handleSetUserPassword = async (e) => {
    e.preventDefault()
    if (!targetUserForPassword) return
    if (!updatedPassword.trim()) {
      setError('Please enter a non-empty password')
      return
    }

    const res = await setUserPassword(targetUserForPassword.id, updatedPassword.trim())
    if (res && res.success) {
      // Log in as the user now that password is set
      await loginUser(targetUserForPassword.id, updatedPassword.trim())
      forceClose()
    } else {
      setError((res && res.error) || 'Failed to update password')
    }
  }

  return (
    <div className="modal-backdrop overflow-y-auto p-4 sm:p-6 flex items-start sm:items-center justify-center pb-28 sm:pb-6" style={{ zIndex: 1000 }}>
      <div className="modal-content max-w-md w-full my-auto flex flex-col relative animate-fade-in" style={{ zIndex: 1001 }}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="w-20 flex justify-start">
            {isAuthenticated && (
              <button
                onClick={() => {
                  logout()
                  resetState()
                }}
                className="px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-lg transition-colors cursor-pointer"
                title="Log Out"
              >
                Log Out
              </button>
            )}
          </div>

          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 text-center flex-1">
            User Account
          </h2>

          <div className="w-20 flex justify-end">
            {isAuthenticated && (
              <button
                onClick={handleClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Tab Buttons */}
        {!selectedUser && !targetUserForPassword && !editingUser && (
          <div className="flex border-b border-slate-200 dark:border-slate-800 px-6 pt-3 gap-4 bg-white dark:bg-slate-900">
            <button
              onClick={() => { setActiveTab('switch'); resetState() }}
              className={`pb-2 text-xs font-semibold border-b-2 transition-colors ${activeTab === 'switch'
                  ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
            >
              Switch User
            </button>
            <button
              onClick={() => { setActiveTab('add'); resetState() }}
              className={`pb-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${activeTab === 'add'
                  ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add New User
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-6">
          {/* 1. Enter Password Step for Selected User */}
          {selectedUser ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl mb-2">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-sm"
                  style={{ backgroundColor: selectedUser.color }}
                >
                  {selectedUser.avatar || selectedUser.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Logging in as {selectedUser.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Enter your password to continue</p>
                </div>
              </div>

              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    onFocus={(e) => {
                      const input = e.target
                      setTimeout(() => {
                        input.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }, 150)
                      setTimeout(() => {
                        input.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
                      }, 450)
                    }}
                    className="w-full pl-9 pr-10 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800 transition-all outline-none"
                    autoFocus
                    required
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 shadow-sm transition-all cursor-pointer"
                >
                  Log In
                </button>
              </div>
            </form>
          ) : targetUserForPassword ? (
            /* 2. Set Mandatory Password Form */
            <form onSubmit={handleSetUserPassword} className="space-y-4">
              <div className="flex items-center gap-3 p-3 bg-indigo-50/70 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 rounded-xl mb-2">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-sm"
                  style={{ backgroundColor: targetUserForPassword.color }}
                >
                  {targetUserForPassword.avatar || targetUserForPassword.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Set Password for {targetUserForPassword.name}</h3>
                  <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">A password is required for all user accounts</p>
                </div>
              </div>

              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  New Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter account password"
                    value={updatedPassword}
                    onChange={(e) => setUpdatedPassword(e.target.value)}
                    onFocus={(e) => {
                      const input = e.target
                      setTimeout(() => {
                        input.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }, 150)
                      setTimeout(() => {
                        input.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
                      }, 450)
                    }}
                    className="w-full pl-9 pr-10 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800 transition-all outline-none"
                    autoFocus
                    required
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTargetUserForPassword(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 shadow-sm transition-all cursor-pointer"
                >
                  Save Password & Log In
                </button>
              </div>
            </form>
          ) : editingUser ? (
            /* 3. Edit User Profile Form (Name, Color, Reset Password) */
            <form onSubmit={handleSaveEditUser} className="space-y-4">
              <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl mb-2">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0"
                  style={{ backgroundColor: editUserColor }}
                >
                  {editUserName.charAt(0).toUpperCase() || 'U'}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Edit Profile: {editingUser.name}</h3>
                </div>
              </div>

              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Profile Name *
                </label>
                <input
                  type="text"
                  placeholder="Profile Name"
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800 transition-all outline-none"
                  required
                />
              </div>

              <ColorPicker
                label="Avatar Color"
                color={editUserColor || DEFAULT_AVATAR_COLOR}
                onChange={(c) => setEditUserColor(c)}
                variant="block"
              />

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  New Password (optional / reset)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Leave blank to keep current password"
                    value={editUserPassword}
                    onChange={(e) => setEditUserPassword(e.target.value)}
                    onFocus={(e) => {
                      const input = e.target
                      setTimeout(() => {
                        input.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }, 150)
                      setTimeout(() => {
                        input.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
                      }, 450)
                    }}
                    className="w-full pl-9 pr-10 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800 transition-all outline-none"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 shadow-sm transition-all cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          ) : activeTab === 'switch' ? (
            /* 4. Switch User List */
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium uppercase tracking-wider mb-2">
                Select Profile
              </p>
              <div className="grid gap-2.5 max-h-64 overflow-y-auto pr-1">
                {users.map((user) => {
                  const isActive = Boolean(currentUser && user.id === currentUser.id)
                  const hasPw = user.hasPassword || user.password
                  return (
                    <div
                      key={user.id}
                      className={`flex items-center justify-between p-3 rounded-xl border transition-all ${isActive
                          ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/15 shadow-sm'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                    >
                      <button
                        onClick={() => handleUserClick(user)}
                        className="flex-1 flex items-center gap-3 text-left cursor-pointer"
                      >
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0"
                          style={{ backgroundColor: user.color }}
                        >
                          {user.avatar || user.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{user.name}</p>
                            <Lock className={`w-3 h-3 ${hasPw ? 'text-indigo-600 dark:text-indigo-400' : 'text-amber-500'}`} title={hasPw ? 'Password Protected' : 'Password Required'} />
                          </div>
                          <p className="text-[11px] text-slate-400 dark:text-slate-400">
                            {isActive ? 'Currently Logged In' : hasPw ? 'Password Protected' : 'Password Required'}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => handleStartEditUser(user, e)}
                          title="Edit Profile (Color, Name, Password)"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setTargetUserForPassword(user)}
                          title={hasPw ? "Change Password" : "Set Password"}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors cursor-pointer"
                        >
                          <Key className="w-4 h-4" />
                        </button>
                        {isActive && (
                          <div className="p-1 rounded-full bg-indigo-600 text-white">
                            <Check className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            /* 5. Add New User Form (Password Required) */
            <form onSubmit={handleCreateUser} className="space-y-4">
              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Profile Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Alex"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800 transition-all outline-none"
                  autoFocus
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter account password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    onFocus={(e) => {
                      const input = e.target
                      setTimeout(() => {
                        input.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }, 150)
                      setTimeout(() => {
                        input.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
                      }, 450)
                    }}
                    className="w-full pl-9 pr-10 py-2 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-800 transition-all outline-none"
                    required
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <ColorPicker
                label="Avatar Color"
                color={selectedColor || DEFAULT_AVATAR_COLOR}
                onChange={(c) => setSelectedColor(c)}
                variant="block"
              />

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('switch')}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 shadow-sm transition-all cursor-pointer"
                >
                  Create & Switch Profile
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
