import type { Profile } from '@shared/types'

export function ProfileCard({
  profile: p,
  onEdit,
  onInspect
}: {
  profile: Profile
  onEdit: () => void
  onInspect?: () => void
}) {
  const initial = p.name.slice(0, 2).toUpperCase()

  const open = async () => {
    await window.zen.profiles.open(p.id)
  }

  const remove = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (confirm(`Excluir o perfil "${p.name}"? Cookies e histórico serão removidos.`)) {
      await window.zen.profiles.remove(p.id)
    }
  }

  return (
    <div className="card" onClick={onEdit}>
      <div className="card-header">
        <span className="avatar" style={{ background: p.color }}>
          {initial}
        </span>
        <span className="card-title">{p.name}</span>
        {onInspect && (
          <button
            className="btn ghost"
            title="Inspecionar fingerprint real"
            onClick={(e) => {
              e.stopPropagation()
              onInspect()
            }}
            style={{ padding: '4px 7px' }}
          >
            FP
          </button>
        )}
      </div>

      <div className="meta">
        <div>
          TZ <b>{p.fingerprint.timezone}</b>
        </div>
        <div>
          Idioma <b>{p.fingerprint.locale.language}</b> · UA{' '}
          <b title={p.fingerprint.ua.userAgent}>{shortUa(p.fingerprint.ua.userAgent)}</b>
        </div>
        <div>
          Proxy <b>{p.proxy ? `${p.proxy.scheme}://${p.proxy.host}:${p.proxy.port}` : 'direto'}</b>
        </div>
      </div>

      <div className="chip-row">
        <span className="chip">canvas: {p.fingerprint.canvas.mode}</span>
        <span className="chip">webrtc: {p.fingerprint.webrtcPolicy}</span>
      </div>

      <div className="card-actions">
        <button className="btn primary" onClick={(e) => { e.stopPropagation(); open() }}>
          Abrir
        </button>
        <button className="btn ghost" onClick={(e) => { e.stopPropagation(); onEdit() }}>
          Editar
        </button>
        <button className="btn danger" onClick={remove} title="Excluir perfil">
          ✕
        </button>
      </div>
    </div>
  )
}

function shortUa(ua: string): string {
  const m = /Chrome\/(\d+)/.exec(ua)
  if (m) return `Chrome ${m[1]}`
  const s = /Version\/(\d+)/.exec(ua)
  if (s) return `Safari ${s[1]}`
  const f = /Firefox\/(\d+)/.exec(ua)
  if (f) return `Firefox ${f[1]}`
  return ua.slice(0, 24)
}