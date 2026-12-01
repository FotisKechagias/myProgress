import { useLocation, useNavigate } from 'react-router'

/**
 * Goes back to the previous screen of the app. When there is none
 * (the app was opened straight on this screen), goes to `fallback`.
 */
export function useGoBack(fallback: string) {
  const navigate = useNavigate()
  const location = useLocation()
  return () => {
    if (location.key !== 'default') void navigate(-1)
    else void navigate(fallback, { replace: true })
  }
}
