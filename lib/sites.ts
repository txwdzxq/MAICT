export const SITES = [
  'www.qianwen.com',
  'chat.deepseek.com',
  'gemini.google.com',
  'chatgpt.com',
] as const;

export type Site = (typeof SITES)[number];

// Domains whose page adapters are implemented. Add to this list as adapters are added.
export const ENABLED_SITES: readonly Site[] = [
  'www.qianwen.com',
  'chat.deepseek.com',
  'gemini.google.com',
  'chatgpt.com',
];

export const SITE_ORIGINS: Record<Site, string> = {
  'www.qianwen.com': '*://www.qianwen.com/*',
  'chat.deepseek.com': '*://chat.deepseek.com/*',
  'gemini.google.com': '*://gemini.google.com/*',
  'chatgpt.com': '*://chatgpt.com/*',
};

export function matchesSite(hostname: string, site: string): boolean {
  return hostname === site || hostname.endsWith(`.${site}`);
}
