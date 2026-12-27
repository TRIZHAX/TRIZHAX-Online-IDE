import { ExtensionManifest, ExtensionSnippet, InstalledExtensionState } from '../types/ide';
import { idbDeleteExtension, idbListExtensions, idbSaveExtension } from '../storage/idb';
import { BUILT_IN_EXTENSIONS } from './builtInExtensions';
import { validateExtensionManifest } from './extensionApi';

export interface ResolvedExtension {
  manifest: ExtensionManifest;
  installed: boolean;
  enabled: boolean;
}

export async function loadExtensionStates(): Promise<Map<string, InstalledExtensionState>> {
  const saved = await idbListExtensions();
  const map = new Map<string, InstalledExtensionState>();
  for (const s of saved) {
    map.set(s.id, s);
  }

  let initializedAny = false;
  for (const builtIn of BUILT_IN_EXTENSIONS) {
    if (!map.has(builtIn.id)) {
      const state: InstalledExtensionState = {
        id: builtIn.id,
        installed: builtIn.defaultInstalled ?? false,
        enabled: builtIn.defaultInstalled ?? false,
        installedAt: Date.now(),
      };
      await idbSaveExtension(state);
      map.set(builtIn.id, state);
      initializedAny = true;
    }
  }
  void initializedAny;
  return map;
}

export function resolveExtensions(states: Map<string, InstalledExtensionState>): ResolvedExtension[] {
  const list: ResolvedExtension[] = [];

  for (const manifest of BUILT_IN_EXTENSIONS) {
    const st = states.get(manifest.id);
    list.push({
      manifest,
      installed: st?.installed ?? false,
      enabled: st?.enabled ?? false,
    });
  }

  for (const [id, st] of states.entries()) {
    if (st.customManifest && !BUILT_IN_EXTENSIONS.some((b) => b.id === id)) {
      list.push({
        manifest: st.customManifest,
        installed: st.installed,
        enabled: st.enabled,
      });
    }
  }

  return list;
}

export async function installExtension(
  states: Map<string, InstalledExtensionState>,
  id: string
): Promise<Map<string, InstalledExtensionState>> {
  const prev = states.get(id);
  const nextState: InstalledExtensionState = {
    id,
    installed: true,
    enabled: true,
    installedAt: Date.now(),
    customManifest: prev?.customManifest,
  };
  await idbSaveExtension(nextState);
  const next = new Map(states);
  next.set(id, nextState);
  return next;
}

export async function toggleExtensionEnabled(
  states: Map<string, InstalledExtensionState>,
  id: string,
  enabled: boolean
): Promise<Map<string, InstalledExtensionState>> {
  const prev = states.get(id);
  if (!prev || !prev.installed) return states;
  const nextState: InstalledExtensionState = { ...prev, enabled };
  await idbSaveExtension(nextState);
  const next = new Map(states);
  next.set(id, nextState);
  return next;
}

export async function uninstallExtension(
  states: Map<string, InstalledExtensionState>,
  id: string
): Promise<Map<string, InstalledExtensionState>> {
  const isBuiltIn = BUILT_IN_EXTENSIONS.some((b) => b.id === id);
  const next = new Map(states);
  if (isBuiltIn) {
    const nextState: InstalledExtensionState = {
      id,
      installed: false,
      enabled: false,
      installedAt: 0,
    };
    await idbSaveExtension(nextState);
    next.set(id, nextState);
  } else {
    await idbDeleteExtension(id);
    next.delete(id);
  }
  return next;
}

export async function installCustomExtensionJson(
  states: Map<string, InstalledExtensionState>,
  jsonText: string
): Promise<{ states: Map<string, InstalledExtensionState>; manifest: ExtensionManifest }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(`Invalid JSON: ${(err as Error).message}`);
  }
  const check = validateExtensionManifest(parsed);
  if (!check.valid || !check.manifest) {
    throw new Error(check.error || 'Manifest validation failed.');
  }
  const st: InstalledExtensionState = {
    id: check.manifest.id,
    installed: true,
    enabled: true,
    installedAt: Date.now(),
    customManifest: check.manifest,
  };
  await idbSaveExtension(st);
  const next = new Map(states);
  next.set(st.id, st);
  return { states: next, manifest: check.manifest };
}

export function isExtensionActive(
  states: Map<string, InstalledExtensionState>,
  id: string
): boolean {
  const st = states.get(id);
  return !!st && st.installed && st.enabled;
}

export function collectActiveSnippets(
  states: Map<string, InstalledExtensionState>,
  monacoLanguage: string
): ExtensionSnippet[] {
  const resolved = resolveExtensions(states);
  const out: ExtensionSnippet[] = [];
  for (const ext of resolved) {
    if (!ext.installed || !ext.enabled) continue;
    const snippets = ext.manifest.contributes?.snippets || [];
    for (const s of snippets) {
      if (s.languages.includes(monacoLanguage) || s.languages.includes('*')) {
        out.push(s);
      }
    }
  }
  return out;
}
