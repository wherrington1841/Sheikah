import { useState, useEffect, useRef } from 'react';
import { usePlaidLink } from 'react-plaid-link';
import { useOutletContext } from 'react-router-dom';
import { Building2, CreditCard, Loader2, AlertCircle, CheckCircle, Trash2, RefreshCw, Plus, Landmark, Wallet, ShieldAlert, ChevronDown, Edit2, Check } from 'lucide-react';
import { syncAllPlaidConnections } from '../../utils/plaidSync';

const toObject = (val) => {
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch (e) {
      return {};
    }
  }
  return (val && typeof val === 'object' && !Array.isArray(val)) ? val : {};
};

const PlaidIntegration = ({
  onTransactionsImported
}) => {
  const { userId } = useOutletContext() || {};
  const [linkToken, setLinkToken] = useState(null);
  const [connections, setConnections] = useState([]);
  const [connectionAccountsMap, setConnectionAccountsMap] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [showNewConnection, setShowNewConnection] = useState(false);
  const [showSyncDropdown, setShowSyncDropdown] = useState(false);
  const syncDropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (syncDropdownRef.current && !syncDropdownRef.current.contains(event.target)) {
        setShowSyncDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSyncAll = async (daysToSync = 30) => {
    setIsSyncing(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await syncAllPlaidConnections({ userId, silent: false, force: true, days: daysToSync });
      if (res.success) {
        setSuccess(`Sync complete! ${res.imported} new transactions imported (${res.skipped} duplicates skipped, checked last ${daysToSync} days).`);
        await loadConnectionsAndAccounts();
        if (onTransactionsImported) {
          onTransactionsImported();
        }
      } else {
        setError(res.error || 'Failed to sync transactions');
      }
    } catch (err) {
      setError('Sync failed: ' + err.message);
    } finally {
      setIsSyncing(false);
    }
  };

  // Initialize Plaid Link for new connections
  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess: async (public_token, metadata) => {
      setIsLoading(true);
      setError(null);
      try {
        const exchangeResponse = await fetch('/plaid-api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'exchangePublicToken',
            publicToken: public_token
          })
        });

        if (!exchangeResponse.ok) throw new Error('Failed to exchange token');
        const data = await exchangeResponse.json();

        let initialAccountIds = [];
        const initialAccountNames = {};
        if (metadata && metadata.accounts && Array.isArray(metadata.accounts)) {
          initialAccountIds = metadata.accounts.map(acc => acc.id);
          metadata.accounts.forEach(acc => {
            if (acc.id) {
              initialAccountNames[acc.id] = acc.name || 'Account';
            }
          });
        }

        // Save the connection to database
        const connectionResponse = await fetch('/budget-api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'addPlaidConnection',
            userId,
            data: {
              institutionName: data.institution_name,
              accessToken: data.access_token,
              itemId: data.item_id,
              lastSync: new Date().toISOString(),
              status: 'active',
              accountIds: initialAccountIds,
              accountNames: initialAccountNames,
              createdDate: new Date().toISOString()
            }
          })
        });

        if (!connectionResponse.ok) throw new Error('Failed to save connection');

        await loadConnectionsAndAccounts();

        // Auto-sync initial transactions for the newly added connection
        const syncRes = await syncAllPlaidConnections({ userId, silent: false, force: true, days: 30 });
        if (onTransactionsImported) {
          onTransactionsImported();
        }

        const importedCount = syncRes.imported || 0;
        setSuccess(`Successfully connected to ${data.institution_name}! ${importedCount > 0 ? `Imported ${importedCount} new transactions.` : 'Account synced.'}`);
        setShowNewConnection(false);
      } catch (err) {
        setError('Failed to connect to bank account: ' + err.message);
      } finally {
        setIsLoading(false);
      }
    },
    onExit: (err) => {
      if (err) {
        setError('Failed to connect: ' + err.error_message);
      }
      setShowNewConnection(false);
    }
  });

  // Load connections and fetch their accounts
  const loadConnectionsAndAccounts = async () => {
    try {
      const uParam = userId ? `&userId=${encodeURIComponent(userId)}` : '';
      const response = await fetch(`/budget-api?action=getPlaidConnections${uParam}`);
      if (!response.ok) throw new Error('Failed to load connections');

      const data = await response.json();
      const loadedConnections = data.plaidConnections || [];
      setConnections(loadedConnections);

      // Fetch accounts for all active connections in parallel
      const activeConnections = loadedConnections.filter(conn => !conn.status || ['active', 'connected'].includes(String(conn.status).toLowerCase().trim()));
      const accountsResults = await Promise.all(
        activeConnections.map(async (conn) => {
          let fetchedAccounts = [];
          try {
            const accRes = await fetch('/plaid-api', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'getAccounts',
                accessToken: conn.accessToken
              })
            });
            if (accRes.ok) {
              const accData = await accRes.json();
              fetchedAccounts = accData.accounts || [];
            }
          } catch (err) {
            console.error(`Failed to load accounts for ${conn.institutionName}:`, err);
          }

          // Merge any saved account IDs (from accountNames/accountColors) that aren't in fetchedAccounts
          const fetchedIds = new Set(fetchedAccounts.map(a => a.account_id));
          const savedNames = toObject(conn.accountNames);
          const savedColors = toObject(conn.accountColors);
          const allSavedIds = new Set([...Object.keys(savedNames), ...Object.keys(savedColors)]);

          const fallbackAccounts = [];
          allSavedIds.forEach(accId => {
            if (!fetchedIds.has(accId)) {
              const customName = savedNames[accId] || 'Account';
              const isCredit = customName.toLowerCase().includes('credit');
              fallbackAccounts.push({
                account_id: accId,
                name: customName,
                type: isCredit ? 'credit' : 'depository',
                subtype: isCredit ? 'credit card' : 'checking',
                mask: '',
                balances: {}
              });
            }
          });

          return { id: conn.id, accounts: [...fetchedAccounts, ...fallbackAccounts] };
        })
      );

      const accountsMap = {};
      accountsResults.forEach(res => {
        accountsMap[res.id] = res.accounts;
      });
      setConnectionAccountsMap(accountsMap);
    } catch (err) {
      console.error('Failed to load connections:', err);
    }
  };

  useEffect(() => {
    loadConnectionsAndAccounts();
  }, []);

  // Check connection validity on load
  useEffect(() => {
    if (connections.length > 0 && !isLoading) {
      const checkInitialValidity = async () => {
        try {
          for (const connection of connections) {
            try {
              const validityResponse = await fetch('/plaid-api', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'checkTokenValidity',
                  accessToken: connection.accessToken
                })
              });

              if (validityResponse.ok) {
                const validity = await validityResponse.json();
                if (!validity.valid) {
                  const updatedConnection = {
                    ...connection,
                    status: validity.reason === 'login_required' ? 'needs_reauth' : 'expired'
                  };

                  await fetch('/budget-api', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      action: 'updatePlaidConnection',
                      data: updatedConnection
                    })
                  });
                }
              }
            } catch (err) {
              console.error(`Failed to check validity for connection ${connection.id}:`, err);
            }
          }
        } catch (err) {
          console.error('Failed to check initial connection validity:', err);
        }
      };

      checkInitialValidity();
    }
  }, [connections.length]);

  useEffect(() => {
    if (showNewConnection) {
      createLinkToken();
    }
  }, [showNewConnection]);

  const createLinkToken = async () => {
    try {
      const response = await fetch('/plaid-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'createLinkToken',
          userId: 'user_' + Date.now()
        })
      });

      if (!response.ok) throw new Error('Failed to create link token');
      const data = await response.json();
      setLinkToken(data.link_token);
    } catch (err) {
      setError('Failed to initialize Plaid: ' + err.message);
    }
  };

  const refreshConnection = async (connection) => {
    try {
      setIsLoading(true);
      setError(null);

      const validityResponse = await fetch('/plaid-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'checkTokenValidity',
          accessToken: connection.accessToken
        })
      });

      if (!validityResponse.ok) throw new Error('Failed to check token validity');
      const validity = await validityResponse.json();

      if (!validity.valid) {
        setError(
          validity.reason === 'login_required'
            ? 'This connection requires re-authentication. Please remove and reconnect.'
            : 'This connection is no longer valid. Please remove and reconnect.'
        );
        return;
      }

      const updatedConnection = {
        ...connection,
        lastSync: new Date().toISOString()
      };

      await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updatePlaidConnection',
          data: updatedConnection
        })
      });

      await loadConnectionsAndAccounts();
      setSuccess(`${connection.institutionName} refreshed successfully!`);
    } catch (err) {
      setError('Failed to refresh connection: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const ACCOUNT_COLORS = [
    '#3B82F6', // Blue
    '#6366F1', // Indigo
    '#8B5CF6', // Purple
    '#EC4899', // Pink
    '#EF4444', // Red
    '#F97316', // Orange
    '#F59E0B', // Amber
    '#10B981', // Emerald
    '#14B8A6', // Teal
    '#06B6D4', // Cyan
    '#64748B', // Slate
  ];

  const [editingAccountId, setEditingAccountId] = useState(null);
  const [editingAccountName, setEditingAccountName] = useState('');
  const [editingAccountColor, setEditingAccountColor] = useState('');

  const handleSaveAccountDetails = async (connection, accountId, defaultName) => {
    try {
      const currentAccountNames = toObject(connection.accountNames);
      const currentAccountColors = toObject(connection.accountColors);
      const newName = editingAccountName.trim();
      const newColor = editingAccountColor;

      const updatedNames = { ...currentAccountNames };
      if (!newName || newName === defaultName) {
        delete updatedNames[accountId];
      } else {
        updatedNames[accountId] = newName;
      }

      const updatedColors = { ...currentAccountColors };
      if (!newColor) {
        delete updatedColors[accountId];
      } else {
        updatedColors[accountId] = newColor;
      }

      const updatedConnection = {
        ...connection,
        accountNames: updatedNames,
        accountColors: updatedColors
      };

      // Optimistic update
      setConnections(prev => prev.map(c => c.id === connection.id ? updatedConnection : c));

      const res = await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updatePlaidConnection',
          data: updatedConnection
        })
      });

      if (!res.ok) throw new Error('Failed to update account details');

      setEditingAccountId(null);
      setSuccess('Account details updated!');
      if (onTransactionsImported) {
        onTransactionsImported();
      }
    } catch (err) {
      setError('Failed to update account details: ' + err.message);
      await loadConnectionsAndAccounts();
    }
  };

  const disconnectConnection = async (connection) => {
    try {
      await fetch('/budget-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'deletePlaidConnection',
          id: connection.id
        })
      });

      await loadConnectionsAndAccounts();
      setSuccess('Connection removed successfully!');
    } catch (err) {
      setError('Failed to remove connection: ' + err.message);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-gray-100 dark:border-slate-800 p-6 space-y-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100 flex items-center gap-2">
            <Landmark className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            Bank Connections & Accounts
          </h2>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
            Transactions are automatically fetched in the background when you visit the budget dashboard.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 pt-3 border-t border-gray-100 dark:border-slate-800">
          <div className="relative flex-1 sm:flex-initial" ref={syncDropdownRef}>
            <button
              onClick={() => setShowSyncDropdown((prev) => !prev)}
              disabled={isSyncing || connections.length === 0}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-colors text-xs sm:text-sm"
              title="Sync fresh transactions from connected bank accounts"
            >
              <RefreshCw className={`h-4 w-4 flex-shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
              <span className="truncate">{isSyncing ? 'Syncing...' : 'Sync Fresh Data'}</span>
              <ChevronDown className={`h-3.5 w-3.5 sm:h-4 sm:w-4 flex-shrink-0 transition-transform duration-200 ${showSyncDropdown ? 'rotate-180' : ''}`} />
            </button>

            {showSyncDropdown && !isSyncing && (
              <div className="absolute left-0 right-0 sm:right-auto mt-2 w-full min-w-[140px] bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-gray-100 dark:border-slate-700 py-1.5 z-30 overflow-hidden">
                {[
                  { label: '7 Days', days: 7 },
                  { label: '14 Days', days: 14 },
                  { label: '30 Days', days: 30 },
                  { label: '90 Days', days: 90 },
                  { label: '180 Days', days: 180 },
                  { label: '365 Days', days: 365 },
                  { label: '730 Days', days: 730 }
                ].map((option) => (
                  <button
                    key={option.days}
                    onClick={() => {
                      setShowSyncDropdown(false);
                      handleSyncAll(option.days);
                    }}
                    className="w-full text-center px-4 py-2.5 text-xs sm:text-sm text-gray-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors font-medium"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={() => setShowNewConnection(true)}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 shadow-sm transition-colors text-xs sm:text-sm"
          >
            <Plus className="h-4 w-4 flex-shrink-0" />
            <span className="truncate">Add Connection</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl flex items-center gap-3 text-red-700 dark:text-red-400">
          <AlertCircle className="h-5 w-5 text-red-500 dark:text-red-400 flex-shrink-0" />
          <span className="text-sm">{error}</span>
        </div>
      )}

      {success && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-xl flex items-center gap-3 text-emerald-700 dark:text-emerald-400">
          <CheckCircle className="h-5 w-5 text-emerald-500 dark:text-emerald-400 flex-shrink-0" />
          <span className="text-sm">{success}</span>
        </div>
      )}

      {/* New Connection Modal/Box */}
      {showNewConnection && (
        <div className="bg-blue-50/60 dark:bg-blue-500/10 border-2 border-dashed border-blue-300 dark:border-blue-500/40 rounded-xl p-8 text-center space-y-4">
          <Building2 className="h-10 w-10 text-blue-600 dark:text-blue-400 mx-auto" />
          <div>
            <h3 className="text-base font-semibold text-gray-900 dark:text-slate-100">Connect a New Financial Institution</h3>
            <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">
              Securely connect through Plaid to automatically sync balances and transactions.
            </p>
          </div>
          <div className="flex justify-center gap-3">
            <button
              onClick={() => open()}
              disabled={!ready || isLoading}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm shadow-sm"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Building2 className="h-4 w-4" />}
              Launch Plaid Link
            </button>
            <button
              onClick={() => setShowNewConnection(false)}
              className="px-4 py-2.5 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-300 font-medium rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700 text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Connections Feed */}
      {connections.length > 0 ? (
        <div className="space-y-6">
          {connections.map((connection) => {
            const accounts = connectionAccountsMap[connection.id] || [];
            const isAttentionNeeded = connection.status !== 'active';

            return (
              <div
                key={connection.id}
                className={`bg-white dark:bg-slate-900 rounded-xl shadow-sm border transition-all overflow-hidden ${isAttentionNeeded ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50/20 dark:bg-amber-500/5' : 'border-gray-200 dark:border-slate-800'
                  }`}
              >
                {/* Bank Institution Header */}
                <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-slate-800 bg-gray-50/50 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg shadow-xs">
                      <Landmark className="h-5 w-5 text-gray-700 dark:text-slate-300" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-gray-900 dark:text-slate-100">{connection.institutionName}</h3>
                        {isAttentionNeeded ? (
                          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 font-medium">
                            <ShieldAlert className="h-3 w-3" />
                            {connection.status === 'needs_reauth' ? 'Re-authentication Needed' : 'Expired'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-xs px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-medium">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                        Last Synced: {new Date(connection.lastSync).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      onClick={() => refreshConnection(connection)}
                      disabled={isAttentionNeeded || isLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors"
                      title="Refresh connection status & accounts"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                    <button
                      onClick={() => disconnectConnection(connection)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors"
                      title="Remove connection"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Disconnect
                    </button>
                  </div>
                </div>

                {/* Account Cards Feed */}
                <div className="p-4 sm:p-5">
                  {accounts.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {accounts.map((acc) => {
                        const rawName = acc.name ? acc.name.replace(/[\uFFFD\u007F-\u009F]/g, ' ').replace(/\s+/g, ' ').trim() : 'Account';
                        const displayName = connection.accountNames?.[acc.account_id] || rawName;
                        const currentColor = connection.accountColors?.[acc.account_id] || '#3B82F6';
                        const isEditingThisAccount = editingAccountId === acc.account_id;

                        return (
                          <div
                            key={acc.account_id}
                            className="p-4 rounded-xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:border-blue-200 dark:hover:border-blue-500/40 hover:shadow-xs transition-all flex flex-col justify-between"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                <div
                                  className="p-2 rounded-lg flex-shrink-0"
                                  style={{ backgroundColor: `${currentColor}18`, color: currentColor }}
                                >
                                  {acc.type === 'credit' ? (
                                    <CreditCard className="h-4 w-4" />
                                  ) : (
                                    <Wallet className="h-4 w-4" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  {isEditingThisAccount ? (
                                    <div className="flex flex-col gap-2 w-full">
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="text"
                                          value={editingAccountName}
                                          onChange={(e) => setEditingAccountName(e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              handleSaveAccountDetails(connection, acc.account_id, rawName);
                                            } else if (e.key === 'Escape') {
                                              setEditingAccountId(null);
                                            }
                                          }}
                                          autoFocus
                                          className="text-sm font-semibold text-gray-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-blue-400 rounded px-2 py-0.5 w-full focus:outline-none focus:ring-1 focus:ring-blue-500"
                                        />
                                        <button
                                          onClick={() => handleSaveAccountDetails(connection, acc.account_id, rawName)}
                                          className="p-1 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 rounded"
                                          title="Save details"
                                        >
                                          <Check className="h-4 w-4" />
                                        </button>
                                      </div>
                                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                        <span className="text-[10px] text-gray-400 dark:text-slate-500 font-medium">Color:</span>
                                        {ACCOUNT_COLORS.map(color => (
                                          <button
                                            key={color}
                                            type="button"
                                            onClick={() => setEditingAccountColor(color)}
                                            className={`w-4 h-4 rounded-full transition-transform ${editingAccountColor === color ? 'scale-125 ring-2 ring-offset-1 dark:ring-offset-slate-900 ring-gray-400 dark:ring-slate-300' : 'hover:scale-110'}`}
                                            style={{ backgroundColor: color }}
                                            title={color}
                                          />
                                        ))}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1.5 group">
                                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: currentColor }}></span>
                                      <h4 className="font-semibold text-gray-900 dark:text-slate-100 text-sm truncate" title={displayName}>
                                        {displayName}
                                      </h4>
                                      <button
                                        onClick={() => {
                                          setEditingAccountId(acc.account_id);
                                          setEditingAccountName(displayName);
                                          setEditingAccountColor(currentColor);
                                        }}
                                        className="opacity-0 group-hover:opacity-100 p-0.5 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-opacity"
                                        title="Edit account name & color"
                                      >
                                        <Edit2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  )}
                                  <p className="text-xs text-gray-500 dark:text-slate-400 capitalize truncate mt-0.5">
                                    {[acc.type, acc.subtype, acc.mask].filter(Boolean).join(' • ')}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-4 text-sm text-gray-500 dark:text-slate-400">
                      {isAttentionNeeded
                        ? 'Reconnect this bank to view account details.'
                        : 'No accounts retrieved for this connection yet.'}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Empty State */
        !showNewConnection && (
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-gray-200 dark:border-slate-800 p-12 text-center">
            <Building2 className="h-12 w-12 text-gray-400 dark:text-slate-600 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-gray-900 dark:text-slate-100 mb-1">No Connected Bank Accounts</h3>
            <p className="text-sm text-gray-500 dark:text-slate-400 max-w-md mx-auto mb-6">
              Connect your bank or financial institution to automatically sync your accounts and transactions.
            </p>
            <button
              onClick={() => setShowNewConnection(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 shadow-sm"
            >
              <Plus className="h-5 w-5" />
              Connect Bank Account
            </button>
          </div>
        )
      )}
    </div>
  );
};

export default PlaidIntegration;
