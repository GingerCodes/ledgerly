import { describe, expect, it } from 'vitest'
import {
  accountLabel,
  categoryDescendantIds,
  categoryPath,
  categoryTreeOrder,
  estimateFixedDepositMaturityValue,
  parseNonNegativeRupeesToPaise,
  parseRupeesToPaise,
  type Category,
  type FixedDeposit,
} from './models'

describe('INR amount parsing', () => {
  it('converts decimal rupees to integer paise', () => {
    expect(parseRupeesToPaise('1250.5')).toBe(125050)
    expect(parseRupeesToPaise('0.01')).toBe(1)
  })

  it('accepts a zero opening balance but rejects negative and malformed values', () => {
    expect(parseNonNegativeRupeesToPaise('0')).toBe(0)
    expect(() => parseNonNegativeRupeesToPaise('-1')).toThrow()
    expect(() => parseRupeesToPaise('1.234')).toThrow()
  })
})

describe('category paths', () => {
  const categories: Category[] = [
    { id: 'food', name: 'Food', parentCategoryId: null, active: true },
    { id: 'groceries', name: 'Groceries', parentCategoryId: 'food', active: true },
  ]

  it('resolves nested labels and uncategorized transactions', () => {
    expect(categoryPath('groceries', categories)).toBe('Food > Groceries')
    expect(categoryPath(null, categories)).toBe('Uncategorized')
  })

  it('detects an invalid category cycle', () => {
    const cycle = [
      { id: 'a', name: 'A', parentCategoryId: 'b', active: true },
      { id: 'b', name: 'B', parentCategoryId: 'a', active: true },
    ]
    expect(() => categoryPath('a', cycle)).toThrow('cycle')
  })

  it('returns a selected category and all nested descendants, excluding siblings', () => {
    const tree = [
      ...categories,
      { id: 'produce', name: 'Produce', parentCategoryId: 'groceries', active: true },
      { id: 'travel', name: 'Travel', parentCategoryId: null, active: true },
    ]

    expect(categoryDescendantIds('food', tree)).toEqual(['food', 'groceries', 'produce'])
  })
})

describe('category tree order', () => {
  const category = (id: string, name: string, parentCategoryId: string | null): Category => ({ id, name, parentCategoryId, active: true })

  it('lists each child directly under its own parent, not in one flat alphabetical list', () => {
    const flat = [
      category('travel', 'Travel', null),
      category('flights', 'Flights', 'travel'),
      category('food', 'Food', null),
      category('groceries', 'Groceries', 'food'),
      category('produce', 'Produce', 'groceries'),
      category('dining', 'Dining out', 'food'),
      category('bills', 'Bills', null),
    ]
    expect(categoryTreeOrder(flat).map((item) => item.id)).toEqual(['bills', 'food', 'dining', 'groceries', 'produce', 'travel', 'flights'])
  })

  it('keeps a category whose parent is missing, and ones caught in a cycle, instead of dropping them', () => {
    const odd = [category('orphan', 'Orphan', 'gone'), category('a', 'A', 'b'), category('b', 'B', 'a'), category('root', 'Root', null)]
    expect(categoryTreeOrder(odd).map((item) => item.id).sort()).toEqual(['a', 'b', 'orphan', 'root'])
  })
})

describe('fixed-deposit estimates', () => {
  it('calculates a simple-interest estimate from principal and term', () => {
    const deposit: FixedDeposit = {
      id: 'fd',
      name: '', institution: 'Bank',
      accountNumber: 'FD-1',
      principalPaise: 100000,
      startDate: '2025-01-01',
      maturityDate: '2026-01-01',
      annualRateBasisPoints: 1000,
      interestType: 'simple',
      compoundsPerYear: 1,
      linkedAccountId: null,
      fundingAccountId: null,
      maturityInstruction: '',
      status: 'active',
      closedDate: null, principalReturned: false,
      notes: '',
      createdAt: '',
      updatedAt: '',
    }

    expect(estimateFixedDepositMaturityValue(deposit)).toBe(110000)
  })
})

describe('account labels', () => {
  it('uses bank and last four digits, falling back to the name', () => {
    expect(accountLabel({ name: 'Savings', institution: 'HDFC', accountNumber: '50100123451234' })).toBe('HDFC •••• 1234')
    expect(accountLabel({ name: 'Cash', institution: '', accountNumber: '' })).toBe('Cash')
  })
})
