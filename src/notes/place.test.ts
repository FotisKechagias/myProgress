import { describe, expect, it } from 'vitest'
import type { Folder } from './model'
import { placeOf } from './place'

const folder = (id: string, area: string, name: string): Folder => ({ id, area, name, parentId: null, createdAt: 1 })
const FOLDERS = [
  folder('react', 'programming', 'React'),
  folder('ts', 'programming', 'TypeScript'),
  folder('recipes', 'notebook', 'Συνταγές'),
  folder('mine', 'notebook', 'Προσωπική'),
]

describe('where a note said in a sentence goes', () => {
  it('a folder said before «:», or after «στο»', () => {
    expect(placeOf('React: useEffect και cleanup', FOLDERS)).toEqual({
      area: 'programming',
      folderId: 'react',
      title: 'useEffect και cleanup',
      where: 'Προγραμματισμός · React',
    })
    expect(placeOf('Στο React: τα hooks τρέχουν με σειρά', FOLDERS)).toMatchObject({ folderId: 'react', title: 'Τα hooks τρέχουν με σειρά' })
    expect(placeOf('Στο TypeScript ότι τα enums είναι κακά', FOLDERS)).toMatchObject({ folderId: 'ts', title: 'Τα enums είναι κακά' })
    expect(placeOf('Στον φάκελο Συνταγές: μουσακάς με μελιτζάνες', FOLDERS)).toEqual({
      area: 'notebook',
      folderId: 'recipes',
      title: 'Μουσακάς με μελιτζάνες',
      where: 'Σημειωματάριο · Συνταγές',
    })
    expect(placeOf('στο react τα props', FOLDERS)).toMatchObject({ folderId: 'react', title: 'Τα props' })
  })

  it('a section by its name, as said', () => {
    expect(placeOf('Στα ξεκινήματα: Μαρία, Πέμπτη, Ματθαίος 5', FOLDERS)).toEqual({
      area: 'jw-starts',
      folderId: null,
      title: 'Μαρία, Πέμπτη, Ματθαίος 5',
      where: 'Ξεκινήματα',
    })
    expect(placeOf('Για την ομιλία: να ξεκινήσω με ερώτηση', FOLDERS)).toMatchObject({ area: 'jw-talks', title: 'Να ξεκινήσω με ερώτηση' })
    expect(placeOf('Στον προγραμματισμό: διάβασε για closures', FOLDERS)).toMatchObject({ area: 'programming', folderId: null })
    // The longer name first: the section, not the folder "Προσωπική".
    expect(placeOf('Στην προσωπική μελέτη: Ησαΐας 40', FOLDERS)).toMatchObject({ area: 'jw-study', title: 'Ησαΐας 40' })
  })

  it('nowhere: a title that only begins with a name, nothing after it, or a hidden section', () => {
    expect(placeOf('React hooks για αρχάριους', FOLDERS)).toBeNull()
    expect(placeOf('React:', FOLDERS)).toBeNull()
    expect(placeOf('Πάρε γάλα', FOLDERS)).toBeNull()
    expect(placeOf('Στα ξεκινήματα: Μαρία', FOLDERS, ['jw'])).toBeNull()
    expect(placeOf('Στο React: hooks', FOLDERS, ['programming'])).toBeNull()
  })
})
