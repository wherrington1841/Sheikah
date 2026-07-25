import PlaidIntegration from '../../components/budget/PlaidIntegration'

function BudgetPlaidPage() {
  return (
    <PlaidIntegration
      onTransactionsImported={() => {
        // Callback when transactions are imported via Plaid
      }}
    />
  )
}

export default BudgetPlaidPage
