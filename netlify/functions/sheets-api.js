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
      range: 'Transactions!A2:O', // Extended to include category ID column
    });

    const rows = response.data.values || [];
    
    return rows.map((row, index) => ({
      id: row[14] || `txn_${index + 2}`, // Use stored ID or fallback to row number
      date: row[0] || '',
      description: row[1] || '',
      amount: parseFloat(row[2]) || 0,
      status: row[3] || 'posted',
      categoryId: parseInt(row[4]) || null, // Category ID (new)
      category: row[5] || '', // Category name for display
      parentCategory: row[6] || '',
      excluded: row[7] === 'true' || row[7] === 'TRUE' || row[7] === true,
      tags: row[8] || '',
      type: row[9] || 'regular',
      account: row[10] || '',
      accountMask: row[11] || '',
      note: row[12] || '',
      recurring: row[13] === 'true' || row[13] === 'TRUE' || row[13] === true,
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
      range: 'Categories!A2:E', // Updated range: ID, Name, Color, Parent Category, Icon ID
    });

    const rows = response.data.values || [];
    
    return rows.map((row, index) => ({
      id: parseInt(row[0]) || index + 1,
      name: row[1] || '',
      color: row[2] || '#3b82f6',
      parentCategory: row[3] || '',
      iconId: parseInt(row[4]) || 0,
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
      transaction.parentCategory || '',
      transaction.excluded || false,
      transaction.tags || '',
      transaction.type || 'regular',
      transaction.account || '',
      transaction.accountMask || '',
      transaction.note || '',
      transaction.recurring || false,
      transaction.id || `txn_${Date.now()}_${Math.floor(Math.random() * 1000)}`, // Store the transaction ID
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
    // Find the row by ID (stored in column O, index 14)
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false; // Skip header row
      const storedId = String(row[14] || '').trim();
      const searchId = String(transaction.id || '').trim();
      const fallbackId = `txn_${index + 1}`;
      
      console.log(`Comparing row ${index + 1}: storedId="${storedId}", searchId="${searchId}", fallbackId="${fallbackId}"`);
      
      return storedId === searchId || fallbackId === searchId;
    });
    
    console.log(`Update transaction ID ${transaction.id}: rowIndex found = ${rowIndex}`);
    
    if (rowIndex > 0) { // Don't update header row
      const range = `Transactions!A${rowIndex + 1}:O${rowIndex + 1}`;
      console.log(`Updating transaction at range: ${range}`);
      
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
            transaction.parentCategory || '',
            transaction.excluded || false,
            transaction.tags || '',
            transaction.type || 'regular',
            transaction.account || '',
            transaction.accountMask || '',
            transaction.note || '',
            transaction.recurring || false,
            transaction.id,
          ]],
        },
      });
      
      console.log(`Successfully updated transaction ${transaction.id}`);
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
      range: 'Transactions!A:O',
    });

    const rows = response.data.values || [];
    // Find the row by ID (stored in column O, index 14)
    const rowIndex = rows.findIndex((row, index) => {
      if (index === 0) return false; // Skip header row
      return row[14] === id || `txn_${index + 1}` === id;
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
      category.parentCategory || '',
      category.iconId || 0,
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
          values: [[category.id, category.name, category.color, category.parentCategory || '', category.iconId || 0]],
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
      range: 'Categories!A:E',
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

// Import multiple transactions from CSV data
async function importTransactions(sheets, csvData) {
  try {
    // Step 1: Extract unique categories from CSV data
    const categorySet = new Set();
    const parentCategorySet = new Set();
    
    csvData.forEach(transaction => {
      if (transaction.category && transaction.category.trim()) {
        categorySet.add(transaction.category.trim());
      }
      if (transaction['parent category'] && transaction['parent category'].trim()) {
        parentCategorySet.add(transaction['parent category'].trim());
      }
    });

    // Step 2: Get existing categories
    const existingCategories = await getCategories(sheets);
    const existingCategoryNames = new Set(existingCategories.map(cat => cat.name));
    const categoryNameToId = {};
    
    // Map existing categories
    existingCategories.forEach(cat => {
      categoryNameToId[cat.name] = cat.id;
    });

    // Step 3: Create missing categories
    const categoriesToCreate = [];
    
    // Add parent categories first (they should be created before child categories)
    for (const parentCategory of parentCategorySet) {
      if (!existingCategoryNames.has(parentCategory)) {
        categoriesToCreate.push({
          name: parentCategory,
          type: 'expense', // Default to expense, user can change later
          color: '#3b82f6', // Default color
          parentCategory: ''
        });
        existingCategoryNames.add(parentCategory);
      }
    }
    
    // Add child categories
    for (const category of categorySet) {
      if (!existingCategoryNames.has(category)) {
        categoriesToCreate.push({
          name: category,
          color: '#6b7280', // Default gray color for new categories
          parentCategory: ''
        });
        existingCategoryNames.add(category);
      }
    }

    // Create missing categories
    for (const categoryData of categoriesToCreate) {
      const newCategory = await addCategory(sheets, categoryData);
      categoryNameToId[newCategory.name] = newCategory.id;
      console.log(`Created category: ${newCategory.name} (ID: ${newCategory.id})`);
    }

    // Step 4: Import transactions with proper category IDs
    const baseTimestamp = Date.now();
    const values = csvData.map((transaction, index) => {
      // Flip the amount sign - CSV has negative for income, positive for expenses
      // We want positive for income, negative for expenses in our system
      const originalAmount = parseFloat(transaction.amount) || 0;
      const correctedAmount = -originalAmount; // Flip the sign
      
      // Use the type from CSV, fallback to calculating based on amount if not provided
      let transactionType = transaction.type || 'regular';
      
      // If no type in CSV, determine based on corrected amount
      if (!transaction.type || transaction.type.trim() === '') {
        transactionType = correctedAmount > 0 ? 'income' : 'regular';
      }
      
      // Generate truly unique ID using timestamp + index + random
      const uniqueId = `txn_${baseTimestamp}_${String(index).padStart(4, '0')}_${Math.floor(Math.random() * 10000)}`;
      
      return [
        convertExcelDate(transaction.date),
        transaction.name || '',
        Math.abs(correctedAmount), // Store as positive value, type determines income vs expense
        transaction.status || 'posted',
        categoryNameToId[transaction.category] || null, // Use category ID instead of name
        transaction.category || '', // Keep category name for reference
        transaction['parent category'] || '',
        transaction.excluded === 'true' || transaction.excluded === 'TRUE' || transaction.excluded === true,
        transaction.tags || '',
        transactionType, // Use calculated type based on corrected amount
        transaction.account || '',
        transaction['account mask'] || '',
        transaction.note || '',
        transaction.recurring === 'true' || transaction.recurring === 'TRUE' || transaction.recurring === true,
        uniqueId, // Truly unique ID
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
      categoriesCreated: categoriesToCreate.length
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
    // Delete all transactions (keep header row)
    await sheets.spreadsheets.values.clear({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Transactions!A2:O', // Clear all data rows but keep headers
    });

    // Delete all categories (keep header row)
    await sheets.spreadsheets.values.clear({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Categories!A2:D', // Clear all data rows but keep headers
    });

    return {
      success: true,
      message: 'All transactions and categories deleted successfully'
    };
  } catch (error) {
    console.error('Error deleting all data:', error);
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
          values: [['Date', 'Description', 'Amount', 'Status', 'Category ID', 'Category', 'Parent Category', 'Excluded', 'Tags', 'Type', 'Account', 'Account Mask', 'Note', 'Recurring', 'ID']],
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
        ['ID', 'Name', 'Color', 'Parent Category'],
        [1, 'Food & Dining', '#ef4444', ''],
        [2, 'Transportation', '#f97316', ''],
        [3, 'Shopping', '#eab308', ''],
        [4, 'Entertainment', '#84cc16', ''],
        [5, 'Bills & Utilities', '#06b6d4', ''],
        [6, 'Salary', '#10b981', ''],
        [7, 'Freelance', '#8b5cf6', ''],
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

      if (body.action === 'importCSV') {
        const importedCount = await importTransactions(sheets, body.data);
        
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ imported: importedCount }),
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

      if (body.action === 'deleteAllData') {
        const result = await deleteAllData(sheets);
        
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
