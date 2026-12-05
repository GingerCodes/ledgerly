import { useState, type FormEvent } from 'react'
import { accountLabel, estimateFixedDepositMaturityValue, formatRupees, INTEREST_FREQUENCIES, interestFrequencyLabel, isIsoDate, parseRupeesToPaise, type Account, type FixedDeposit, type FixedDepositInput } from '../../domain/models'
import { amountInputValue } from '../../lib/format'
import { todayIso } from '../../lib/dates'

export function DepositForm({
  deposit,
  accounts,
  onCancel,
  onSave,
}: {
  deposit: FixedDeposit | null
  accounts: Account[]
  onCancel: () => void
  onSave: (value: FixedDepositInput) => Promise<void>
}) {
  const [name, setName] = useState(deposit?.name ?? '')
  const [institution, setInstitution] = useState(deposit?.institution ?? '')
  const [accountNumber, setAccountNumber] = useState(deposit?.accountNumber ?? '')
  const [principal, setPrincipal] = useState(deposit ? amountInputValue(deposit.principalPaise) : '')
  const [startDate, setStartDate] = useState(deposit?.startDate ?? todayIso())
  const [maturityDate, setMaturityDate] = useState(deposit?.maturityDate ?? '')
  const [rate, setRate] = useState(deposit ? (deposit.annualRateBasisPoints / 100).toFixed(2) : '')
  const [interestType, setInterestType] = useState<FixedDeposit['interestType']>(deposit?.interestType ?? 'compound')
  const [compoundsPerYear, setCompoundsPerYear] = useState(String(deposit?.compoundsPerYear ?? 4))
  const [linkedAccountId, setLinkedAccountId] = useState(deposit?.linkedAccountId ?? '')
  const [fundingAccountId, setFundingAccountId] = useState(deposit?.fundingAccountId ?? '')
  const [maturityInstruction, setMaturityInstruction] = useState(deposit?.maturityInstruction ?? '')
  const [notes, setNotes] = useState(deposit?.notes ?? '')
  const [formError, setFormError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    try {
      if (!/^\d+(?:\.\d{1,2})?$/.test(rate.trim())) throw new Error('Enter an annual rate with up to two decimal places.')
      const annualRateBasisPoints = Math.round(Number(rate) * 100)
      const compounding = Number(compoundsPerYear)
      const principalPaise = parseRupeesToPaise(principal)
      if (!isIsoDate(startDate) || !isIsoDate(maturityDate) || maturityDate < startDate) {
        throw new Error('Enter valid FD dates; maturity cannot be before the start date.')
      }
      if (!Number.isSafeInteger(compounding)) throw new Error('Compounding periods must be a whole number.')
      estimateFixedDepositMaturityValue({
        id: deposit?.id ?? 'new-deposit',
        name,
        institution,
        accountNumber,
        principalPaise,
        startDate,
        maturityDate,
        annualRateBasisPoints,
        interestType,
        compoundsPerYear: compounding,
        linkedAccountId: linkedAccountId || null,
        fundingAccountId: fundingAccountId || null,
        maturityInstruction,
        status: deposit?.status ?? 'active',
        closedDate: deposit?.closedDate ?? null,
        principalReturned: deposit?.principalReturned ?? false,
        notes,
        createdAt: deposit?.createdAt ?? '',
        updatedAt: deposit?.updatedAt ?? '',
      })
      await onSave({
        ...(deposit ? { id: deposit.id } : {}),
        name,
        institution,
        accountNumber,
        principalPaise,
        startDate,
        maturityDate,
        annualRateBasisPoints,
        interestType,
        compoundsPerYear: compounding,
        linkedAccountId: linkedAccountId || null,
        fundingAccountId: fundingAccountId || null,
        maturityInstruction,
        notes,
      })
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save this fixed deposit.')
    }
  }

  return (
    <form className="form-card" onSubmit={submit}>
      <div className="form-heading">
        <div><p className="eyebrow">Deposit details</p><h2>{deposit ? 'Edit fixed deposit' : 'Add fixed deposit'}</h2></div>
        <button type="button" className="button button-quiet" onClick={onCancel}>Cancel</button>
      </div>
      {formError && <p className="form-error" role="alert">{formError}</p>}
      <div className="form-grid">
        <label>Name (optional)<input maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Emergency fund FD" /></label>
        <label>Bank / institution<input required maxLength={100} value={institution} onChange={(event) => setInstitution(event.target.value)} /></label>
        <label>FD account / reference number<input required maxLength={80} value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} autoComplete="off" /></label>
        <label>Principal (INR)<input required inputMode="decimal" value={principal} onChange={(event) => setPrincipal(event.target.value)} /></label>
        <label>Annual interest rate (%)<input required inputMode="decimal" value={rate} onChange={(event) => setRate(event.target.value)} placeholder="7.25" /></label>
        <label>Start date<input required type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label>Maturity date<input required type="date" value={maturityDate} onChange={(event) => setMaturityDate(event.target.value)} /></label>
        <label>Interest calculation
          <select value={interestType} onChange={(event) => setInterestType(event.target.value as FixedDeposit['interestType'])}>
            <option value="compound">Compound interest (paid at maturity)</option>
            <option value="simple">Simple interest (paid at maturity)</option>
            <option value="payout">Interest paid out regularly</option>
          </select>
        </label>
        {interestType !== 'simple' && (
          <label>{interestType === 'payout' ? 'Interest paid out' : 'Compounded'}
            <select value={compoundsPerYear} onChange={(event) => setCompoundsPerYear(event.target.value)}>
              {INTEREST_FREQUENCIES.map((item) => <option key={item.perYear} value={item.perYear}>{item.label}</option>)}
              {!INTEREST_FREQUENCIES.some((item) => String(item.perYear) === compoundsPerYear) && <option value={compoundsPerYear}>{interestFrequencyLabel(Number(compoundsPerYear))}</option>}
            </select>
            {interestType === 'payout' && <span className="field-hint">Paid into the linked maturity account below (or the funding account); only the principal comes back at maturity.</span>}
          </label>
        )}
        <label>Funded from (optional)
          <select value={fundingAccountId} onChange={(event) => setFundingAccountId(event.target.value)}>
            <option value="">Not tracked (started before I used Ledgerly)</option>
            {accounts.filter((account) => account.type === 'savings' && (account.status === 'active' || account.id === deposit?.fundingAccountId)).map((account) => <option key={account.id} value={account.id}>{accountLabel(account)} — {formatRupees(account.currentBalancePaise)}</option>)}
          </select>
          <span className="field-hint">
            {!fundingAccountId
              ? 'Nothing is taken from an account. Use this for deposits that started before you began using Ledgerly, or whose money is already outside your balance.'
              : startDate < todayIso()
                ? "The principal comes out of this account's balance today. If this deposit started before the balance you entered, leave this empty."
                : 'The principal is debited from this account.'}
          </span>
        </label>
        <label>Linked maturity account
          <select value={linkedAccountId} onChange={(event) => setLinkedAccountId(event.target.value)}>
            <option value="">Not specified</option>
            {accounts.filter((account) => account.type === 'savings').map((account) => <option key={account.id} value={account.id}>{accountLabel(account)}</option>)}
          </select>
        </label>
        <label>Maturity instruction<input maxLength={200} value={maturityInstruction} onChange={(event) => setMaturityInstruction(event.target.value)} placeholder="Renew principal; credit interest" /></label>
        <label className="span-two">Notes<textarea rows={2} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      </div>
      <div className="form-actions"><button className="button button-primary" type="submit">Save deposit</button></div>
    </form>
  )
}
