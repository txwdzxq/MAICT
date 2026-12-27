import type { Site } from '@/lib/sites';

export type InputKind = 'textarea' | 'contenteditable';

export type InsertStrategy = 'nativeSetter' | 'execCommand' | 'paste';

export type ButtonRootMode = 'document' | 'form' | 'composer';

export type ButtonPickMode = 'last' | 'nearest';

export type DisabledReasonMode = 'none' | 'class' | 'aria-label' | 'label';

export interface InputConfig {
  kind: InputKind;
  /** Ordered selectors; the first selector with visible matches wins. */
  selectors: string[];
}

export interface SendButtonFallbackConfig {
  pick: ButtonPickMode;
  ignoreLabels?: RegExp;
  /** Restrict candidates to visible buttons to the right of and near the input. */
  nearInput?: boolean;
}

export interface SendButtonConfig {
  root: ButtonRootMode;
  /** Ordered selectors; the first selector with visible matches wins. */
  selectors: string[];
  pick: ButtonPickMode;
  disabledClasses?: string[];
  disabledReason?: DisabledReasonMode;
  fallback?: SendButtonFallbackConfig;
}

export interface AdapterTimeouts {
  find?: number;
  enable?: number;
}

export interface AdapterConfig {
  site: Site;
  input: InputConfig;
  sendButton: SendButtonConfig;
  insertOrder: InsertStrategy[];
  timeouts?: AdapterTimeouts;
}
