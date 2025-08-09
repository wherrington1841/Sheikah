#!/usr/bin/env node

/**
 * CSV Import Helper Script
 * 
 * This script helps you import CSV data into your budget app by processing
 * the CSV file and showing you a preview of what will be imported.
 * 
 * Usage:
 * node import-csv.js [csv-file-path]
 * 
 * Example:
 * node import-csv.js tmp/transactions.csv
 */

const fs = require('fs');
const path = require('path');

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  
  result.push(current.trim());
  return result;
}

function parseCSV(text) {
  const lines = text.split('\n').filter(line => line.trim());
  if (lines.length < 2) {
    throw new Error('CSV file must have at least a header row and one data row');
  }

  const headers = parseCSVLine(lines[0]);
  const data = lines.slice(1).map(line => {
    const values = parseCSVLine(line);
    const row = {};
    headers.forEach((header, index) => {
      row[header] = values[index] || '';
    });
    return row;
  });

  return data;
}

function formatTransaction(transaction) {
  return {
    date: transaction.date || '',
    description: transaction.name || '',
    amount: -parseFloat(transaction.amount) || 0,
    status: transaction.status || 'posted',
    category: transaction.category || '',
    parentCategory: transaction['parent category'] || '',
    excluded: transaction.excluded === 'true' || transaction.excluded === true,
    tags: transaction.tags || '',
    type: transaction.type || 'regular',
    account: transaction.account || '',
    accountMask: transaction['account mask'] || '',
    note: transaction.note || '',
    recurring: transaction.recurring === 'true' || transaction.recurring === true,
  };
}

function analyzeData(transactions) {
  const analysis = {
    totalTransactions: transactions.length,
    categories: new Set(),
    parentCategories: new Set(),
    accounts: new Set(),
    types: new Set(),
    statuses: new Set(),
    excluded: 0,
    recurring: 0,
    dateRange: { min: null, max: null },
    amountRange: { min: null, max: null },
  };

  transactions.forEach(transaction => {
    if (transaction.category) analysis.categories.add(transaction.category);
    if (transaction.parentCategory) analysis.parentCategories.add(transaction.parentCategory);
    if (transaction.account) analysis.accounts.add(transaction.account);
    if (transaction.type) analysis.types.add(transaction.type);
    if (transaction.status) analysis.statuses.add(transaction.status);
    
    if (transaction.excluded) analysis.excluded++;
    if (transaction.recurring) analysis.recurring++;
    
    const date = new Date(transaction.date);
    if (!isNaN(date)) {
      if (!analysis.dateRange.min || date < analysis.dateRange.min) {
        analysis.dateRange.min = date;
      }
      if (!analysis.dateRange.max || date > analysis.dateRange.max) {
        analysis.dateRange.max = date;
      }
    }
    
    const amount = transaction.amount;
    if (!analysis.amountRange.min || amount < analysis.amountRange.min) {
      analysis.amountRange.min = amount;
    }
    if (!analysis.amountRange.max || amount > analysis.amountRange.max) {
      analysis.amountRange.max = amount;
    }
  });

  return analysis;
}

function main() {
  const csvPath = process.argv[2] || 'tmp/transactions.csv';
  
  if (!fs.existsSync(csvPath)) {
    console.error(`❌ Error: File "${csvPath}" not found.`);
    console.log('\nUsage: node import-csv.js [csv-file-path]');
    console.log('Example: node import-csv.js tmp/transactions.csv');
    process.exit(1);
  }

  try {
    console.log(`📁 Reading CSV file: ${csvPath}`);
    const csvText = fs.readFileSync(csvPath, 'utf-8');
    
    console.log('📊 Parsing CSV data...');
    const rawData = parseCSV(csvText);
    
    console.log('🔄 Formatting transactions...');
    const transactions = rawData.map(formatTransaction);
    
    console.log('🔍 Analyzing data...');
    const analysis = analyzeData(transactions);
    
    console.log('\n📈 Data Analysis Summary:');
    console.log('========================');
    console.log(`Total Transactions: ${analysis.totalTransactions}`);
    console.log(`Categories: ${analysis.categories.size} unique`);
    console.log(`Parent Categories: ${analysis.parentCategories.size} unique`);
    console.log(`Accounts: ${analysis.accounts.size} unique`);
    console.log(`Transaction Types: ${Array.from(analysis.types).join(', ')}`);
    console.log(`Statuses: ${Array.from(analysis.statuses).join(', ')}`);
    console.log(`Excluded Transactions: ${analysis.excluded}`);
    console.log(`Recurring Transactions: ${analysis.recurring}`);
    
    if (analysis.dateRange.min && analysis.dateRange.max) {
      console.log(`Date Range: ${analysis.dateRange.min.toDateString()} to ${analysis.dateRange.max.toDateString()}`);
    }
    
    if (analysis.amountRange.min !== null && analysis.amountRange.max !== null) {
      console.log(`Amount Range: $${analysis.amountRange.min.toFixed(2)} to $${analysis.amountRange.max.toFixed(2)}`);
    }
    
    console.log('\n📋 Categories:');
    Array.from(analysis.categories).sort().forEach(cat => {
      console.log(`  - ${cat}`);
    });
    
    if (analysis.parentCategories.size > 0) {
      console.log('\n📂 Parent Categories:');
      Array.from(analysis.parentCategories).sort().forEach(cat => {
        console.log(`  - ${cat}`);
      });
    }
    
    console.log('\n🏦 Accounts:');
    Array.from(analysis.accounts).sort().forEach(account => {
      console.log(`  - ${account}`);
    });
    
    console.log('\n📄 Sample Transactions (first 5):');
    transactions.slice(0, 5).forEach((transaction, index) => {
      console.log(`\n${index + 1}. ${transaction.description}`);
      console.log(`   Date: ${transaction.date}`);
      console.log(`   Amount: $${transaction.amount}`);
      console.log(`   Category: ${transaction.category}`);
      console.log(`   Account: ${transaction.account}`);
      console.log(`   Type: ${transaction.type}`);
      console.log(`   Status: ${transaction.status}`);
    });
    
    console.log('\n✅ CSV analysis complete!');
    console.log('\n🚀 To import this data:');
    console.log('1. Start your development server: npm run dev');
    console.log('2. Navigate to the "Import CSV" tab');
    console.log('3. Upload your CSV file');
    console.log('4. Review the preview and confirm the import');
    
    // Optionally save processed data for inspection
    const outputPath = path.join(path.dirname(csvPath), 'processed-transactions.json');
    fs.writeFileSync(outputPath, JSON.stringify(transactions, null, 2));
    console.log(`\n💾 Processed data saved to: ${outputPath}`);
    
  } catch (error) {
    console.error('❌ Error processing CSV:', error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { parseCSV, formatTransaction, analyzeData };
