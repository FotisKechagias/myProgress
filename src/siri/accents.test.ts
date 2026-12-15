import { describe, expect, it } from 'vitest'
import { fixTypos, withAccents } from './accents'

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
describe('words that sound like what an entry is', () => {
  it('are read as it', () => {
    expect(fixTypos('εργω 1 ωρα')).toBe('έργο 1 ωρα')
    expect(fixTypos('υπενθυμηση αυριο 9')).toBe('υπενθύμιση αυριο 9')
    expect(fixTypos('Σημιωση: λαμπες')).toBe('Σημείωση: λαμπες')
    expect(fixTypos('θυμισαι μου')).toBe('θύμισέ μου')
    expect(fixTypos('βραδυνο μουσακας')).toBe('βραδινό μουσακας')
    expect(fixTypos('μεθαύρειο')).toBe('μεθαύριο')
    expect(fixTypos('τριτη')).toBe('τριτη')
  })

  it('leaves words of their own, short words and what is not Greek', () => {
    expect(fixTypos('καλοί φίλοι')).toBe('καλοί φίλοι')
    expect(fixTypos('λίγοι')).toBe('λίγοι')
    expect(fixTypos('πολλοί')).toBe('πολλοί')
    expect(fixTypos('στης Μαρίας')).toBe('στης Μαρίας')
    expect(fixTypos('Netflix')).toBe('Netflix')
    expect(fixTypos('γάλα ψωμί αυγά')).toBe('γάλα ψωμί αυγά')
  })
})
