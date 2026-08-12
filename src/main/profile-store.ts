import { app } from 'electron'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  rmSync
} from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Profile } from '@shared/types'
import { buildPreset, type PresetKind } from './presets'

export const COLORS = [
  '#4f7cff',
  '#00c48c',
  '#ffb02e',
  '#ff5c7a',
  '#7c4dff',
  '#00b3d8'
]

function profilesDir(): string {
  const dir = join(app.getPath('userData'), 'profiles')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

function fileFor(id: string): string {
  return join(profilesDir(), `${id}.json`)
}

export function listProfiles(): Profile[] {
  const dir = profilesDir()
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => getProfile(f.replace(/\.json$/, '')))
    .filter((p): p is Profile => p !== undefined)
    .sort((a, b) => a.createdAt - b.createdAt)
}

export function getProfile(id: string): Profile | undefined {
  const file = fileFor(id)
  if (!existsSync(file)) return undefined
  try {
    return JSON.parse(readFileSync(file, 'utf-8')) as Profile
  } catch {
    return undefined
  }
}

export function createProfile(input: {
  name: string
  color?: string
  preset: PresetKind
  startUrl?: string
}): Profile {
  const now = Date.now()
  const profile: Profile = {
    id: randomUUID(),
    name: input.name,
    color: input.color ?? COLORS[Math.floor(Math.random() * COLORS.length)],
    createdAt: now,
    updatedAt: now,
    startUrl: input.startUrl ?? 'https://google.com',
    fingerprint: buildPreset(input.preset)
  }
  writeProfile(profile)
  return profile
}

export function updateProfile(id: string, patch: Partial<Profile>): Profile | undefined {
  const current = getProfile(id)
  if (!current) return undefined
  const next: Profile = { ...current, ...patch, id, updatedAt: Date.now() }
  writeProfile(next)
  return next
}

export function deleteProfile(id: string): boolean {
  const file = fileFor(id)
  if (!existsSync(file)) return false
  try {
    rmSync(file)
    return true
  } catch {
    return false
  }
}

function writeProfile(profile: Profile): void {
  writeFileSync(fileFor(profile.id), JSON.stringify(profile, null, 2), 'utf-8')
}