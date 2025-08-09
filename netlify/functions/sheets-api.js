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
      range: 'Transactions!A2:H', // Include ID column
    });

    const rows = response.data.values || [];
    
    return rows.map((row, index) => ({
      id: row[7] || `txn_${index + 2}`, // Use stored ID or fallback to row number
      date: row[0] || '',
      type: row[1] || '',
      amount: parseFloat(row[2]) || 0,
      description: row[3] || '',
      categoryId: parseInt(row[4]) || null,
      category: row[5] || '',
      createdAt: row[6] || '',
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
      range: 'Categories!A2:D', // Skip header row
    });

    const rows = response.data.values || [];
    
    return rows.map((row, index) => ({
      id: parseInt(row[0]) || index + 1,
      name: row[1] || '',
      type: row[2] || '',
      color: row[3] || '#3b82f6',
    }));
  } catch (error) {
    console.error('Error getting categories:', error);
    return [];
  }
}

// Add a new transaction to Google Sheets
async function addTransaction(sheets, transaction) {
  try {
    // First, get the category name
    const categories = await getCategories(sheets);
    const category = categories.find(c => c.id === transaction.categoryId);
    const categoryName = category ? category.name : 'Unknown';

    const values = [[
      transaction.date,
      transaction.type,
      transaction.amount,
      transaction.description,
      transaction.categoryId,
      categoryName,
      transaction.createdAt || new Date().toISOString(),
      transaction.id, // Store the transaction ID
    ]];

    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Transactions!A:H',
      valueInputOption: 'USER_ENTERED',
      insertDataOption: 'INSERT_ROWS',
      resource: { values },
    });

    return { ...transaction, category: categoryName };
  } catch (error) {
    console.error('Error adding transaction:', error);
    throw error;
  }
}

// Update a transaction in Google Sheets
async function updateTransaction(sheets, transaction) {
  try {
    // First, get the category name
    const categories = await getCategories(sheets);
    const category = categories.find(c => c.id === transaction.categoryId);
    const categoryName = category ? category.name : 'Unknown';

    // Get current data to find the row
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Transactions!A:H',
    });

    const rows = response.data.values || [];
    // Find the row by ID (stored in column H, index 7)
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false; // Skip header row
      return row[7] === transaction.id || `txn_${index + 1}` === transaction.id;
    });
    
    if (rowIndex > 0) { // Don't update header row
      const range = `Transactions!A${rowIndex + 1}:H${rowIndex + 1}`;
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: range,
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [[
            transaction.date,
            transaction.type,
            transaction.amount,
            transaction.description,
            transaction.categoryId,
            categoryName,
            transaction.createdAt || new Date().toISOString(),
            transaction.id,
          ]],
        },
      });
    } else {
      throw new Error(`Transaction with ID ${transaction.id} not found for update`);
    }

    return { ...transaction, category: categoryName };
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
      range: 'Transactions!A:H',
    });

    const rows = response.data.values || [];
    // Find the row by ID (stored in column H, index 7)
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false; // Skip header row
      return row[7] === id || `txn_${index + 1}` === id;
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
      category.type,
      category.color,
    ]];

    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Categories!A:D',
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
      range: 'Categories!A:D',
    });

    const rows = response.data.values || [];
    // Find the row by ID (stored in column A, index 0)
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false; // Skip header row
      return parseInt(row[0]) === category.id;
    });
    
    if (rowIndex > 0) { // Don't update header row
      const range = `Categories!A${rowIndex + 1}:D${rowIndex + 1}`;
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: range,
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [[category.id, category.name, category.type, category.color]],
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
        range: 'Transactions!A1:H1',
        valueInputOption: 'USER_ENTERED',
        resource: {
          values: [['Date', 'Type', 'Amount', 'Description', 'Category ID', 'Category', 'Created At', 'ID']],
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
        ['ID', 'Name', 'Type', 'Color'],
        [1, 'Food & Dining', 'expense', '#ef4444'],
        [2, 'Transportation', 'expense', '#f97316'],
        [3, 'Shopping', 'expense', '#eab308'],
        [4, 'Entertainment', 'expense', '#84cc16'],
        [5, 'Bills & Utilities', 'expense', '#06b6d4'],
        [6, 'Salary', 'income', '#10b981'],
        [7, 'Freelance', 'income', '#8b5cf6'],
      ];

      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: 'Categories!A1:D8',
        valueInputOption: 'USER_ENTERED',
        resource: { values: defaultCategories },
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
      const [transactions, categories] = await Promise.all([
        getTransactions(sheets),
        getCategories(sheets),
      ]);

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ transactions, categories }),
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
