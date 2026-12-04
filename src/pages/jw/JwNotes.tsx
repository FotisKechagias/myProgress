import { Navigate, useParams } from 'react-router'
import { JW_SECTIONS } from '../../notes/areas'
import AreaNotes from '../notes/AreaNotes'
import FolderPage from '../notes/FolderPage'

const areaOf = (section: string | undefined) => JW_SECTIONS.find((s) => s.section === section)?.area

/** /jw/starts, /jw/study, /jw/talks: the top level of a JW notes section. */
export default function JwNotes() {
  const { section } = useParams()
  const area = areaOf(section)
  if (!area) return <Navigate to="/jw" replace />
  // Keyed, so the search starts empty when moving to another section.
  return <AreaNotes key={area} area={area} back="/jw" backLabel="JW" />
}

/** /jw/<section>/folder/:id */
export function JwFolder() {
  const { section } = useParams()
  const area = areaOf(section)
  return area ? <FolderPage area={area} /> : <Navigate to="/jw" replace />
}
