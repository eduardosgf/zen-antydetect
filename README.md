# Zen Antydetect

Navegador anti-detect desktop (categoria Dolphin Anty / DICloak / MultiLogin) baseado em
Electron + Chromium. Cada **perfil** tem sessão isolada (cookies/localStorage) e uma
**impressão digital (fingerprint)** própria e configurável.

## Rodar

```bash
npm install
npm run dev        # dev com Hot-Reload
npm run build      # build de produção
npm run dist       # gera instalador .exe (electron-builder)
```

## Arquitetura

- **Main (Node)** — `src/main/`: store de perfis (JSON em `%APPDATA%\zen-antydetect\profiles`),
  IPC tipado, abertura de janela por perfil com sessão particionada.
- **Preload UI** — `src/preload/index.ts`: expõe `window.zen` (CRUD, abrir, inspecionar).
- **Preload fingerprint** — `src/preload/fingerprint.ts`: máscara JS-visible das 4 áreas.
- **Renderer (React)** — grid de perfis, modal criar/editar, inspector de fingerprint.

## O que a máscara cobre (validado)

| Vetor | Mecanismo |
|---|---|
| User-Agent + Platform | `ses.setUserAgent` + override `navigator.*` |
| Timezone | `Intl.DateTimeFormat.resolvedOptions` + `getTimezoneOffset` |
| Locale / idiomas | override `navigator.language`/`languages` + header `Accept-Language` |
| Canvas | ruído determinístico por seed em `getImageData` e `toDataURL` (`noise`/`block`) |
| WebGL | override `getParameter` (UNMASKED_VENDOR/RENDERER) |
| Núcleos/memória | override `hardwareConcurrency`/`deviceMemory` |
| Proxy | `ses.setProxy` por perfil (HTTP/SOCKS5) |

## Pontos críticos (lições de implementação)

- **`contextIsolation` desligado nas janelas de perfil é OBRIGATÓRIO** para a máscara
  funcionar: com `contextIsolation: true`, a preload roda num *isolated world* cujos
  prototypes **não são** os da página, então site lê os valores reais. Ligado só nas
  janelas de navegação; a janela da UI mantém `contextIsolation: true`. `nodeIntegration`
  segue desligado e a preload não expõe privilégios — risco baixo, documentado.
- **WebGL:** ao sobrescrever `getParameter`/`getExtension`, o original deve ser chamado com
  `orig.call(this)` (com o contexto real), nunca `.bind(proto)` — senão quebra os
  "internal slots" e estoura erro.
- **Canvas:** sites que usam `toDataURL` só são mascarados se patcharmos `toDataURL` também
  (não basta `getImageData`). O inspector mede via `getImageData`.

## Limitações conhecidas (fora do v1)

- **WebRTC local (LAN) IP** ainda aparece (ex.: `192.168.1.4`) nos candidatos SDP — injeção
  JS não alcança o handshake do WebRTC. O IP **externo** já é protegido pelo proxy. Para
  ocultar de fato, é motor nivelado → **Fase 2 (fork/recompilação)** ou política WebRTC
  mais agressiva.
- Masking por injeção JS não resiste a fingerprinting em nível de engine (WebRTC acima,
  rede, etc.).

## Roadmap

- **Fase 2 — Fork do Chromium**: recompilar o motor para mascarar em C++ (exige VS2022+SDK+
  depot_tools e ~40 GB de fonte). Resolve WebRTC e outros vazamentos de nível de engine.
- Toolbar de navegação na janela de perfil, unlock de fingerprint avançado, sync de perfis.