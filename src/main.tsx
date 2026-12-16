import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Invitation from './Invitation'

// Admin ở #/admin (GitHub Pages không rewrite được đường dẫn nên dùng hash); tải riêng để khách không phải tải.
const Admin = lazy(() => import('./Admin'))
const isAdmin = location.hash.startsWith('#/admin')
window.addEventListener('hashchange', () => location.reload())

createRoot(document.getElementById('root')!).render(
  <StrictMode>{isAdmin ? <Suspense><Admin /></Suspense> : <Invitation />}</StrictMode>,
)
