// Whether Gemini helps with planning, and the key it uses. The key stays in Windows Credential Manager and isn't synced.
import { deleteGeminiKey, getGeminiKey, setGeminiKey } from './bridge';
import { GeminiClient } from './model/gemini';

class Gemini {
  private key: string | null = null;
  private listeners = new Set<() => void>();

  get isOn() {
    return !!this.key;
  }

  get client(): GeminiClient | undefined {
    return this.key ? new GeminiClient(this.key) : undefined;
  }

  subscribe(l: () => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  async load() {
    try {
      this.set(await getGeminiKey());
    } catch (e) {
      console.error('the Gemini key', e);
    }
  }

  /** Checks the key with Google, then keeps it. */
  async turnOn(key: string) {
    await new GeminiClient(key).check();
    await setGeminiKey(key);
    this.set(key);
  }

  async turnOff() {
    await deleteGeminiKey();
    this.set(null);
  }

  private set(key: string | null) {
    this.key = key || null;
    this.listeners.forEach((l) => l());
  }
}

export const gemini = new Gemini();
