/** In-memory ``sessionStorage`` stand-in for Vitest. */
export function installMemorySessionStorage(): Map<string, string> {
  const memory = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return memory.size;
    },
    clear: () => memory.clear(),
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memory.set(k, String(v));
    },
    removeItem: (k: string) => {
      memory.delete(k);
    },
    key: (i: number) => [...memory.keys()][i] ?? null,
  };
  globalThis.sessionStorage = storage;
  return memory;
}
