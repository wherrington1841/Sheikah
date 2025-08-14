const { google } = require('googleapis');

const SPREADSHEET_ID = process.env.GOOGLE_SHEETS_ID;
const PRIVATE_KEY = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
const CLIENT_EMAIL = process.env.GOOGLE_CLIENT_EMAIL;

// Initialize Google Sheets API
async function getSheets() {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      private_key: PRIVATE_KEY,
      client_email: CLIENT_EMAIL,
    },
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  const sheets = google.sheets({ version: 'v4', auth });
  return sheets;
}

// Get all transactions from Google Sheets
async function getTransactions(sheets) {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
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
async function getCategories(sheets) {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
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
async function addTransaction(sheets, transaction) {
  try {
    // Get category ID from category name if not provided
    let categoryId = transaction.categoryId || null;
    let categoryName = transaction.category || '';
    
    if (!categoryId && categoryName) {
      const categories = await getCategories(sheets);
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
      spreadsheetId: SPREADSHEET_ID,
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
async function updateTransaction(sheets, transaction) {
  try {
    // Get category ID from category name if not provided
    let categoryId = transaction.categoryId || null;
    let categoryName = transaction.category || '';
    
    if (!categoryId && categoryName) {
      const categories = await getCategories(sheets);
      const category = categories.find(cat => cat.name === categoryName);
      categoryId = category ? category.id : null;
    }

    // Get current data to find the row
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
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
        spreadsheetId: SPREADSHEET_ID,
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
async function deleteTransaction(sheets, id) {
  try {
    // Get spreadsheet metadata to find the Transactions sheet ID
    const spreadsheetInfo = await sheets.spreadsheets.get({
      spreadsheetId: SPREADSHEET_ID,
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
      spreadsheetId: SPREADSHEET_ID,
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
        spreadsheetId: SPREADSHEET_ID,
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
async function addCategory(sheets, category) {
  try {
    // Get the next available ID
    const categories = await getCategories(sheets);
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
      spreadsheetId: SPREADSHEET_ID,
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
async function updateCategory(sheets, category) {
  try {
    // Get current data to find the row
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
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
        spreadsheetId: SPREADSHEET_ID,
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
async function deleteCategory(sheets, id) {
  try {
    // Get spreadsheet metadata to find the Categories sheet ID
    const spreadsheetInfo = await sheets.spreadsheets.get({
      spreadsheetId: SPREADSHEET_ID,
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
      spreadsheetId: SPREADSHEET_ID,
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
        spreadsheetId: SPREADSHEET_ID,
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

// Generate a random color for categories from a predefined set
function generateRandomColor() {
  // Predefined set of visually appealing hex colors
  const predefinedColors = [
    '#ef4444', '#f97316', '#eab308', '#84cc16', '#10b981',
    '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#f43f5e'
  ];
  
  // Return a random color from the predefined set
  return predefinedColors[Math.floor(Math.random() * predefinedColors.length)];
}

// Import multiple transactions from CSV data
async function importTransactions(sheets, csvData) {
  try {
    // Step 1: Get existing transactions to check for duplicates
    const existingTransactions = await getTransactions(sheets);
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
      // Flip the amount sign - CSV has negative for income, positive for expenses
      // We want positive for income, negative for expenses in our system
      const originalAmount = parseFloat(transaction.amount) || 0;
      const correctedAmount = -originalAmount; // Flip the sign
      
      // Use ONLY the type from CSV, no automatic determination
      const transactionType = transaction.type || 'regular';
      
      // Use the consistent ID that was passed in (no timestamp generation)
      const transactionId = transaction.id || `txn_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      // Default category to null
      const matchedCategoryId = null;
      
      return [
        convertExcelDate(transaction.date),
        transaction.name || '',
        correctedAmount, // Store the actual signed value (positive for income, negative for expenses)
        transaction.status || 'posted',
        null, // No category assigned
        '', // No category name stored
        transaction.excluded === 'true' || transaction.excluded === 'TRUE' || transaction.excluded === true,
        transaction.tags || '',
        transactionType, // Use ONLY the CSV type field
        transaction.account || '',
        transaction.accountMask || '',
        transaction.note || '',
        transaction.recurring === 'true' || transaction.recurring === 'TRUE' || transaction.recurring === true,
        transactionId, // Use the consistent ID
        transaction.reviewed !== undefined ? transaction.reviewed : true, // Use provided reviewed value or default to true for CSV imports
      ];
    });

    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Transactions!A:O', // Extended to O to include category ID
      valueInputOption: 'USER_ENTERED',
      insertDataOption: 'INSERT_ROWS',
      resource: { values },
    });

    return {
      imported: values.length,
      categoriesCreated: 0, // Never create new categories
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
  
  // Check if it's already a proper date string (YYYY-MM-DD format)
  if (typeof dateValue === 'string' && dateValue.match(/^\d{4}-\d{2}-\d{2}$/)) {
    return dateValue;
  }
  
  // Check if it's an Excel serial number (5-digit number)
  const serialNumber = parseFloat(dateValue);
  if (!isNaN(serialNumber) && serialNumber > 1 && serialNumber < 100000) {
    // Excel date serial: days since January 1, 1900 (with Excel's leap year bug)
    // Excel incorrectly treats 1900 as a leap year, so we need to adjust
    const excelEpoch = new Date(1899, 11, 30); // December 30, 1899
    const date = new Date(excelEpoch.getTime() + serialNumber * 24 * 60 * 60 * 1000);
    
    // Format as YYYY-MM-DD
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    
    return `${year}-${month}-${day}`;
  }
  
  // Try to parse as any other date format
  const parsedDate = new Date(dateValue);
  if (!isNaN(parsedDate.getTime())) {
    const year = parsedDate.getFullYear();
    const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
    const day = String(parsedDate.getDate()).padStart(2, '0');
    
    return `${year}-${month}-${day}`;
  }
  
  console.warn(`Could not parse date: ${dateValue}`);
  return dateValue; // Return as-is if we can't parse it
}

// Delete all data (transactions and categories) - TEMPORARY FUNCTION FOR TESTING
async function deleteAllData(sheets) {
  try {
    console.log('Starting deleteAllData function...');
    console.log('SPREADSHEET_ID:', SPREADSHEET_ID);
    
    // Instead of deleting sheets, let's clear all data and reset to initial state
    // This is safer and more likely to work
    
    // Clear all transactions data
    console.log('Clearing Transactions sheet data...');
    await sheets.spreadsheets.values.clear({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Transactions!A:O', // Clear entire sheet including headers
    });
    
    // Set up fresh column headers for Transactions
    console.log('Setting up fresh Transactions headers...');
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Transactions!A1:N1',
      valueInputOption: 'USER_ENTERED',
      resource: { values: [['Date', 'Description', 'Amount', 'Status', 'Category ID', 'Category', 'Excluded', 'Tags', 'Type', 'Account', 'Account Mask', 'Note', 'Recurring', 'ID']] },
    });
    
    // Clear all categories data
    console.log('Clearing Categories sheet data...');
    await sheets.spreadsheets.values.clear({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Categories!A:E', // Clear entire sheet including headers
    });
    
    // Set up fresh column headers for Categories
    console.log('Setting up fresh Categories headers...');
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Categories!A1:E1',
      valueInputOption: 'USER_ENTERED',
      resource: { values: [['ID', 'Name', 'Color', 'Icon ID', 'Budget']] },
    });
    
    console.log('deleteAllData completed successfully');
    return {
      success: true,
      message: 'All data cleared successfully. Sheets reset to initial state.'
    };
  } catch (error) {
    console.error('Error deleting all data:', error);
    console.error('Error details:', {
      message: error.message,
      code: error.code,
      status: error.status,
      details: error.details
    });
    throw error;
  }
}

// Delete all transactions only (preserves categories)
async function deleteAllTransactions(sheets) {
  try {
    console.log('Starting deleteAllTransactions function...');
    console.log('SPREADSHEET_ID:', SPREADSHEET_ID);
    
    // Clear all transactions data only
    console.log('Clearing Transactions sheet data...');
    await sheets.spreadsheets.values.clear({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Transactions!A:O', // Clear entire sheet including headers
    });
    
    // Set up fresh column headers for Transactions
    console.log('Setting up fresh Transactions headers...');
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Transactions!A1:N1',
      valueInputOption: 'USER_ENTERED',
      resource: { values: [['Date', 'Description', 'Amount', 'Status', 'Category ID', 'Category', 'Excluded', 'Tags', 'Type', 'Account', 'Account Mask', 'Note', 'Recurring', 'ID']] },
    });
    
    console.log('deleteAllTransactions completed successfully');
    return {
      success: true,
      message: 'All transactions cleared successfully. Categories preserved.'
    };
  } catch (error) {
    console.error('Error deleting all transactions:', error);
    console.error('Error details:', {
      message: error.message,
      code: error.code,
      status: error.status,
      details: error.details
    });
    throw error;
  }
}

// Get all Plaid connections from Google Sheets
async function getPlaidConnections(sheets) {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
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
async function addPlaidConnection(sheets, connection) {
  try {
    // Get the next available ID
    const connections = await getPlaidConnections(sheets);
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
      spreadsheetId: SPREADSHEET_ID,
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
async function updatePlaidConnection(sheets, connection) {
  try {
    // Get current data to find the row
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: 'PlaidConnections!A:H',
    });

    const rows = response.data.values || [];
    
    // Find the row by ID (stored in column A, index 0)
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false; // Skip header row
      const rowId = parseInt(row[0]);
      const connectionId = parseInt(connection.id);
      return rowId === connectionId;
    });
    
    if (rowIndex > 0) { // Don't update header row
      const range = `PlaidConnections!A${rowIndex + 1}:H${rowIndex + 1}`;
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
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
async function deletePlaidConnection(sheets, id) {
  try {
    // Get spreadsheet metadata to find the PlaidConnections sheet ID
    const spreadsheetInfo = await sheets.spreadsheets.get({
      spreadsheetId: SPREADSHEET_ID,
    });

    const plaidConnectionsSheet = spreadsheetInfo.data.sheets.find(
      sheet => sheet.properties.title === 'PlaidConnections'
    );

    if (!plaidConnectionsSheet) {
      throw new Error('PlaidConnections sheet not found');
    }

    const sheetId = plaidConnectionsSheet.properties.sheetId;

    // Get current data to find the row
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: 'PlaidConnections!A:H',
    });

    const rows = response.data.values || [];
    // Find the row by ID (stored in column A, index 0)
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false; // Skip header row
      const rowId = parseInt(row[0]);
      const deleteId = parseInt(id);
      return rowId === deleteId;
    });
    
    if (rowIndex > 0) { // Don't delete header row
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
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
async function initializeSheets(sheets) {
  try {
    // Check if the spreadsheet exists and has the required sheets
    const response = await sheets.spreadsheets.get({
      spreadsheetId: SPREADSHEET_ID,
    });

    const sheetNames = response.data.sheets.map(sheet => sheet.properties.title);

    // Create Transactions sheet if it doesn't exist
    if (!sheetNames.includes('Transactions')) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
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

      // Add headers
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: 'Transactions!A1:O1',
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [['Date', 'Description', 'Amount', 'Status', 'Category ID', 'Category', 'Excluded', 'Tags', 'Type', 'Account', 'Account Mask', 'Note', 'Recurring', 'ID', 'Reviewed']],
        },
      });
    }

    // Create Categories sheet if it doesn't exist
    if (!sheetNames.includes('Categories')) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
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

      // Add headers and default categories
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
        spreadsheetId: SPREADSHEET_ID,
        range: 'Categories!A1:E8',
        valueInputOption: 'USER_ENTERED',
        resource: { values: defaultCategories },
      });
    }

    // Create PlaidConnections sheet if it doesn't exist
    if (!sheetNames.includes('PlaidConnections')) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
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

      // Add headers for Plaid connections
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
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

exports.handler = async (event, context) => {
  // Set CORS headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  };

  // Handle preflight OPTIONS request
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers,
      body: '',
    };
  }

  // Check if required environment variables are set
  if (!SPREADSHEET_ID || !PRIVATE_KEY || !CLIENT_EMAIL) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'Missing required environment variables. Please check GOOGLE_SHEETS_ID, GOOGLE_PRIVATE_KEY, and GOOGLE_CLIENT_EMAIL.',
      }),
    };
  }

  try {
    const sheets = await getSheets();

    // Initialize sheets if needed
    await initializeSheets(sheets);

    if (event.httpMethod === 'GET') {
      // Get all data
      const [transactions, categories, plaidConnections] = await Promise.all([
        getTransactions(sheets),
        getCategories(sheets),
        getPlaidConnections(sheets),
      ]);

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ transactions, categories, plaidConnections }),
      };
    }

    if (event.httpMethod === 'POST') {
      const body = JSON.parse(event.body);
      
      if (body.action === 'addTransaction') {
        const newTransaction = await addTransaction(sheets, body.data);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(newTransaction),
        };
      }

      if (body.action === 'addCategory') {
        const newCategory = await addCategory(sheets, body.data);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(newCategory),
        };
      }

      if (body.action === 'importCSV') {
        const importedCount = await importTransactions(sheets, body.data);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ imported: importedCount }),
        };
      }

      if (body.action === 'addPlaidConnection') {
        const newConnection = await addPlaidConnection(sheets, body.data);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(newConnection),
        };
      }

      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Invalid action' }),
      };
    }

    if (event.httpMethod === 'PUT') {
      const body = JSON.parse(event.body);
      
      if (body.action === 'updateTransaction') {
        const updatedTransaction = await updateTransaction(sheets, body.data);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(updatedTransaction),
        };
      }

      if (body.action === 'updateCategory') {
        const updatedCategory = await updateCategory(sheets, body.data);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(updatedCategory),
        };
      }

      if (body.action === 'updatePlaidConnection') {
        const updatedConnection = await updatePlaidConnection(sheets, body.data);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(updatedConnection),
        };
      }

      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Invalid action' }),
      };
    }

    if (event.httpMethod === 'DELETE') {
      const body = JSON.parse(event.body);
      
      if (body.action === 'deleteTransaction') {
        await deleteTransaction(sheets, body.id);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ success: true }),
        };
      }

      if (body.action === 'deleteCategory') {
        await deleteCategory(sheets, body.id);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ success: true }),
        };
      }

      if (body.action === 'deletePlaidConnection') {
        await deletePlaidConnection(sheets, body.id);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ success: true }),
        };
      }

      if (body.action === 'deleteAllData') {
        const result = await deleteAllData(sheets);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(result),
        };
      }

      if (body.action === 'deleteAllTransactions') {
        const result = await deleteAllTransactions(sheets);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify(result),
        };
      }

      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Invalid action' }),
      };
    }

    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  } catch (error) {
    console.error('Function error:', error);
    
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ 
        error: 'Internal server error',
        message: error.message,
      }),
    };
  }
};
