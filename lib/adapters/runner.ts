import { randomClickDelay, sleep } from './delay';
import type {
  AdapterConfig,
  ButtonPickMode,
  ButtonRootMode,
  InputKind,
  InsertStrategy,
  SendButtonFallbackConfig,
} from './types';

const POLL_INTERVAL = 50;
const FIND_TIMEOUT = 3000;
const ENABLE_TIMEOUT = 2500;

type ButtonElement = HTMLElement & { disabled?: boolean };

function isVisible(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const style = window.getComputedStyle(el);
  return (
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    style.visibility !== 'collapse' &&
    style.opacity !== '0'
  );
}

function findVisibleIn<T extends HTMLElement>(
  root: ParentNode,
  selector: string,
): T[] {
  return Array.from(root.querySelectorAll<T>(selector)).filter(isVisible);
}

async function waitFor<T>(
  finder: () => T | null,
  timeout: number,
): Promise<T | null> {
  const start = Date.now();
  for (;;) {
    const found = finder();
    if (found) return found;
    if (Date.now() - start >= timeout) return null;
    await sleep(POLL_INTERVAL);
  }
}

function normalizeText(value: string): string {
  return value
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getEditorText(el: HTMLElement): string {
  return el.innerText || el.textContent || '';
}

function findInput(config: AdapterConfig): HTMLElement | null {
  for (const selector of config.input.selectors) {
    const candidates = findVisibleIn<HTMLElement>(document, selector);
    if (candidates.length > 0) {
      return candidates[candidates.length - 1] ?? null;
    }
  }
  return null;
}

function getComposerRoot(input: HTMLElement): ParentNode {
  const form = input.closest('form');
  if (form) return form;

  let node: HTMLElement | null = input.parentElement;
  for (let depth = 0; depth < 8 && node; depth++) {
    if (node.querySelectorAll('button').length >= 2) return node;
    node = node.parentElement;
  }
  return document;
}

function getSendButtonRoot(
  mode: ButtonRootMode,
  input: HTMLElement,
): ParentNode {
  if (mode === 'document') return document;
  if (mode === 'form') return input.closest('form') ?? document;
  return getComposerRoot(input);
}

function getButtonLabel(button: HTMLElement): string {
  return (
    button.getAttribute('aria-label') ||
    button.getAttribute('title') ||
    button.innerText ||
    ''
  ).trim();
}

function findNearestButton<T extends HTMLElement>(
  buttons: T[],
  input: HTMLElement,
): T | null {
  const inputRect = input.getBoundingClientRect();
  let best: T | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const button of buttons) {
    const rect = button.getBoundingClientRect();
    const dx = rect.left - inputRect.right;
    const dy = rect.top - inputRect.bottom;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      best = button;
      bestDistance = distance;
    }
  }

  return best;
}

function pickButton<T extends HTMLElement>(
  pick: ButtonPickMode,
  buttons: T[],
  input: HTMLElement,
): T | null {
  if (pick === 'last') return buttons[buttons.length - 1] ?? null;
  return findNearestButton(buttons, input);
}

function findFallbackSendButton(
  fallback: SendButtonFallbackConfig,
  root: ParentNode,
  input: HTMLElement,
): ButtonElement | null {
  const inputRect = input.getBoundingClientRect();
  const candidates = findVisibleIn<ButtonElement>(root, 'button').filter(
    (button) => {
      const label = getButtonLabel(button);
      if (label.length === 0) return false;
      if (fallback.ignoreLabels && fallback.ignoreLabels.test(label)) {
        return false;
      }
      if (!fallback.nearInput) return true;

      const rect = button.getBoundingClientRect();
      if (rect.left < inputRect.left) return false;
      const centerY = rect.top + rect.height / 2;
      return Math.abs(centerY - inputRect.bottom) < 120;
    },
  );

  if (candidates.length === 0) return null;
  return pickButton(fallback.pick, candidates, input);
}

function findSendButton(
  config: AdapterConfig,
  input: HTMLElement,
): ButtonElement | null {
  const { sendButton } = config;
  const root = getSendButtonRoot(sendButton.root, input);

  for (const selector of sendButton.selectors) {
    const candidates = findVisibleIn<ButtonElement>(root, selector);
    if (candidates.length > 0) {
      return pickButton(sendButton.pick, candidates, input);
    }
  }

  if (sendButton.fallback) {
    return findFallbackSendButton(sendButton.fallback, root, input);
  }
  return null;
}

function isButtonEnabled(
  config: AdapterConfig,
  button: ButtonElement,
): boolean {
  if (button.disabled || button.getAttribute('aria-disabled') === 'true') {
    return false;
  }
  const disabledClasses = config.sendButton.disabledClasses ?? [];
  return disabledClasses.every((cls) => !button.classList.contains(cls));
}

function describeDisabledButton(
  config: AdapterConfig,
  button: ButtonElement,
): string {
  switch (config.sendButton.disabledReason ?? 'none') {
    case 'class':
      return `未启用（${config.sendButton.disabledClasses?.[0] ?? '禁用'}）`;
    case 'aria-label':
      return `未启用（${button.getAttribute('aria-label') ?? '无标签'}）`;
    case 'label':
      return `未启用（${getButtonLabel(button) || '无标签'}）`;
    default:
      return '未启用';
  }
}

function selectAllContents(el: HTMLElement): void {
  el.focus();
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  selection.removeAllRanges();
  selection.addRange(range);
}

function insertWithExecCommand(
  el: HTMLElement,
  text: string,
  kind: InputKind,
): boolean {
  if (kind === 'textarea') {
    const textarea = el as HTMLTextAreaElement;
    textarea.focus();
    textarea.select();
    try {
      return document.execCommand('insertText', false, text);
    } catch {
      return false;
    }
  }

  selectAllContents(el);
  try {
    return document.execCommand('insertText', false, text);
  } catch {
    return false;
  }
}

function insertWithPasteEvent(el: HTMLElement, text: string): boolean {
  selectAllContents(el);
  try {
    const transfer = new DataTransfer();
    transfer.setData('text/plain', text);
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: transfer,
    });
    if (!event.clipboardData) {
      Object.defineProperty(event, 'clipboardData', { value: transfer });
    }
    el.dispatchEvent(event);
    return true;
  } catch {
    return false;
  }
}

function setTextareaValue(textarea: HTMLTextAreaElement, text: string): void {
  textarea.focus();
  const setter = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    'value',
  )?.set;
  if (setter) {
    setter.call(textarea, text);
  } else {
    textarea.value = text;
  }
  textarea.setSelectionRange(text.length, text.length);
  textarea.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      inputType: 'insertText',
      data: text,
    }),
  );
}

function applyInsertStrategy(
  input: HTMLElement,
  kind: InputKind,
  strategy: InsertStrategy,
  text: string,
): void {
  switch (strategy) {
    case 'nativeSetter':
      setTextareaValue(input as HTMLTextAreaElement, text);
      break;
    case 'execCommand':
      insertWithExecCommand(input, text, kind);
      break;
    case 'paste':
      insertWithPasteEvent(input, text);
      break;
  }
}

async function waitForReadySendButton(
  config: AdapterConfig,
  input: HTMLElement,
  expected: string,
  beforeText: string,
  timeout: number,
): Promise<ButtonElement | null> {
  const start = Date.now();
  const expectedNorm = normalizeText(expected);
  const beforeNorm = normalizeText(beforeText);
  const isTextarea = config.input.kind === 'textarea';

  for (;;) {
    const button = findSendButton(config, input);
    if (button && isButtonEnabled(config, button)) {
      if (isTextarea) {
        const textarea = input as HTMLTextAreaElement;
        if (normalizeText(textarea.value) === expectedNorm) {
          return button;
        }
      } else {
        const currentNorm = normalizeText(getEditorText(input));
        const unchangedOldDraft =
          beforeNorm.length > 0 &&
          currentNorm === beforeNorm &&
          beforeNorm !== expectedNorm;
        if (currentNorm.length > 0 && !unchangedOldDraft) {
          return button;
        }
      }
    }

    if (Date.now() - start >= timeout) return null;
    await sleep(POLL_INTERVAL);
  }
}

export async function sendWithAdapter(
  config: AdapterConfig,
  text: string,
): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('消息内容为空');

  const findTimeout = config.timeouts?.find ?? FIND_TIMEOUT;
  const enableTimeout = config.timeouts?.enable ?? ENABLE_TIMEOUT;
  const isTextarea = config.input.kind === 'textarea';

  const input = await waitFor(() => findInput(config), findTimeout);
  if (!input) throw new Error('未找到聊天输入框');

  let beforeText = isTextarea ? '' : getEditorText(input);
  let button: ButtonElement | null = null;

  for (let i = 0; i < config.insertOrder.length; i++) {
    const strategy = config.insertOrder[i];
    if (!strategy) continue;

    if (i > 0 && !isTextarea) {
      beforeText = getEditorText(input);
    }

    applyInsertStrategy(input, config.input.kind, strategy, trimmed);
    button = await waitForReadySendButton(
      config,
      input,
      trimmed,
      beforeText,
      enableTimeout,
    );
    if (button) break;
  }

  if (!button) {
    const candidate = findSendButton(config, input);
    const content = isTextarea
      ? (input as HTMLTextAreaElement).value
      : getEditorText(input);
    const buttonState = candidate
      ? isButtonEnabled(config, candidate)
        ? '已启用'
        : describeDisabledButton(config, candidate)
      : '未找到';
    throw new Error(
      `输入框未生效或发送按钮未启用（输入框内容：${JSON.stringify(
        content,
      )}，按钮：${buttonState}）`,
    );
  }

  await sleep(randomClickDelay());
  const latestButton = findSendButton(config, input);
  if (!latestButton || !isButtonEnabled(config, latestButton)) {
    throw new Error('发送按钮在提交前失效');
  }
  latestButton.click();
}
