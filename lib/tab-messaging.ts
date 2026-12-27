import { browser } from 'wxt/browser';
import type { ScriptPublicPath } from 'wxt/utils/inject-script';

import {
  MESSAGE_TYPE_PING,
  MESSAGE_TYPE_SEND,
  type ChatResponse,
  type SendRequest,
} from './chat-protocol';

const CONTENT_SCRIPT_FILE = 'content-scripts/chat.js';

function describeError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (/missing host permission/i.test(message)) {
    return '缺少站点访问权限，请重新点击发送并在弹窗中允许访问该站点';
  }
  return message;
}

async function isChatScriptReady(tabId: number): Promise<boolean> {
  try {
    const response = (await browser.tabs.sendMessage(tabId, {
      type: MESSAGE_TYPE_PING,
    })) as ChatResponse | undefined;
    return Boolean(response?.ok);
  } catch {
    return false;
  }
}

export async function sendTextToTab(tabId: number, text: string): Promise<void> {
  if (!(await isChatScriptReady(tabId))) {
    // Tabs opened before the extension was installed/reloaded do not have
    // the declared content script yet, so inject it on demand.
    try {
      await browser.scripting.executeScript({
        target: { tabId },
        files: [CONTENT_SCRIPT_FILE as unknown as ScriptPublicPath],
      });
    } catch (err) {
      throw new Error(describeError(err));
    }
  }

  const request: SendRequest = { type: MESSAGE_TYPE_SEND, text };
  let response: ChatResponse | undefined;
  try {
    response = (await browser.tabs.sendMessage(tabId, request)) as
      | ChatResponse
      | undefined;
  } catch (err) {
    throw new Error(`无法连接页面脚本：${describeError(err)}`);
  }

  if (!response) throw new Error('标签页没有响应');
  if (!response.ok) throw new Error(response.error ?? '发送失败');
}
