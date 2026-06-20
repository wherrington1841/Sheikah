import { getGoogleAccessToken } from './google-auth.js';

// Initialize Google Sheets API
async function getSheets(privateKey, clientEmail) {
  const accessToken = await getGoogleAccessToken(privateKey, clientEmail, ['https://www.googleapis.com/auth/spreadsheets']);

  return {
    spreadsheets: {
      values: {
        get: async ({ spreadsheetId, range }) => {
          const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`, {
            headers: { Authorization: `Bearer ${accessToken}` }
          });
          if (!res.ok) throw new Error(`Google Sheets API error: ${res.statusText} (${await res.text()})`);
          return { data: await res.json() };
        },
        update: async ({ spreadsheetId, range, valueInputOption, resource }) => {
          const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=${valueInputOption}`, {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(resource)
          });
          if (!res.ok) throw new Error(`Google Sheets API error: ${res.statusText} (${await res.text()})`);
          return { data: await res.json() };
        },
        append: async ({ spreadsheetId, range, valueInputOption, insertDataOption, resource }) => {
          const query = new URLSearchParams({ valueInputOption });
          if (insertDataOption) query.set('insertDataOption', insertDataOption);
          const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:append?${query.toString()}`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(resource)
          });
          if (!res.ok) throw new Error(`Google Sheets API error: ${res.statusText} (${await res.text()})`);
          return { data: await res.json() };
        },
        clear: async ({ spreadsheetId, range }) => {
          const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${accessToken}` }
          });
          if (!res.ok) throw new Error(`Google Sheets API error: ${res.statusText} (${await res.text()})`);
          return { data: await res.json() };
        }
      },
      get: async ({ spreadsheetId }) => {
        const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
          headers: { Authorization: `Bearer ${accessToken}` }
        });
        if (!res.ok) throw new Error(`Google Sheets API error: ${res.statusText} (${await res.text()})`);
        return { data: await res.json() };
      },
      batchUpdate: async ({ spreadsheetId, resource }) => {
        const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(resource)
        });
        if (!res.ok) throw new Error(`Google Sheets API error: ${res.statusText} (${await res.text()})`);
        return { data: await res.json() };
      }
    }
  };
}

// Get all transactions from Google Sheets
async function getTransactions(sheets, spreadsheetId) {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: 'Transactions!A2:O', // Extended to include reviewed column
    });

    const rows = response.data.values || [];
    
    return rows.map((row, index) => ({
      id: row[13] || `txn_${index + 2}`, // Use stored ID or fallback to row number
      date: row[0] || '',
      description: row[1] || '',
      amount: parseFloat(row[2]) || 0,
      status: row[3] || 'posted',
      categoryId: parseInt(row[4]) || null, // Category ID (new)
      category: row[5] || '', // Category name for display
      excluded: row[6] === 'true' || row[6] === 'TRUE' || row[6] === true,
      tags: row[7] || '',
      type: row[8] || 'regular',
      account: row[9] || '',
      accountMask: row[10] || '',
      note: row[11] || '',
      recurring: row[12] === 'true' || row[12] === 'TRUE' || row[12] === true,
      reviewed: row[14] === 'true' || row[14] === 'TRUE' || row[14] === true, // Reviewed field
      rowIndex: index + 2, // Store the actual row number for deletion
    }));
  } catch (error) {
    console.error('Error getting transactions:', error);
    return [];
  }
}

// Get all categories from Google Sheets
async function getCategories(sheets, spreadsheetId) {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: 'Categories!A2:E', // ID, Name, Color, Icon ID, Budget
    });

    const rows = response.data.values || [];
    
    return rows.map((row, index) => ({
      id: parseInt(row[0]) || index + 1,
      name: row[1] || '',
      color: row[2] || '#3b82f6',
      iconId: parseInt(row[3]) || 0,
      budget: row[4] !== undefined && row[4] !== '' ? parseFloat(row[4]) : 0,
    }));
  } catch (error) {
    console.error('Error getting categories:', error);
    return [];
  }
}

// Add a new transaction to Google Sheets
async function addTransaction(sheets, spreadsheetId, transaction) {
  try {
    // Get category ID from category name if not provided
    let categoryId = transaction.categoryId || null;
    let categoryName = transaction.category || '';
    
    if (!categoryId && categoryName) {
      const categories = await getCategories(sheets, spreadsheetId);
      const category = categories.find(cat => cat.name === categoryName);
      categoryId = category ? category.id : null;
    }

    const values = [[
      transaction.date || '',
      transaction.description || '',
      transaction.amount || 0,
      transaction.status || 'posted',
      categoryId, // Category ID
      categoryName, // Category name for display
      transaction.excluded || false,
      transaction.tags || '',
      transaction.type || 'regular',
      transaction.account || '',
      transaction.accountMask || '',
      transaction.note || '',
      transaction.recurring || false,
      transaction.id || `txn_${Date.now()}_${Math.floor(Math.random() * 1000)}`, // Store the transaction ID
      transaction.reviewed !== undefined ? transaction.reviewed : true, // Default to true for manual additions
    ]];

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: 'Transactions!A:O',
      valueInputOption: 'USER_ENTERED',
      insertDataOption: 'INSERT_ROWS',
      resource: { values },
    });

    return { ...transaction, categoryId, category: categoryName };
  } catch (error) {
    console.error('Error adding transaction:', error);
    throw error;
  }
}

// Update a transaction in Google Sheets
async function updateTransaction(sheets, spreadsheetId, transaction) {
  try {
    // Get category ID from category name if not provided
    let categoryId = transaction.categoryId || null;
    let categoryName = transaction.category || '';
    
    if (!categoryId && categoryName) {
      const categories = await getCategories(sheets, spreadsheetId);
      const category = categories.find(cat => cat.name === categoryName);
      categoryId = category ? category.id : null;
    }

    // Get current data to find the row
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: 'Transactions!A:O',
    });

    const rows = response.data.values || [];
    // Find the row by ID (stored in column N, index 13)
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false; // Skip header row
      const storedId = String(row[13] || '').trim();
      const searchId = String(transaction.id || '').trim();
      const fallbackId = `txn_${index + 1}`;
      
      return storedId === searchId || fallbackId === searchId;
    });
    
    if (rowIndex > 0) { // Don't update header row
      const range = `Transactions!A${rowIndex + 1}:O${rowIndex + 1}`;
      
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: range,
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [[
            transaction.date || '',
            transaction.description || '',
            transaction.amount || 0,
            transaction.status || 'posted',
            categoryId, // Category ID
            categoryName, // Category name for display
            transaction.excluded || false,
            transaction.tags || '',
            transaction.type || 'regular',
            transaction.account || '',
            transaction.accountMask || '',
            transaction.note || '',
            transaction.recurring || false,
            transaction.id,
            transaction.reviewed !== undefined ? transaction.reviewed : true, // Preserve reviewed status
          ]],
        },
      });
      
    } else {
      console.error(`Transaction with ID ${transaction.id} not found for update. Available rows:`, rows.map((row, i) => ({ index: i, id: row[14] })));
      throw new Error(`Transaction with ID ${transaction.id} not found for update`);
    }

    return { ...transaction, categoryId, category: categoryName };
  } catch (error) {
    console.error('Error updating transaction:', error);
    throw error;
  }
}

// Delete a transaction from Google Sheets
async function deleteTransaction(sheets, spreadsheetId, id) {
  try {
    // Get spreadsheet metadata to find the Transactions sheet ID
    const spreadsheetInfo = await sheets.spreadsheets.get({
      spreadsheetId,
    });

    const transactionsSheet = spreadsheetInfo.data.sheets.find(
      sheet => sheet.properties.title === 'Transactions'
    );

    if (!transactionsSheet) {
      throw new Error('Transactions sheet not found');
    }

    const sheetId = transactionsSheet.properties.sheetId;

    // Get current data to find the row
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: 'Transactions!A:N',
    });

    const rows = response.data.values || [];
    // Find the row by ID (stored in column N, index 13)
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false; // Skip header row
      return row[13] === id || `txn_${index + 1}` === id;
    });
    
    if (rowIndex > 0) { // Don't delete header row
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        resource: {
          requests: [{
            deleteDimension: {
              range: {
                sheetId: sheetId, // Use the actual sheet ID
                dimension: 'ROWS',
                startIndex: rowIndex,
                endIndex: rowIndex + 1,
              },
            },
          }],
        },
      });
    } else {
      console.log(`Transaction with ID ${id} not found for deletion`);
    }
  } catch (error) {
    console.error('Error deleting transaction:', error);
    throw error;
  }
}

// Add a new category to Google Sheets
async function addCategory(sheets, spreadsheetId, category) {
  try {
    // Get the next available ID
    const categories = await getCategories(sheets, spreadsheetId);
    const maxId = categories.length > 0 ? Math.max(...categories.map(c => c.id)) : 0;
    const newId = maxId + 1;

    const values = [[
      newId,
      category.name,
      category.color,
      category.iconId || 0,
      category.budget !== undefined && category.budget !== null ? Number(category.budget) : 0,
    ]];

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: 'Categories!A:E',
      valueInputOption: 'USER_ENTERED',
      insertDataOption: 'INSERT_ROWS',
      resource: { values },
    });

    return { ...category, id: newId };
  } catch (error) {
    console.error('Error adding category:', error);
    throw error;
  }
}

// Update a category in Google Sheets
async function updateCategory(sheets, spreadsheetId, category) {
  try {
    // Get current data to find the row
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: 'Categories!A:E',
    });

    const rows = response.data.values || [];
    // Find the row by ID (stored in column A, index 0)
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false; // Skip header row
      return parseInt(row[0]) === category.id;
    });
    
    if (rowIndex > 0) { // Don't update header row
      const range = `Categories!A${rowIndex + 1}:E${rowIndex + 1}`;
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: range,
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [[
            category.id,
            category.name,
            category.color,
            category.iconId || 0,
            category.budget !== undefined && category.budget !== null ? Number(category.budget) : 0,
          ]],
        },
      });
    } else {
      throw new Error(`Category with ID ${category.id} not found for update`);
    }

    return category;
  } catch (error) {
    console.error('Error updating category:', error);
    throw error;
  }
}

// Delete a category from Google Sheets
async function deleteCategory(sheets, spreadsheetId, id) {
  try {
    // Get spreadsheet metadata to find the Categories sheet ID
    const spreadsheetInfo = await sheets.spreadsheets.get({
      spreadsheetId,
    });

    const categoriesSheet = spreadsheetInfo.data.sheets.find(
      sheet => sheet.properties.title === 'Categories'
    );

    if (!categoriesSheet) {
      throw new Error('Categories sheet not found');
    }

    const sheetId = categoriesSheet.properties.sheetId;

    // Get current data to find the row
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: 'Categories!A:D',
    });

    const rows = response.data.values || [];
    // Find the row by ID (stored in column A, index 0)
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false; // Skip header row
      return parseInt(row[0]) === id;
    });
    
    if (rowIndex > 0) { // Don't delete header row
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        resource: {
          requests: [{
            deleteDimension: {
              range: {
                sheetId: sheetId, // Use the actual sheet ID
                dimension: 'ROWS',
                startIndex: rowIndex,
                endIndex: rowIndex + 1,
              },
            },
          }],
        },
      });
    } else {
      console.log(`Category with ID ${id} not found for deletion`);
    }
  } catch (error) {
    console.error('Error deleting category:', error);
    throw error;
  }
}

// Import multiple transactions from CSV data
async function importTransactions(sheets, spreadsheetId, csvData) {
  try {
    // Step 1: Get existing transactions to check for duplicates
    const existingTransactions = await getTransactions(sheets, spreadsheetId);
    const existingIds = new Set(existingTransactions.map(tx => tx.id));
    
    // Step 2: Filter out transactions that already exist
    const newTransactions = csvData.filter(transaction => {
      // Skip if transaction already exists (has same ID)
      return !existingIds.has(transaction.id);
    });
    
    if (newTransactions.length === 0) {
      return {
        imported: 0,
        categoriesCreated: 0,
        skipped: csvData.length
      };
    }
    
    // Step 3: No category matching needed - just import transactions
    const values = newTransactions.map((transaction) => {
      const originalAmount = parseFloat(transaction.amount) || 0;
      const correctedAmount = -originalAmount; // Flip the sign
      const transactionType = transaction.type || 'regular';
      const transactionId = transaction.id || `txn_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      return [
        convertExcelDate(transaction.date),
        transaction.name || '',
        correctedAmount,
        transaction.status || 'posted',
        null,
        '',
        transaction.excluded === 'true' || transaction.excluded === 'TRUE' || transaction.excluded === true,
        transaction.tags || '',
        transactionType,
        transaction.account || '',
        transaction.accountMask || '',
        transaction.note || '',
        transaction.recurring === 'true' || transaction.recurring === 'TRUE' || transaction.recurring === true,
        transactionId,
        transaction.reviewed !== undefined ? transaction.reviewed : true,
      ];
    });

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: 'Transactions!A:O', // Extended to O to include category ID
      valueInputOption: 'USER_ENTERED',
      insertDataOption: 'INSERT_ROWS',
      resource: { values },
    });

    return {
      imported: values.length,
      categoriesCreated: 0,
      skipped: csvData.length - newTransactions.length
    };
  } catch (error) {
    console.error('Error importing transactions:', error);
    throw error;
  }
}

// Convert Excel date serial number to proper date string
function convertExcelDate(dateValue) {
  if (!dateValue) return '';
  
  if (typeof dateValue === 'string' && dateValue.match(/^\d{4}-\d{2}-\d{2}$/)) {
    return dateValue;
  }
  
  const serialNumber = parseFloat(dateValue);
  if (!isNaN(serialNumber) && serialNumber > 1 && serialNumber < 100000) {
    const excelEpoch = new Date(1899, 11, 30);
    const date = new Date(excelEpoch.getTime() + serialNumber * 24 * 60 * 60 * 1000);
    
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    
    return `${year}-${month}-${day}`;
  }
  
  const parsedDate = new Date(dateValue);
  if (!isNaN(parsedDate.getTime())) {
    const year = parsedDate.getFullYear();
    const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
    const day = String(parsedDate.getDate()).padStart(2, '0');
    
    return `${year}-${month}-${day}`;
  }
  
  console.warn(`Could not parse date: ${dateValue}`);
  return dateValue;
}

// Delete all data (transactions and categories)
async function deleteAllData(sheets, spreadsheetId) {
  try {
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: 'Transactions!A:O',
    });
    
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: 'Transactions!A1:N1',
      valueInputOption: 'USER_ENTERED',
      resource: { values: [['Date', 'Description', 'Amount', 'Status', 'Category ID', 'Category', 'Excluded', 'Tags', 'Type', 'Account', 'Account Mask', 'Note', 'Recurring', 'ID']] },
    });
    
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: 'Categories!A:E',
    });
    
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: 'Categories!A1:E1',
      valueInputOption: 'USER_ENTERED',
      resource: { values: [['ID', 'Name', 'Color', 'Icon ID', 'Budget']] },
    });
    
    return {
      success: true,
      message: 'All data cleared successfully. Sheets reset to initial state.'
    };
  } catch (error) {
    console.error('Error deleting all data:', error);
    throw error;
  }
}

// Delete all transactions only (preserves categories)
async function deleteAllTransactions(sheets, spreadsheetId) {
  try {
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: 'Transactions!A:O',
    });
    
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: 'Transactions!A1:N1',
      valueInputOption: 'USER_ENTERED',
      resource: { values: [['Date', 'Description', 'Amount', 'Status', 'Category ID', 'Category', 'Excluded', 'Tags', 'Type', 'Account', 'Account Mask', 'Note', 'Recurring', 'ID']] },
    });
    
    return {
      success: true,
      message: 'All transactions cleared successfully. Categories preserved.'
    };
  } catch (error) {
    console.error('Error deleting all transactions:', error);
    throw error;
  }
}

// Get all Plaid connections from Google Sheets
async function getPlaidConnections(sheets, spreadsheetId) {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: 'PlaidConnections!A2:H',
    });

    const rows = response.data.values || [];
    
    return rows.map((row, index) => ({
      id: row[0] || `conn_${index + 2}`,
      institutionName: row[1] || '',
      accessToken: row[2] || '',
      itemId: row[3] || '',
      lastSync: row[4] || '',
      status: row[5] || 'active',
      accountIds: row[6] ? row[6].split(',').map(id => id.trim()) : [],
      createdDate: row[7] || new Date().toISOString(),
    }));
  } catch (error) {
    console.error('Error getting Plaid connections:', error);
    return [];
  }
}

// Add a new Plaid connection to Google Sheets
async function addPlaidConnection(sheets, spreadsheetId, connection) {
  try {
    const connections = await getPlaidConnections(sheets, spreadsheetId);
    const maxId = connections.length > 0 ? Math.max(...connections.map(c => parseInt(c.id.replace('conn_', '')) || 0)) : 0;
    const newId = maxId + 1;

    const values = [[
      newId,
      connection.institutionName || '',
      connection.accessToken || '',
      connection.itemId || '',
      connection.lastSync || new Date().toISOString(),
      connection.status || 'active',
      connection.accountIds ? connection.accountIds.join(',') : '',
      connection.createdDate || new Date().toISOString(),
    ]];

    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: 'PlaidConnections!A:H',
      valueInputOption: 'USER_ENTERED',
      insertDataOption: 'INSERT_ROWS',
      resource: { values },
    });

    return { ...connection, id: newId };
  } catch (error) {
    console.error('Error adding Plaid connection:', error);
    throw error;
  }
}

// Update a Plaid connection in Google Sheets
async function updatePlaidConnection(sheets, spreadsheetId, connection) {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: 'PlaidConnections!A:H',
    });

    const rows = response.data.values || [];
    
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false;
      const rowId = parseInt(row[0]);
      const connectionId = parseInt(connection.id);
      return rowId === connectionId;
    });
    
    if (rowIndex > 0) {
      const range = `PlaidConnections!A${rowIndex + 1}:H${rowIndex + 1}`;
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: range,
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [[
            connection.id,
            connection.institutionName || '',
            connection.accessToken || '',
            connection.itemId || '',
            connection.lastSync || new Date().toISOString(),
            connection.status || 'active',
            connection.accountIds ? connection.accountIds.join(',') : '',
            connection.createdDate || new Date().toISOString(),
          ]],
        },
      });
    } else {
      throw new Error(`Plaid connection with ID ${connection.id} not found for update`);
    }

    return connection;
  } catch (error) {
    console.error('Error updating Plaid connection:', error);
    throw error;
  }
}

// Delete a Plaid connection from Google Sheets
async function deletePlaidConnection(sheets, spreadsheetId, id) {
  try {
    const spreadsheetInfo = await sheets.spreadsheets.get({
      spreadsheetId,
    });

    const plaidConnectionsSheet = spreadsheetInfo.data.sheets.find(
      sheet => sheet.properties.title === 'PlaidConnections'
    );

    if (!plaidConnectionsSheet) {
      throw new Error('PlaidConnections sheet not found');
    }

    const sheetId = plaidConnectionsSheet.properties.sheetId;

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: 'PlaidConnections!A:H',
    });

    const rows = response.data.values || [];
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false;
      const rowId = parseInt(row[0]);
      const deleteId = parseInt(id);
      return rowId === deleteId;
    });
    
    if (rowIndex > 0) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        resource: {
          requests: [{
            deleteDimension: {
              range: {
                sheetId: sheetId,
                dimension: 'ROWS',
                startIndex: rowIndex,
                endIndex: rowIndex + 1,
              },
            },
          }],
        },
      });
    } else {
      console.log(`Plaid connection with ID ${id} not found for deletion`);
    }
  } catch (error) {
    console.error('Error deleting Plaid connection:', error);
    throw error;
  }
}

// Initialize sheets if they don't exist
async function initializeSheets(sheets, spreadsheetId) {
  try {
    const response = await sheets.spreadsheets.get({
      spreadsheetId,
    });

    const sheetNames = response.data.sheets.map(sheet => sheet.properties.title);

    if (!sheetNames.includes('Transactions')) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        resource: {
          requests: [{
            addSheet: {
              properties: {
                title: 'Transactions',
              },
            },
          }],
        },
      });

      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: 'Transactions!A1:O1',
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [['Date', 'Description', 'Amount', 'Status', 'Category ID', 'Category', 'Excluded', 'Tags', 'Type', 'Account', 'Account Mask', 'Note', 'Recurring', 'ID', 'Reviewed']],
        },
      });
    }

    if (!sheetNames.includes('Categories')) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        resource: {
          requests: [{
            addSheet: {
              properties: {
                title: 'Categories',
              },
            },
          }],
        },
      });

      const defaultCategories = [
        ['ID', 'Name', 'Color', 'Icon ID', 'Budget'],
        [1, 'Food & Dining', '#ef4444', 0, 0],
        [2, 'Transportation', '#f97316', 1, 0],
        [3, 'Shopping', '#eab308', 2, 0],
        [4, 'Entertainment', '#84cc16', 3, 0],
        [5, 'Bills & Utilities', '#06b6d4', 4, 0],
        [6, 'Salary', '#10b981', 5, 0],
        [7, 'Freelance', '#8b5cf6', 0, 0],
      ];

      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: 'Categories!A1:E8',
        valueInputOption: 'USER_ENTERED',
        resource: { values: defaultCategories },
      });
    }

    if (!sheetNames.includes('PlaidConnections')) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        resource: {
          requests: [{
            addSheet: {
              properties: {
                title: 'PlaidConnections',
              },
            },
          }],
        },
      });

      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: 'PlaidConnections!A1:H1',
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [['ID', 'Institution Name', 'Access Token', 'Item ID', 'Last Sync', 'Status', 'Account IDs', 'Created Date']],
        },
      });
    }
  } catch (error) {
    console.error('Error initializing sheets:', error);
    throw error;
  }
}

export async function onRequest(context) {
  const { request, env } = context;

  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Content-Type': 'application/json',
  };

  if (request.method === 'OPTIONS') {
    return new Response('', { status: 200, headers });
  }

  const spreadsheetId = env.GOOGLE_SHEETS_ID;
  const privateKey = env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const clientEmail = env.GOOGLE_CLIENT_EMAIL;

  if (!spreadsheetId || !privateKey || !clientEmail) {
    return new Response(JSON.stringify({
      error: 'Missing required environment variables. Please check GOOGLE_SHEETS_ID, GOOGLE_PRIVATE_KEY, and GOOGLE_CLIENT_EMAIL.',
    }), {
      status: 500,
      headers,
    });
  }

  try {
    const sheets = await getSheets(privateKey, clientEmail);
    await initializeSheets(sheets, spreadsheetId);

    if (request.method === 'GET') {
      const [transactions, categories, plaidConnections] = await Promise.all([
        getTransactions(sheets, spreadsheetId),
        getCategories(sheets, spreadsheetId),
        getPlaidConnections(sheets, spreadsheetId),
      ]);

      return new Response(JSON.stringify({ transactions, categories, plaidConnections }), { status: 200, headers });
    }

    if (request.method === 'POST') {
      const bodyText = await request.text();
      const body = JSON.parse(bodyText);
      
      if (body.action === 'addTransaction') {
        const newTransaction = await addTransaction(sheets, spreadsheetId, body.data);
        return new Response(JSON.stringify(newTransaction), { status: 200, headers });
      }

      if (body.action === 'addCategory') {
        const newCategory = await addCategory(sheets, spreadsheetId, body.data);
        return new Response(JSON.stringify(newCategory), { status: 200, headers });
      }

      if (body.action === 'importCSV') {
        const importedCount = await importTransactions(sheets, spreadsheetId, body.data);
        return new Response(JSON.stringify({ imported: importedCount }), { status: 200, headers });
      }

      if (body.action === 'addPlaidConnection') {
        const newConnection = await addPlaidConnection(sheets, spreadsheetId, body.data);
        return new Response(JSON.stringify(newConnection), { status: 200, headers });
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    }

    if (request.method === 'PUT') {
      const bodyText = await request.text();
      const body = JSON.parse(bodyText);
      
      if (body.action === 'updateTransaction') {
        const updatedTransaction = await updateTransaction(sheets, spreadsheetId, body.data);
        return new Response(JSON.stringify(updatedTransaction), { status: 200, headers });
      }

      if (body.action === 'updateCategory') {
        const updatedCategory = await updateCategory(sheets, spreadsheetId, body.data);
        return new Response(JSON.stringify(updatedCategory), { status: 200, headers });
      }

      if (body.action === 'updatePlaidConnection') {
        const updatedConnection = await updatePlaidConnection(sheets, spreadsheetId, body.data);
        return new Response(JSON.stringify(updatedConnection), { status: 200, headers });
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    }

    if (request.method === 'DELETE') {
      const bodyText = await request.text();
      const body = JSON.parse(bodyText);
      
      if (body.action === 'deleteTransaction') {
        await deleteTransaction(sheets, spreadsheetId, body.id);
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
      }

      if (body.action === 'deleteCategory') {
        await deleteCategory(sheets, spreadsheetId, body.id);
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
      }

      if (body.action === 'deletePlaidConnection') {
        await deletePlaidConnection(sheets, spreadsheetId, body.id);
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
      }

      if (body.action === 'deleteAllData') {
        const result = await deleteAllData(sheets, spreadsheetId);
        return new Response(JSON.stringify(result), { status: 200, headers });
      }

      if (body.action === 'deleteAllTransactions') {
        const result = await deleteAllTransactions(sheets, spreadsheetId);
        return new Response(JSON.stringify(result), { status: 200, headers });
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    }

    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
  } catch (error) {
    console.error('Function error:', error);
    return new Response(JSON.stringify({ 
      error: 'Internal server error',
      message: error.message,
    }), {
      status: 500,
      headers,
    });
  }
}
