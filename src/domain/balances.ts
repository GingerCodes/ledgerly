import { closedDateOf, type Account, type FixedDeposit, type Transaction } from './models'

/** The part of a transaction that moves money. */
export type Movement = Pick<Transaction, 'date' | 'type' | 'accountId' | 'fromAccountId' | 'toAccountId' | 'amountPaise'>

/**
 * The one place that decides what an account's balance is. Everything that shows a balance uses it: the Accounts page,
 * the balance reconciliation, and net worth over time.
 *
 * A balance is the opening balance, plus income and incoming transfers, minus expenses and outgoing transfers, and then
 * for fixed deposits:
 * - minus the principal of each deposit funded from the account (from the deposit's start date);
 * - plus the principal of each closed deposit once it closes (from its closing date), paid into the maturity account,
 *   else the funding account. That happens when the deposit was funded from an account, or when the user chose to add
 *   the principal on closing (a backdated deposit had no debit to undo).
 *
 * `asOf` (an ISO date) counts only what happened on or before that day; leave it out to count everything recorded.
 */
export function accountBalances(
  accounts: Array<Pick<Account, 'id' | 'openingBalancePaise'>>,
  movements: Movement[],
  deposits: FixedDeposit[],
  asOf?: string,
): Map<string, number> {
  const balances = new Map(accounts.map((account) => [account.id, account.openingBalancePaise]))
  const add = (id: string | null, amountPaise: number) => {
    if (id && balances.has(id)) balances.set(id, (balances.get(id) ?? 0) + amountPaise)
  }
  const counts = (date: string) => asOf === undefined || date <= asOf

  for (const movement of movements) {
    if (!counts(movement.date)) continue
    if (movement.type === 'transfer') {
      add(movement.fromAccountId, -movement.amountPaise)
      add(movement.toAccountId, movement.amountPaise)
    } else {
      add(movement.accountId, movement.type === 'income' ? movement.amountPaise : -movement.amountPaise)
    }
  }

  for (const deposit of deposits) {
    if (deposit.fundingAccountId && counts(deposit.startDate)) add(deposit.fundingAccountId, -deposit.principalPaise)
    if (deposit.status === 'closed' && (deposit.fundingAccountId || deposit.principalReturned) && counts(closedDateOf(deposit))) {
      add(deposit.linkedAccountId ?? deposit.fundingAccountId, deposit.principalPaise)
    }
  }
  return balances
}
