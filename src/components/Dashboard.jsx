import { useMemo } from 'react'
import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns'
import { TrendingUp, TrendingDown, DollarSign, PieChart } from 'lucide-react'

function Dashboard({ transactions, categories }) {
  const currentMonth = new Date()
  const lastMonth = subMonths(currentMonth, 1)

  const stats = useMemo(() => {
    const currentMonthStart = startOfMonth(currentMonth)
    const currentMonthEnd = endOfMonth(currentMonth)
    const lastMonthStart = startOfMonth(lastMonth)
    const lastMonthEnd = endOfMonth(lastMonth)

    const currentMonthTransactions = transactions.filter(t => {
      const date = new Date(t.date)
      return date >= currentMonthStart && date <= currentMonthEnd
    })

    const lastMonthTransactions = transactions.filter(t => {
      const date = new Date(t.date)
      return date >= lastMonthStart && date <= lastMonthEnd
    })

    const currentIncome = currentMonthTransactions
      .filter(t => t.type === 'income')
      .reduce((sum, t) => sum + (t.amount || 0), 0)

    const currentExpenses = currentMonthTransactions
      .filter(t => t.type === 'regular' || t.type === 'expense')
      .reduce((sum, t) => sum + (t.amount || 0), 0)

    const lastIncome = lastMonthTransactions
      .filter(t => t.type === 'income')
      .reduce((sum, t) => sum + (t.amount || 0), 0)

    const lastExpenses = lastMonthTransactions
      .filter(t => t.type === 'regular' || t.type === 'expense')
      .reduce((sum, t) => sum + (t.amount || 0), 0)

    const currentNet = currentIncome - currentExpenses
    const lastNet = lastIncome - lastExpenses

    return {
      currentIncome,
      currentExpenses,
      currentNet,
      incomeChange: lastIncome ? ((currentIncome - lastIncome) / lastIncome) * 100 : 0,
      expenseChange: lastExpenses ? ((currentExpenses - lastExpenses) / lastExpenses) * 100 : 0,
      netChange: lastNet ? ((currentNet - lastNet) / lastNet) * 100 : 0,
    }
  }, [transactions, currentMonth, lastMonth])

  const categoryBreakdown = useMemo(() => {
    const currentMonthStart = startOfMonth(currentMonth)
    const currentMonthEnd = endOfMonth(currentMonth)

    const currentMonthExpenses = transactions.filter(t => {
      const date = new Date(t.date)
      return date >= currentMonthStart && date <= currentMonthEnd && 
             (t.type === 'regular' || t.type === 'expense')
    })

    const breakdown = categories
      .filter(c => c.type === 'expense')
      .map(category => {
        const categoryTransactions = currentMonthExpenses.filter(t => {
          // Handle both old (categoryId) and new (category) data structures
          return t.categoryId === category.id || t.category === category.name
        })
        const total = categoryTransactions.reduce((sum, t) => sum + (t.amount || 0), 0)
        const percentage = stats.currentExpenses > 0 ? (total / stats.currentExpenses) * 100 : 0

        return {
          ...category,
          total,
          percentage,
          transactions: categoryTransactions.length
        }
      })
      .filter(c => c.total > 0)
      .sort((a, b) => b.total - a.total)

    return breakdown
  }, [transactions, categories, stats.currentExpenses, currentMonth])

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount)
  }

  const formatChange = (change) => {
    const sign = change >= 0 ? '+' : ''
    return `${sign}${change.toFixed(1)}%`
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-bold text-gray-900">Dashboard</h2>
        <p className="text-gray-600 mt-1">
          Overview for {format(currentMonth, 'MMMM yyyy')}
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Income Card */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Income</p>
              <p className="text-3xl font-bold text-green-600">
                {formatCurrency(stats.currentIncome)}
              </p>
            </div>
            <div className="p-3 bg-green-100 rounded-full">
              <TrendingUp className="w-6 h-6 text-green-600" />
            </div>
          </div>
          <div className="mt-4 flex items-center">
            <span className={`text-sm font-medium ${stats.incomeChange >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {formatChange(stats.incomeChange)}
            </span>
            <span className="text-sm text-gray-500 ml-2">from last month</span>
          </div>
        </div>

        {/* Expenses Card */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Expenses</p>
              <p className="text-3xl font-bold text-red-600">
                {formatCurrency(stats.currentExpenses)}
              </p>
            </div>
            <div className="p-3 bg-red-100 rounded-full">
              <TrendingDown className="w-6 h-6 text-red-600" />
            </div>
          </div>
          <div className="mt-4 flex items-center">
            <span className={`text-sm font-medium ${stats.expenseChange <= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {formatChange(stats.expenseChange)}
            </span>
            <span className="text-sm text-gray-500 ml-2">from last month</span>
          </div>
        </div>

        {/* Net Income Card */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Net Income</p>
              <p className={`text-3xl font-bold ${stats.currentNet >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {formatCurrency(stats.currentNet)}
              </p>
            </div>
            <div className={`p-3 rounded-full ${stats.currentNet >= 0 ? 'bg-green-100' : 'bg-red-100'}`}>
              <DollarSign className={`w-6 h-6 ${stats.currentNet >= 0 ? 'text-green-600' : 'text-red-600'}`} />
            </div>
          </div>
          <div className="mt-4 flex items-center">
            <span className={`text-sm font-medium ${stats.netChange >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {formatChange(stats.netChange)}
            </span>
            <span className="text-sm text-gray-500 ml-2">from last month</span>
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center">
            <PieChart className="w-5 h-5 text-gray-600 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900">Expense Breakdown</h3>
          </div>
        </div>
        <div className="p-6">
          {categoryBreakdown.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-500">No expenses recorded this month</p>
            </div>
          ) : (
            <div className="space-y-4">
              {categoryBreakdown.map((category, index) => (
                <div key={`category-${category.id || category.name}-${index}`} className="flex items-center justify-between">
                  <div className="flex items-center">
                    <div
                      className="w-4 h-4 rounded-full mr-3"
                      style={{ backgroundColor: category.color }}
                    ></div>
                    <div>
                      <p className="font-medium text-gray-900">{category.name}</p>
                      <p className="text-sm text-gray-500">{category.transactions} transactions</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-gray-900">{formatCurrency(category.total)}</p>
                    <p className="text-sm text-gray-500">{category.percentage.toFixed(1)}%</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">Recent Transactions</h3>
        </div>
        <div className="p-6">
          {transactions.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-500">No transactions recorded yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {transactions.slice(0, 5).map((transaction, index) => {
                const category = categories.find(c => 
                  c.id === transaction.categoryId || c.name === transaction.category
                )
                return (
                  <div key={`transaction-${transaction.id || transaction.description}-${index}`} className="flex items-center justify-between py-2">
                    <div className="flex items-center">
                      <div
                        className="w-3 h-3 rounded-full mr-3"
                        style={{ backgroundColor: category?.color || '#gray' }}
                      ></div>
                      <div>
                        <p className="font-medium text-gray-900">{transaction.description}</p>
                        <p className="text-sm text-gray-500">
                          {category?.name} • {format(new Date(transaction.date), 'MMM d, yyyy')}
                        </p>
                      </div>
                    </div>
                    <p className={`font-semibold ${transaction.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                      {transaction.type === 'income' ? '+' : '-'}{formatCurrency(transaction.amount || 0)}
                    </p>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default Dashboard
