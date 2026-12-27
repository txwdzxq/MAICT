import { browser } from 'wxt/browser';

import { ADAPTER_CONFIGS, sendWithAdapter } from '@/lib/adapters';
import {
  MESSAGE_TYPE_PING,
  MESSAGE_TYPE_SEND,
  type ChatResponse,
} from '@/lib/chat-protocol';
import { matchesSite } from '@/lib/sites';

const LOADED_FLAG = '__multiChatContentScriptLoaded__';

function getAdapter(): ((text: string) => Promise<void>) | null {
  const hostname = location.hostname.toLowerCase();
  const config = ADAPTER_CONFIGS.find(({ site }) => matchesSite(hostname, site));
  if (!config) return null;
  return (text: string) => sendWithAdapter(config, text);
}

async function handleSend(text: string): Promise<ChatResponse> {
  const adapter = getAdapter();
  if (!adapter) return { ok: false, error: '当前站点暂不支持发送' };

  try {
    await adapter(text);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export default defineContentScript({
  matches: [
    '*://www.qianwen.com/*',
    '*://chat.deepseek.com/*',
    '*://gemini.google.com/*',
    '*://chatgpt.com/*',
  ],
  runAt: 'document_idle',
  main() {
    const scope = globalThis as Record<string, unknown>;
    if (scope[LOADED_FLAG]) return;
    scope[LOADED_FLAG] = true;

    browser.runtime.onMessage.addListener((message: unknown) => {
      if (!message || typeof message !== 'object') return undefined;
      const request = message as { type?: string; text?: string };

      if (request.type === MESSAGE_TYPE_PING) {
        return Promise.resolve({ ok: true } satisfies ChatResponse);
      }

      if (request.type === MESSAGE_TYPE_SEND) {
        return handleSend(String(request.text ?? ''));
      }

      return undefined;
    });
  },
});
