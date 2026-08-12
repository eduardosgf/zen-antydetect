import { useEffect, useState } from 'react'
import type { Profile } from '@shared/types'
import { ProfileCard } from './components/ProfileCard'
import { ProfileForm } from './components/ProfileForm'
import { FingerprintInspector } from './components/FingerprintInspector'

export default function App() {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [creating, setCreating] = useState(false)
  const [openFor, setOpenFor] = useState<Profile | null>(null)
  const [inspecting, setInspecting] = useState<Profile | null>(null)

  const refresh = async () => setProfiles(await window.zen.profiles.list())

  useEffect(() => {
    refresh()
    const off = window.zen.onProfilesChanged(() => refresh())
    return off
  }, [])

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="logo">Z</div>
          <div>
            <b>Zen Antydetect</b>
            <div>
              <span>Navegador multi-perfil com antidetect</span>
            </div>
          </div>
        </div>
        <button className="btn primary" onClick={() => setCreating(true)}>
          + Novo Perfil
        </button>
      </header>

      <div className="grid">
        {profiles.length === 0 ? (
          <div className="empty">
            <h3>Nenhum perfil ainda</h3>
            <p>
              Crie seu primeiro perfil para começar. Cada perfil tem sessão isolada e
              fingerprint própria.
            </p>
          </div>
        ) : (
          profiles.map((p) => (
            <ProfileCard
              key={p.id}
              profile={p}
              onEdit={() => setOpenFor(p)}
              onInspect={() => setInspecting(p)}
            />
          ))
        )}
      </div>

      {creating && (
        <ProfileForm
          mode="create"
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false)
            refresh()
          }}
        />
      )}
      {openFor && (
        <ProfileForm
          mode="edit"
          profile={openFor}
          onClose={() => setOpenFor(null)}
          onSaved={() => {
            setOpenFor(null)
            refresh()
          }}
        />
      )}
      {inspecting && (
        <FingerprintInspector profile={inspecting} onClose={() => setInspecting(null)} />
      )}
    </div>
  )
}