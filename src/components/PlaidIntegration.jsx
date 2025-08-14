import { useState, useEffect, useCallback } from 'react';
import { usePlaidLink } from 'react-plaid-link';
import { Building2, CreditCard, Loader2, AlertCircle, CheckCircle, Download, Trash2, RefreshCw, Plus, BanknoteIcon } from 'lucide-react';

const PlaidIntegration = ({ 
  onTransactionsImported
}) => {
  const [linkToken, setLinkToken] = useState(null);
  const [connections, setConnections] = useState([]);
  const [selectedConnection, setSelectedConnection] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [selectedAccounts, setSelectedAccounts] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [importProgress, setImportProgress] = useState(0);
  const [showNewConnection, setShowNewConnection] = useState(false);

  // Initialize Plaid Link for new connections
  const { open, ready } = usePlaidLink({
    token: linkToken,
    onSuccess: async (public_token, metadata) => {
      try {
        setIsLoading(true);
        setError(null);
        
        // Exchange public token for access token
        const response = await fetch('/.netlify/functions/plaid-api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'exchangePublicToken',
            publicToken: public_token
          })
        });

        if (!response.ok) throw new Error('Failed to exchange token');
        
        const data = await response.json();
        
        // Save the connection to our database
        const connectionResponse = await fetch('/.netlify/functions/sheets-api', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'addPlaidConnection',
            data: {
              institutionName: data.institution_name,
              accessToken: data.access_token,
              itemId: data.item_id,
              lastSync: new Date().toISOString(),
              status: 'active',
              accountIds: [],
              createdDate: new Date().toISOString()
            }
          })
        });

        if (!connectionResponse.ok) throw new Error('Failed to save connection');
        
        const savedConnection = await connectionResponse.json();
        
        // Refresh connections list
        await loadConnections();
        
        // Select the new connection
        setSelectedConnection(savedConnection);
        await loadAccountsForConnection(savedConnection);
        
        setSuccess(`Successfully connected to ${data.institution_name}!`);
        setShowNewConnection(false);
      } catch (err) {
        setError('Failed to connect to bank account: ' + err.message);
      } finally {
        setIsLoading(false);
      }
    },
    onExit: (err, metadata) => {
      if (err) {
        setError('Failed to connect: ' + err.error_message);
      }
      setShowNewConnection(false);
    }
  });

  // Load existing connections on component mount
  useEffect(() => {
    loadConnections();
  }, []);

  // Check connection validity only once when component mounts and connections are loaded
  useEffect(() => {
    if (connections.length > 0 && !isLoading) {
      // Only check validity on initial load, not on every connection change
      const checkInitialValidity = async () => {
        setIsLoading(true);
        try {
          for (const connection of connections) {
            try {
              const validityResponse = await fetch('/.netlify/functions/plaid-api', {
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
                  // Update connection status to indicate it needs attention
                  const updatedConnection = {
                    ...connection,
                    status: validity.reason === 'login_required' ? 'needs_reauth' : 'expired'
                  };
                  
                  await fetch('/.netlify/functions/sheets-api', {
                    method: 'PUT',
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
        } finally {
          setIsLoading(false);
        }
      };
      
      checkInitialValidity();
    }
  }, [connections.length]); // Only depend on connections.length, not the full connections array



  // Create link token when needed
  useEffect(() => {
    if (showNewConnection) {
      createLinkToken();
    }
  }, [showNewConnection]);

  const createLinkToken = async () => {
    try {
      const response = await fetch('/.netlify/functions/plaid-api', {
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

  const loadConnections = async () => {
    try {
      const response = await fetch('/.netlify/functions/sheets-api');
      if (!response.ok) throw new Error('Failed to load connections');
      
      const data = await response.json();
      setConnections(data.plaidConnections || []);
    } catch (err) {
      console.error('Failed to load connections:', err);
    }
  };

  const loadAccountsForConnection = async (connection) => {
    if (!connection) return;
    
    try {
      const response = await fetch('/.netlify/functions/plaid-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'getAccounts',
          accessToken: connection.accessToken
        })
      });

      if (!response.ok) throw new Error('Failed to fetch accounts');
      
      const data = await response.json();
      setAccounts(data.accounts);
      
      // Auto-select all accounts by default
      setSelectedAccounts(data.accounts.map(acc => acc.account_id));
    } catch (err) {
      setError('Failed to fetch accounts: ' + err.message);
    }
  };

  const handleConnectionSelect = async (connection) => {
    setSelectedConnection(connection);
    setAccounts([]);
    setSelectedAccounts([]);
    await loadAccountsForConnection(connection);
  };

  const refreshConnection = async (connection) => {
    try {
      setIsLoading(true);
      setError(null);
      
      // Check if the access token is still valid
      const validityResponse = await fetch('/.netlify/functions/plaid-api', {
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
        if (validity.reason === 'login_required') {
          setError('This connection requires re-authentication. Please remove and reconnect.');
          return;
        } else {
          setError('This connection is no longer valid. Please remove and reconnect.');
          return;
        }
      }
      
      // Get latest accounts
      await loadAccountsForConnection(connection);
      
      // Update last sync time
      const updatedConnection = {
        ...connection,
        lastSync: new Date().toISOString()
      };
      
      await fetch('/.netlify/functions/sheets-api', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updatePlaidConnection',
          data: updatedConnection
        })
      });
      
      // Refresh connections list
      await loadConnections();
      
      setSuccess('Connection refreshed successfully!');
    } catch (err) {
      setError('Failed to refresh connection: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const disconnectConnection = async (connection) => {
    try {
      await fetch('/.netlify/functions/sheets-api', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'deletePlaidConnection',
          id: connection.id
        })
      });
      
      // Refresh connections list
      await loadConnections();
      
      // Clear current selection if it was the deleted connection
      if (selectedConnection && selectedConnection.id === connection.id) {
        setSelectedConnection(null);
        setAccounts([]);
        setSelectedAccounts([]);
      }
      
      setSuccess('Connection removed successfully!');
    } catch (err) {
      setError('Failed to remove the connection: ' + err.message);
    }
  };

  const importTransactions = async () => {
    if (!selectedConnection || selectedAccounts.length === 0) {
      setError('Please select a connection and accounts first');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      setImportProgress(0);

      // Get transactions for the last 90 days, but with hard cutoff at 8/8/2025
      const endDate = new Date().toISOString().split('T')[0];
      const hardCutoffDate = '2025-08-08'; // Hard cutoff date
      const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      
      // Use the later of the two dates as the start date
      const startDate = ninetyDaysAgo > hardCutoffDate ? ninetyDaysAgo : hardCutoffDate;

      const response = await fetch('/.netlify/functions/plaid-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'getTransactions',
          accessToken: selectedConnection.accessToken,
          startDate: startDate,
          endDate: endDate,
          accountIds: selectedAccounts
        })
      });

      if (!response.ok) throw new Error('Failed to fetch transactions');
      
      const data = await response.json();
      const plaidTransactions = data.transactions;

      // Filter out transactions before the hard cutoff date
      const filteredTransactions = plaidTransactions.filter(tx => {
        const txDate = new Date(tx.date);
        const cutoffDate = new Date(hardCutoffDate);
        return txDate >= cutoffDate;
      });

      // Double-check: ensure no transactions before cutoff date
      const invalidTransactions = filteredTransactions.filter(tx => {
        const txDate = new Date(tx.date);
        const cutoffDate = new Date(hardCutoffDate);
        return txDate < cutoffDate;
      });

      if (invalidTransactions.length > 0) {
        console.warn(`Warning: Found ${invalidTransactions.length} transactions before cutoff date that should have been filtered out`);
        console.warn('Invalid transactions:', invalidTransactions.map(tx => ({ date: tx.date, name: tx.name })));
      }

      console.log(`Plaid returned ${plaidTransactions.length} transactions`);
      console.log(`After filtering for date >= ${hardCutoffDate}: ${filteredTransactions.length} transactions`);
      console.log(`Date range: ${startDate} to ${endDate}`);

      // Transform Plaid transactions to our format
      const transformedTransactions = filteredTransactions.map(tx => {
        // Find the account details for better naming
        const account = accounts.find(acc => acc.account_id === tx.account_id);
        const accountName = account ? account.name : 'Unknown Account';
        const accountMask = account ? account.mask : '';
        
        // Create a more robust and readable transaction ID
        const safeName = (tx.name || tx.merchant_name || 'Unknown')
          .replace(/[^a-zA-Z0-9]/g, '')
          .substring(0, 15)
          .toLowerCase();
        
        const transactionId = `plaid_${tx.transaction_id || tx.id || 'tx'}_${tx.account_id}_${tx.date}_${Math.abs(tx.amount)}_${safeName}`;
        
        return {
          id: transactionId,
          date: tx.date,
          name: tx.name || tx.merchant_name || 'Unknown Transaction',
          amount: tx.amount,
          status: tx.pending ? 'pending' : 'posted',
          category: tx.personal_finance_category?.primary || '',
          account: accountName, // Use account name instead of account_id
          accountMask: accountMask,
          type: 'regular',
          note: '',
          recurring: false,
          tags: '',
          excluded: false,
          reviewed: false
        };
      });

      // Log transaction count for debugging
      console.log(`Total transactions to import: ${transformedTransactions.length}`);

      // Import to our system
      const importResponse = await fetch('/.netlify/functions/sheets-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'importCSV',
          data: transformedTransactions
        })
      });

      if (!importResponse.ok) throw new Error('Failed to import transactions');
      
      const importData = await importResponse.json();
      const skippedMessage = importData.skipped > 0 ? ` (${importData.skipped} duplicates skipped)` : '';
      setSuccess(`Successfully imported ${importData.imported} transactions!${skippedMessage} (Filtered from ${plaidTransactions.length} total)`);
      
      console.log(`Import complete: ${importData.imported} imported, ${importData.skipped} skipped`);
      
      // Update last sync time
      const updatedConnection = {
        ...selectedConnection,
        lastSync: new Date().toISOString()
      };
      
      await fetch('/.netlify/functions/sheets-api', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updatePlaidConnection',
          data: updatedConnection
        })
      });
      
      // Refresh connections list
      await loadConnections();
      
      // Notify parent component
      if (onTransactionsImported) {
        onTransactionsImported(transformedTransactions);
      }
      
    } catch (err) {
      setError('Failed to import transactions: ' + err.message);
    } finally {
      setIsLoading(false);
      setImportProgress(0);
    }
  };

  const handleAccountToggle = (accountId) => {
    setSelectedAccounts(prev => 
      prev.includes(accountId)
        ? prev.filter(id => id !== accountId)
        : [...prev, accountId]
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Building2 className="h-6 w-6 text-blue-600" />
            <h2 className="text-xl font-semibold text-gray-900">Bank Account Connections</h2>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={async () => {
                setIsLoading(true);
                try {
                  for (const connection of connections) {
                    try {
                      const validityResponse = await fetch('/.netlify/functions/plaid-api', {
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
                          
                          await fetch('/.netlify/functions/sheets-api', {
                            method: 'PUT',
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
                  
                  // Refresh connections list to show updated statuses
                  await loadConnections();
                  setSuccess('All connections checked successfully!');
                } catch (err) {
                  setError('Failed to check connections: ' + err.message);
                } finally {
                  setIsLoading(false);
                }
              }}
              disabled={isLoading || connections.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 bg-gray-600 text-white font-medium rounded-lg hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
              title="Check validity of all connections"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
              Check All
            </button>
            <button
              onClick={() => setShowNewConnection(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Connection
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-md">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-500" />
              <span className="text-red-700">{error}</span>
            </div>
          </div>
        )}

        {success && (
          <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-md">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-500" />
              <span className="text-green-700">{success}</span>
            </div>
          </div>
        )}

        {/* Existing Connections */}
        {connections.length > 0 && (
          <div className="mb-6">
            <h3 className="text-lg font-medium text-gray-900 mb-3">Your Connections</h3>
            <div className="space-y-3">
              {connections.map(connection => (
                                 <div
                   key={connection.id}
                   className={`p-4 border rounded-lg transition-colors ${
                     selectedConnection?.id === connection.id
                       ? 'border-blue-500 bg-blue-50'
                       : connection.status === 'active'
                       ? 'border-gray-200 hover:border-gray-300 cursor-pointer'
                       : 'border-amber-200 bg-amber-50 cursor-not-allowed'
                   }`}
                   onClick={() => connection.status === 'active' && handleConnectionSelect(connection)}
                 >
                  <div className="flex items-center justify-between">
                                         <div className="flex items-center gap-3">
                       <BanknoteIcon className="h-5 w-5 text-gray-500" />
                       <div>
                         <div className="font-medium text-gray-900">{connection.institutionName}</div>
                         <div className="text-sm text-gray-500">
                           Last sync: {new Date(connection.lastSync).toLocaleDateString()}
                         </div>
                         {connection.status !== 'active' && (
                           <div className="text-sm text-amber-600 font-medium">
                             {connection.status === 'needs_reauth' ? 'Needs re-authentication' : 'Connection expired'}
                           </div>
                         )}
                       </div>
                     </div>
                    <div className="flex items-center gap-2">
                                             <button
                         onClick={(e) => {
                           e.stopPropagation();
                           refreshConnection(connection);
                         }}
                         disabled={connection.status !== 'active'}
                         className={`p-2 rounded-md ${
                           connection.status === 'active'
                             ? 'text-gray-500 hover:text-blue-600 hover:bg-blue-50'
                             : 'text-gray-300 cursor-not-allowed'
                         }`}
                         title={connection.status === 'active' ? 'Refresh connection' : 'Connection needs attention'}
                       >
                         <RefreshCw className="h-4 w-4" />
                       </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          disconnectConnection(connection);
                        }}
                        className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-md"
                        title="Remove connection"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* New Connection Flow */}
        {showNewConnection && (
          <div className="text-center p-6 border-2 border-dashed border-gray-300 rounded-lg">
            <p className="text-gray-600 mb-4">
              Connect a new bank account to automatically import transactions.
            </p>
            <button
              onClick={() => open()}
              disabled={!ready || isLoading}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Building2 className="h-5 w-5" />
              )}
              Connect Bank Account
            </button>
          </div>
        )}

        {/* Account Selection and Import */}
        {selectedConnection && accounts.length > 0 && (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-3">
                Select Accounts to Import from {selectedConnection.institutionName}
              </h3>
              <div className="space-y-2">
                {accounts.map(account => (
                  <label key={account.account_id} className="flex items-center gap-3 p-3 border rounded-lg hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={selectedAccounts.includes(account.account_id)}
                      onChange={() => handleAccountToggle(account.account_id)}
                      className="h-4 w-4 text-blue-600 rounded border-gray-300"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        {account.type === 'credit' ? (
                          <CreditCard className="h-4 w-4 text-gray-500" />
                        ) : (
                          <Building2 className="h-4 w-4 text-gray-500" />
                        )}
                        <span className="font-medium">{account.name}</span>
                        <span className="text-sm text-gray-500">({account.mask})</span>
                      </div>
                      <div className="text-sm text-gray-600">
                        {account.type} • {account.subtype}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-medium">
                        ${account.balances.current?.toFixed(2) || '0.00'}
                      </div>
                      <div className="text-sm text-gray-500">
                        {account.balances.available ? `Available: $${account.balances.available.toFixed(2)}` : ''}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Import Actions */}
            <div className="flex gap-3">
              <button
                onClick={importTransactions}
                disabled={selectedAccounts.length === 0 || isLoading}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Download className="h-5 w-5" />
                )}
                Import Transactions
              </button>
            </div>

            {isLoading && importProgress > 0 && (
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${importProgress}%` }}
                ></div>
              </div>
            )}
          </div>
        )}

        {/* No Connections State */}
        {connections.length === 0 && !showNewConnection && (
          <div className="text-center p-8 border-2 border-dashed border-gray-300 rounded-lg">
            <BanknoteIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No bank connections yet</h3>
            <p className="text-gray-600 mb-4">
              Connect your first bank account to start automatically importing transactions.
            </p>
            <button
              onClick={() => setShowNewConnection(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700"
            >
              <Plus className="h-5 w-5" />
              Connect Bank Account
            </button>
          </div>
        )}
      </div>

      <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-md">
        <h4 className="font-medium text-blue-900 mb-2">How it works:</h4>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• Connect multiple bank accounts securely through Plaid</li>
          <li>• Your connections are saved and persist between sessions</li>
          <li>• Select which accounts to import transactions from</li>
          <li>• Import up to 90 days of transaction history (with hard cutoff at 8/8/2025)</li>
          <li>• Refresh connections to get the latest account information</li>
          <li>• Transactions are imported without categories (can be manually assigned later)</li>
          <li>• Duplicate transactions are automatically skipped</li>
        </ul>
      </div>
    </div>
  );
};

export default PlaidIntegration;
