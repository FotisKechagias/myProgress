import { describe, expect, it } from 'vitest'
import { withAccents } from './accents'

describe('words typed without accents', () => {
  it('are written with them, the capital kept', () => {
    expect(withAccents('βενζινη')).toBe('βενζίνη')
    expect(withAccents('Βενζινη')).toBe('Βενζίνη')
    expect(withAccents('να παρω τηλ τον Γιαννη')).toBe('να πάρω τηλ τον Γιάννη')
    expect(withAccents('λαικη')).toBe('λαϊκή')
    expect(withAccents('ταισω τη γατα')).toBe('ταΐσω τη γάτα')
  })

  it('a σ at the end is ς', () => {
    expect(withAccents('γιατροσ')).toBe('γιατρός')
    expect(withAccents('κουλουρακιασ')).toBe('κουλουρακιας')
  })

  it('names and short names as written', () => {
    expect(withAccents('καφε με νικο')).toBe('καφέ με Νίκο')
    expect(withAccents('δεη')).toBe('ΔΕΗ')
    expect(withAccents('τριτη')).toBe('Τρίτη')
  })

  it('leaves what was typed with accents, in capitals, or not Greek', () => {
    expect(withAccents('Νερο')).toBe('Νερό')
    expect(withAccents('νέο')).toBe('νέο')
    expect(withAccents('ΓΑΛΑ')).toBe('ΓΑΛΑ')
    expect(withAccents('Netflix 4K')).toBe('Netflix 4K')
    expect(withAccents('ποτε')).toBe('ποτε')
    expect(withAccents('αλλα')).toBe('αλλα')
  })
})
