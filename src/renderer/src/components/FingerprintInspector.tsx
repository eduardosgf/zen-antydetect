import { useCallback, useEffect, useState } from 'react'
import type { FingerprintSnapshot, Profile } from '@shared/types'

export function FingerprintInspector({
  profile: p,
  onClose
}: {
  profile: Profile
  onClose: () => void
}) {
  const [snap, setSnap] = useState<FingerprintSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [needOpen, setNeedOpen] = useState(false)

  const run = useCallback(async () => {
    setLoading(true)
    setNeedOpen(false)
    const s = await window.zen.fingerprint.snapshot(p.id)
    if (!s) {
      setNeedOpen(true)
      setSnap(null)
    } else {
      setSnap(s)
    }
    setLoading(false)
  }, [p.id])

  useEffect(() => {
    void run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id])

  const cfg = p.fingerprint
  const eq = (a: unknown, b: unknown) => String(a) === String(b)

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Fingerprint · {p.name}</h2>

        {loading && <p className="muted">Medindo dentro da janela do perfil…</p>}

        {needOpen && (
          <>
            <p className="muted">
              O perfil precisa estar aberto para medir o fingerprint real. Abra o perfil e
              tente de novo.
            </p>
            <div className="modal-actions">
              <button className="btn primary" onClick={() => void window.zen.profiles.open(p.id)}>
                Abrir perfil
              </button>
              <button className="btn ghost" onClick={onClose}>
                Fechar
              </button>
            </div>
          </>
        )}

        {snap && (
          <>
            <div className="inspector-grid">
              <Stat
                label="Máscara aplicada?"
                value={snap.maskApplied ? `SIM (${snap.debugContext})` : 'NÃO ✗'}
                ok={snap.maskApplied}
                warn={!snap.maskApplied}
              />
              <Stat label="User-Agent" value={snap.userAgent} ok={eq(snap.userAgent, cfg.ua.userAgent)} />
              <Stat label="Platform" value={snap.platform} ok={eq(snap.platform, cfg.ua.platform)} />
              <Stat label="Idioma" value={snap.language} ok={eq(snap.language, cfg.locale.language)} />
              <Stat label="Idiomas" value={snap.languages.join(', ')} ok={eq(snap.languages.join(','), cfg.locale.languages.join(','))} />
              <Stat label="Fuso" value={snap.timezone} ok={eq(snap.timezone, cfg.timezone)} />
              <Stat
                label="GetTimezoneOffset"
                value={String(snap.timezoneOffset)}
                ok={false}
                warn={true}
              />
              <Stat label="Canvas hash" value={snap.canvasHash} ok={cfg.canvas.mode === 'noise'} warn={cfg.canvas.mode === 'block'} />
              <Stat label="WebGL vendor" value={snap.webglVendor} ok={eq(snap.webglVendor, cfg.webgl.vendor)} />
              <Stat label="WebGL renderer" value={snap.webglRenderer} ok={eq(snap.webglRenderer, cfg.webgl.renderer)} />
              <Stat label="Núcleos" value={String(snap.hardwareConcurrency)} ok={eq(snap.hardwareConcurrency, cfg.navigator.hardwareConcurrency)} />
              <Stat
                label="WebRTC local IP"
                value={snap.webrtcLocalIp || '(oculto / mdns)'}
                ok={!snap.webrtcLocalIp}
              />
              <Stat label="IP via proxy" value={snap.proxyIp || '(sem proxy / não medido)'} ok={!!snap.proxyIp && !p.proxy} warn={!!p.proxy && !snap.proxyIp} />
            </div>
            <p className="muted" style={{ marginTop: 14, fontSize: '12px' }}>
              Verde = bate com o configurado · Amarelo = divergência esperada · Cinza = não
              aplicável.
            </p>
            <div className="modal-actions">
              <button className="btn" onClick={() => void run()}>
                Re-medir
              </button>
              <button className="btn ghost" onClick={onClose}>
                Fechar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  ok,
  warn
}: {
  label: string
  value: React.ReactNode
  ok?: boolean
  warn?: boolean
}) {
  const cls = ok ? 'ok' : warn ? 'warn' : ''
  return (
    <div className={`stat ${cls}`}>
      <div className="k">{label}</div>
      <div className="v">{value || '—'}</div>
    </div>
  )
}