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
        <h2 className="text-3xl font-bold text-sheikah-text text-glow">Dashboard</h2>
        <p className="text-sheikah-text/70 mt-1">
          Overview for {format(currentMonth, 'MMMM yyyy')}
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Income Card */}
        <div className="bg-sheikah-card/80 backdrop-blur-sm rounded-lg border border-sheikah-border/50 p-6 shadow-sheikah hover:shadow-sheikah-lg transition-all duration-300">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-sheikah-text/70">Total Income</p>
              <p className="text-3xl font-bold text-green-400">
                {formatCurrency(stats.currentIncome)}
              </p>
            </div>
            <div className="p-3 bg-green-500/20 rounded-full border border-green-400/30">
              <TrendingUp className="w-6 h-6 text-green-400" />
            </div>
          </div>
          <div className="mt-4 flex items-center">
            <span className={`text-sm font-medium ${stats.incomeChange >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {formatChange(stats.incomeChange)}
            </span>
            <span className="text-sm text-sheikah-text/50 ml-2">from last month</span>
          </div>
        </div>

        {/* Expenses Card */}
        <div className="bg-sheikah-card/80 backdrop-blur-sm rounded-lg border border-sheikah-border/50 p-6 shadow-sheikah hover:shadow-sheikah-lg transition-all duration-300">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-sheikah-text/70">Total Expenses</p>
              <p className="text-3xl font-bold text-red-400">
                {formatCurrency(stats.currentExpenses)}
              </p>
            </div>
            <div className="p-3 bg-red-500/20 rounded-full border border-red-400/30">
              <TrendingDown className="w-6 h-6 text-red-400" />
            </div>
          </div>
          <div className="mt-4 flex items-center">
            <span className={`text-sm font-medium ${stats.expenseChange <= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {formatChange(stats.expenseChange)}
            </span>
            <span className="text-sm text-sheikah-text/50 ml-2">from last month</span>
          </div>
        </div>

        {/* Net Income Card */}
        <div className="bg-sheikah-card/80 backdrop-blur-sm rounded-lg border border-sheikah-border/50 p-6 shadow-sheikah hover:shadow-sheikah-lg transition-all duration-300">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-sheikah-text/70">Net Income</p>
              <p className={`text-3xl font-bold ${stats.currentNet >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                {formatCurrency(stats.currentNet)}
              </p>
            </div>
            <div className={`p-3 rounded-full border ${stats.currentNet >= 0 ? 'bg-green-500/20 border-green-400/30' : 'bg-red-500/20 border-red-400/30'}`}>
              <DollarSign className={`w-6 h-6 ${stats.currentNet >= 0 ? 'text-green-400' : 'text-red-400'}`} />
            </div>
          </div>
          <div className="mt-4 flex items-center">
            <span className={`text-sm font-medium ${stats.netChange >= 0 ? 'text-green-400' : 'text-red-400'}`}>
              {formatChange(stats.netChange)}
            </span>
            <span className="text-sm text-sheikah-text/50 ml-2">from last month</span>
          </div>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="bg-sheikah-card/80 backdrop-blur-sm rounded-lg border border-sheikah-border/50 shadow-sheikah">
        <div className="p-6 border-b border-sheikah-border/30">
          <div className="flex items-center">
            <PieChart className="w-5 h-5 text-sheikah-accent mr-2" />
            <h3 className="text-lg font-semibold text-sheikah-text">Expense Breakdown</h3>
          </div>
        </div>
        <div className="p-6">
          {categoryBreakdown.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-sheikah-text/50">No expenses recorded this month</p>
            </div>
          ) : (
            <div className="space-y-4">
              {categoryBreakdown.map((category, index) => (
                <div key={`category-${category.id || category.name}-${index}`} className="flex items-center justify-between">
                  <div className="flex items-center">
                    <div
                      className="w-4 h-4 rounded-full mr-3 shadow-sm"
                      style={{ backgroundColor: category.color }}
                    ></div>
                    <div>
                      <p className="font-medium text-sheikah-text">{category.name}</p>
                      <p className="text-sm text-sheikah-text/50">{category.transactions} transactions</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-sheikah-text">{formatCurrency(category.total)}</p>
                    <p className="text-sm text-sheikah-text/50">{category.percentage.toFixed(1)}%</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="bg-sheikah-card/80 backdrop-blur-sm rounded-lg border border-sheikah-border/50 shadow-sheikah">
        <div className="p-6 border-b border-sheikah-border/30">
          <h3 className="text-lg font-semibold text-sheikah-text">Recent Transactions</h3>
        </div>
        <div className="p-6">
          {transactions.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-sheikah-text/50">No transactions recorded yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {transactions.slice(0, 5).map((transaction, index) => {
                const category = categories.find(c => 
                  c.id === transaction.categoryId || c.name === transaction.category
                )
                return (
                  <div key={`transaction-${transaction.id || transaction.description}-${index}`} className="flex items-center justify-between py-2">
                    <div className="flex items-center min-w-0 flex-1 mr-4">
                      <div
                        className="w-3 h-3 rounded-full mr-3 shadow-sm flex-shrink-0"
                        style={{ backgroundColor: category?.color || '#64748b' }}
                      ></div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sheikah-text truncate">{transaction.description}</p>
                        <p className="text-sm text-sheikah-text/50">
                          {category?.name} • {format(new Date(transaction.date), 'MMM d, yyyy')}
                        </p>
                      </div>
                    </div>
                    <p className={`font-semibold flex-shrink-0 ${transaction.type === 'income' ? 'text-green-400' : 'text-red-400'}`}>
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
