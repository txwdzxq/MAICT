import type { AdapterConfig } from './types';

const CHATGPT_IGNORED_BUTTON_LABEL =
  /(添加|上传|附件|思考|听写|语音|搜索|深度研究|更多|工具|文件|attach|dictate|voice|search|think|upload)/i;

const GEMINI_IGNORED_BUTTON_LABEL =
  /(上传|语音|主菜单|模式|复制|修改|分享|重做|滚动|发起新对话|打开对话|更多|麦克风|附件|upload|voice|microphone|menu|copy|share|retry|scroll|new chat|more|attach)/i;

// To add an ordinary site:
// 1. Add its domain to SITES / ENABLED_SITES / SITE_ORIGINS in lib/sites.ts
//    and to host_permissions / optional_host_permissions in wxt.config.ts.
// 2. Add a declarative config entry below.
// For sites with unusual editors or DOM, add an optional custom hook or adapter.
export const ADAPTER_CONFIGS: readonly AdapterConfig[] = [
  {
    site: 'www.qianwen.com',
    input: {
      kind: 'contenteditable',
      selectors: ['div[contenteditable="true"][role="textbox"]'],
    },
    sendButton: {
      root: 'document',
      selectors: [
        'button[aria-label="发送消息"]',
        'button[aria-label*="发送"]',
      ],
      pick: 'last',
    },
    insertOrder: ['execCommand', 'paste'],
  },
  {
    site: 'chat.deepseek.com',
    input: {
      kind: 'textarea',
      selectors: ['textarea[placeholder*="DeepSeek"]', 'textarea'],
    },
    sendButton: {
      root: 'document',
      selectors: ['div[role="button"].ds-button--primary.ds-button--circle'],
      pick: 'nearest',
      disabledClasses: ['ds-button--disabled'],
      disabledReason: 'class',
    },
    insertOrder: ['nativeSetter', 'execCommand'],
  },
  {
    site: 'chatgpt.com',
    input: {
      kind: 'contenteditable',
      selectors: [
        'div.ProseMirror[contenteditable="true"]',
        'div[contenteditable="true"][role="textbox"]',
      ],
    },
    sendButton: {
      root: 'form',
      selectors: [
        'button[data-testid="send-button"]',
        'button[data-testid="composer-submit-button"]',
        'button[aria-label*="发送"]',
        'button[aria-label*="Send"]',
        'form button[type="submit"]',
      ],
      pick: 'last',
      disabledReason: 'aria-label',
      fallback: {
        pick: 'last',
        ignoreLabels: CHATGPT_IGNORED_BUTTON_LABEL,
      },
    },
    insertOrder: ['execCommand', 'paste'],
  },
  {
    site: 'gemini.google.com',
    input: {
      kind: 'contenteditable',
      selectors: [
        'div.ql-editor[contenteditable="true"]',
        'div[contenteditable="true"][role="textbox"]',
      ],
    },
    sendButton: {
      root: 'composer',
      selectors: [
        'button[aria-label*="发送"]',
        'button[aria-label*="Send"]',
        'button.send-button',
        'button[data-testid*="send"]',
        'form button[type="submit"]',
      ],
      pick: 'last',
      disabledReason: 'label',
      fallback: {
        pick: 'nearest',
        nearInput: true,
        ignoreLabels: GEMINI_IGNORED_BUTTON_LABEL,
      },
    },
    insertOrder: ['execCommand', 'paste'],
  },
];
