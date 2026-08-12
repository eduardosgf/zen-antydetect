import { useEffect, useState } from 'react'
import type {
  FingerprintConfig,
  Profile,
  ProxyConfig
} from '@shared/types'
import { TIMEZONES, LANGUAGES, LOCALE_SETS } from '../timezones'

const PRESETS = [
  { id: 'windows-chrome', label: 'Windows · Chrome' },
  { id: 'macos-safari', label: 'macOS · Safari' },
  { id: 'linux-chrome', label: 'Linux · Chrome' }
] as const

type Props =
  | { mode: 'create'; profile?: undefined; onClose: () => void; onSaved: () => void }
  | { mode: 'edit'; profile: Profile; onClose: () => void; onSaved: () => void }

export function ProfileForm(props: Props) {
  const isEdit = props.mode === 'edit'
  const profile = 'profile' in props && props.profile ? props.profile : undefined

  // ---- create state
  const [name, setName] = useState(profile?.name ?? '')
  const [preset, setPreset] = useState<'windows-chrome' | 'macos-safari' | 'linux-chrome'>(
    'windows-chrome'
  )
  const [startUrl, setStartUrl] = useState(profile?.startUrl ?? 'https://google.com')

  // ---- edit state (fingerprint)
  const [fg, setFg] = useState<FingerprintConfig | null>(profile?.fingerprint ?? null)
  const [color, setColor] = useState(profile?.color ?? '#4f7cff')
  const [proxy, setProxy] = useState<ProxyConfig | undefined>(profile?.proxy)

  // helpers
  const set = <K extends keyof FingerprintConfig>(k: K, v: FingerprintConfig[K]) =>
    setFg((f) => (f ? { ...f, [k]: v } : f))
  const setUa = (k: keyof FingerprintConfig['ua'], v: string) =>
    setFg((f) => (f ? { ...f, ua: { ...f.ua, [k]: v } } : f))
  const setNav = (k: keyof FingerprintConfig['navigator'], v: number) =>
    setFg((f) => (f ? { ...f, navigator: { ...f.navigator, [k]: v } } : f))
  const setWebgl = (k: keyof FingerprintConfig['webgl'], v: string) =>
    setFg((f) => (f ? { ...f, webgl: { ...f.webgl, [k]: v } } : f))

  // ao entrar no modo "create", monta um preset base
  useEffect(() => {
    if (!isEdit) void (async () => setFg(await window.zen.presets.build(preset)))()
  }, [isEdit, preset])

  const dirty = isEdit ? false : true

  const onLang = (lang: string) => {
    const set = LOCALE_SETS[lang] ?? [lang, 'en-US', 'en']
    setFg((f) =>
      f
        ? {
            ...f,
            locale: {
              language: lang,
              languages: set,
              acceptLanguage:
                set.length >= 3 ? `${set[0]},${set[1]};q=0.9,${set[2]};q=0.8` : set.join(',')
            }
          }
        : f
    )
  }

  const save = async () => {
    if (!fg) return
    if (isEdit && profile) {
      await window.zen.profiles.update(profile.id, { name, color, startUrl, proxy, fingerprint: fg })
    } else {
      await window.zen.profiles.create({ name: name || 'Perfil', preset, startUrl })
    }
    props.onSaved()
  }

  const openNow = async () => {
    if (profile) await window.zen.profiles.open(profile.id)
  }

  return (
    <div className="overlay" onClick={props.onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{isEdit ? `Editar ${profile?.name}` : 'Novo Perfil'}</h2>

        {!isEdit && (
          <>
            <div className="field">
              <label>Nome do perfil</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Conta 1" />
            </div>
            <div className="field">
              <label>Modelo de fingerprint</label>
              <div className="radio-group">
                {PRESETS.map((p) => (
                  <label key={p.id} className={`radio ${preset === p.id ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="preset"
                      checked={preset === p.id}
                      onChange={() => setPreset(p.id)}
                    />
                    {p.label}
                  </label>
                ))}
              </div>
            </div>
          </>
        )}

        {isEdit && fg && (
          <>
            <div className="row">
              <div className="field">
                <label>Nome</label>
                <input value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="field">
                <label>Cor</label>
                <div className="radio-group">
                  {['#4f7cff', '#00c48c', '#ffb02e', '#ff5c7a', '#7c4dff'].map((c) => (
                    <label
                      key={c}
                      className={`radio ${color === c ? 'active' : ''}`}
                      title={c}
                    >
                      <input
                        type="radio"
                        name="color"
                        checked={color === c}
                        onChange={() => setColor(c)}
                      />
                      <span style={{ width: 14, height: 14, borderRadius: 4, background: c }} />
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="section-title">Antidetect</div>
            <div className="field">
              <label>User-Agent</label>
              <textarea
                value={fg.ua.userAgent}
                onChange={(e) => setUa('userAgent', e.target.value)}
              />
            </div>
            <div className="row">
              <div className="field">
                <label>Platform</label>
                <input value={fg.ua.platform} onChange={(e) => setUa('platform', e.target.value)} />
              </div>
              <div className="field">
                <label>Fuso horário</label>
                <input
                  list="tz-list"
                  value={fg.timezone}
                  onChange={(e) => set('timezone', e.target.value)}
                />
                <datalist id="tz-list">
                  {TIMEZONES.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>
            </div>
            <div className="row">
              <div className="field">
                <label>Idioma</label>
                <select value={fg.locale.language} onChange={(e) => onLang(e.target.value)}>
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Canvas</label>
                <div className="radio-group">
                  {(['real', 'noise', 'block'] as const).map((m) => (
                    <label key={m} className={`radio ${fg.canvas.mode === m ? 'active' : ''}`}>
                      <input
                        type="radio"
                        name="canvas"
                        checked={fg.canvas.mode === m}
                        onChange={() => set('canvas', { mode: m, noiseSeed: fg.canvas.noiseSeed || (Date.now() % 100000) })}
                      />
                      {m}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="row">
              <div className="field">
                <label>WebGL vendor</label>
                <input value={fg.webgl.vendor} onChange={(e) => setWebgl('vendor', e.target.value)} />
              </div>
              <div className="field">
                <label>WebGL renderer</label>
                <input
                  value={fg.webgl.renderer}
                  onChange={(e) => setWebgl('renderer', e.target.value)}
                />
              </div>
            </div>
            <div className="row">
              <div className="field">
                <label>Núcleos (hardwareConcurrency)</label>
                <input
                  type="number"
                  min={1}
                  value={fg.navigator.hardwareConcurrency}
                  onChange={(e) => setNav('hardwareConcurrency', Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label>Memória (GB)</label>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={fg.navigator.deviceMemory}
                  onChange={(e) => setNav('deviceMemory', Number(e.target.value))}
                />
              </div>
            </div>

            <div className="section-title">Abertura</div>
            <div className="row">
              <div className="field">
                <label>URL inicial</label>
                <input value={startUrl} onChange={(e) => setStartUrl(e.target.value)} />
              </div>
              <div className="field">
                <label>WebRTC policy</label>
                <select
                  value={fg.webrtcPolicy}
                  onChange={(e) => set('webrtcPolicy', e.target.value as FingerprintConfig['webrtcPolicy'])}
                >
                  <option value="disable_non_proxied_udp">Ocultar IP (não-proxied UDP)</option>
                  <option value="force_proxy">Forçar proxy</option>
                </select>
              </div>
            </div>

            <div className="section-title">Proxy (opcional)</div>
            <div className="row">
              <div className="field">
                <label>Esquema</label>
                <select
                  value={proxy?.scheme ?? 'http'}
                  onChange={(e) => setProxy((p) => ({ scheme: e.target.value as 'http' | 'socks5', host: p?.host ?? '', port: p?.port ?? 0, ...(p ?? {}) }))}
                >
                  <option value="http">HTTP</option>
                  <option value="socks5">SOCKS5</option>
                </select>
              </div>
              <div className="field">
                <label>Host</label>
                <input
                  placeholder="ex.: 185.199.108.9"
                  value={proxy?.host ?? ''}
                  onChange={(e) => setProxy((p) => ({ scheme: p?.scheme ?? 'http', port: p?.port ?? 0, ...(p ?? {}), host: e.target.value }))}
                />
              </div>
            </div>
            <div className="row">
              <div className="field">
                <label>Porta</label>
                <input
                  type="number"
                  placeholder="8080"
                  value={proxy?.port ?? ''}
                  onChange={(e) => setProxy((p) => ({ scheme: p?.scheme ?? 'http', host: p?.host ?? '', ...(p ?? {}), port: Number(e.target.value) || 0 }))}
                />
              </div>
              <div className="field">
                <label>Usuário</label>
                <input
                  value={proxy?.user ?? ''}
                  onChange={(e) => setProxy((p) => ({ scheme: p?.scheme ?? 'http', host: p?.host ?? '', port: p?.port ?? 0, ...(p ?? {}), user: e.target.value }))}
                />
              </div>
            </div>
            <div className="field">
              <label>Senha</label>
              <input
                type="password"
                value={proxy?.pass ?? ''}
                onChange={(e) => setProxy((p) => ({ scheme: p?.scheme ?? 'http', host: p?.host ?? '', port: p?.port ?? 0, ...(p ?? {}), pass: e.target.value }))}
              />
            </div>
          </>
        )}

        <div className="modal-actions">
          {isEdit && (
            <button className="btn success" onClick={() => { void openNow(); props.onClose() }}>
              Abrir agora
            </button>
          )}
          <button className="btn ghost" onClick={props.onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={dirty ? !name : !fg} onClick={() => void save()}>
            {isEdit ? 'Salvar' : 'Criar'}
          </button>
        </div>
      </div>
    </div>
  )
}