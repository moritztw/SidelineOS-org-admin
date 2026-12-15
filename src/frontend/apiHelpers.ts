export class PluginApiFehler extends Error {
  readonly status: number;
  readonly code?: string;
  readonly lockOwnerNode?: string | null;
  readonly lockExpiresAt?: string | null;

  constructor(
    message: string,
    status: number,
    code?: string,
    lockOwnerNode?: string | null,
    lockExpiresAt?: string | null
  ) {
    super(message);
    this.name = 'PluginApiFehler';
    this.status = status;
    this.code = code;
    this.lockOwnerNode = lockOwnerNode;
    this.lockExpiresAt = lockExpiresAt;
  }
}

export async function pluginApiJson<T>(
  apiFetch: (subPfad: string, init?: RequestInit) => Promise<Response>,
  subPfad: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await apiFetch(subPfad, { ...init, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }
  if (!res.ok) {
    const msg =
      typeof data.fehler === 'string' && data.fehler.trim()
        ? data.fehler
        : `Anfrage fehlgeschlagen (HTTP ${res.status}).`;
    const code = typeof data.code === 'string' ? data.code : undefined;
    const lockOwnerNode =
      typeof data.lockOwnerNode === 'string' ? data.lockOwnerNode : null;
    const lockExpiresAt =
      typeof data.lockExpiresAt === 'string' ? data.lockExpiresAt : null;
    throw new PluginApiFehler(msg, res.status, code, lockOwnerNode, lockExpiresAt);
  }
  return data as T;
}

export async function kopiereText(wert: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(wert);
      return true;
    }
  } catch {
    // Fallback
  }
  return false;
}
