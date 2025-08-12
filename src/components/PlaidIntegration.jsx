import { useState, useEffect, useCallback } from 'react';
import { usePlaidLink } from 'react-plaid-link';
import { Building2, CreditCard, Loader2, AlertCircle, CheckCircle, Download, Trash2 } from 'lucide-react';

const PlaidIntegration = ({ 
  onTransactionsImported
}) => {
  const [linkToken, setLinkToken] = useState(null);
  const [accessToken, setAccessToken] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [selectedAccounts, setSelectedAccounts] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [importProgress, setImportProgress] = useState(0);

  // Initialize Plaid Link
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
        setAccessToken(data.access_token);
        
        // Get accounts
        await fetchAccounts(data.access_token);
        
        setSuccess('Successfully connected to your bank account!');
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
    }
  });

  // Create link token on component mount
  useEffect(() => {
    createLinkToken();
  }, []);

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

  const fetchAccounts = async (token) => {
    try {
      const response = await fetch('/.netlify/functions/plaid-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'getAccounts',
          accessToken: token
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

  const importTransactions = async () => {
    if (!accessToken || selectedAccounts.length === 0) {
      setError('Please connect to a bank account and select accounts first');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      setImportProgress(0);

      // Get transactions for the last 90 days
      const endDate = new Date().toISOString().split('T')[0];
      const startDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      const response = await fetch('/.netlify/functions/plaid-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'getTransactions',
          accessToken: accessToken,
          startDate: startDate,
          endDate: endDate,
          accountIds: selectedAccounts
        })
      });

      if (!response.ok) throw new Error('Failed to fetch transactions');
      
      const data = await response.json();
      console.log(data);
      const plaidTransactions = data.transactions;

      // Transform Plaid transactions to our format
      const transformedTransactions = plaidTransactions.map(tx => ({
        date: tx.date,
        name: tx.name || tx.merchant_name  || 'Unknown Transaction',
        amount: tx.amount,
        status: tx.pending ? 'pending' : 'posted',
        // category: ,
        account: tx.account_id,
        accountMask: accounts.find(acc => acc.account_id === tx.account_id)?.mask || '',
        type: 'regular', // Default to regular since Plaid doesn't provide transaction types
        note: '',
        recurring: false,
        tags: '',
        excluded: false,
        reviewed: false // Plaid imports default to reviewed = false
      }));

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
      setSuccess(`Successfully imported ${importData.imported} transactions!`);
      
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

  const disconnectAccount = () => {
    setAccessToken(null);
    setAccounts([]);
    setSelectedAccounts([]);
    setSuccess(null);
    setError(null);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="flex items-center gap-3 mb-6">
          <Building2 className="h-6 w-6 text-blue-600" />
          <h2 className="text-xl font-semibold text-gray-900">Bank Account Connection</h2>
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

      {!accessToken ? (
        <div className="text-center">
          <p className="text-gray-600 mb-4">
            Connect your bank account to automatically import transactions and track your spending.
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
      ) : (
        <div className="space-y-6">
          {/* Account Selection */}
          <div>
            <h3 className="text-lg font-medium text-gray-900 mb-3">Select Accounts to Import</h3>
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
            
            <button
              onClick={disconnectAccount}
              className="px-4 py-2 border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50"
            >
              Disconnect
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
      </div>

      <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-md">
        <h4 className="font-medium text-blue-900 mb-2">How it works:</h4>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• Connect your bank account securely through Plaid</li>
          <li>• Select which accounts to import transactions from</li>
          <li>• Import up to 90 days of transaction history</li>
          <li>• Transactions are automatically categorized and added to your budget</li>
        </ul>
      </div>
    </div>
  );
};

export default PlaidIntegration;
