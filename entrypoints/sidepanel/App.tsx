import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';

import { sendTextToTab } from '@/lib/tab-messaging';
import {
  ENABLED_SITES,
  matchesSite,
  SITE_ORIGINS,
  SITES,
  type Site,
} from '@/lib/sites';

import './App.css';

interface TabTarget {
  tabId: number;
  windowId: number;
}

type SiteTargets = Partial<Record<Site, TabTarget>>;

interface MessageItem {
  id: number;
  text: string;
  kind: 'user' | 'success' | 'error';
}

type SiteEnabledMap = Record<Site, boolean>;

const SITE_ENABLED_STORAGE_KEY = 'multiChat.siteEnabled';

function createDefaultSiteEnabled(): SiteEnabledMap {
  return Object.fromEntries(SITES.map((site) => [site, true])) as SiteEnabledMap;
}

function parseStoredSiteEnabled(value: unknown): SiteEnabledMap {
  const next = createDefaultSiteEnabled();
  if (!value || typeof value !== 'object') return next;
  const record = value as Record<string, unknown>;
  for (const site of SITES) {
    if (typeof record[site] === 'boolean') {
      next[site] = record[site];
    }
  }
  return next;
}

function getHostname(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

async function findSiteTargets(): Promise<SiteTargets> {
  const tabs = await browser.tabs.query({});
  const targets: SiteTargets = {};

  for (const tab of tabs) {
    if (tab.id == null) continue;
    const hostname = getHostname(tab.url);
    if (!hostname) continue;

    for (const site of SITES) {
      if (targets[site]) continue;
      if (matchesSite(hostname, site)) {
        targets[site] = { tabId: tab.id, windowId: tab.windowId };
      }
    }
  }

  return targets;
}

function App() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [targets, setTargets] = useState<SiteTargets>({});
  const [siteEnabled, setSiteEnabled] = useState<SiteEnabledMap>(
    createDefaultSiteEnabled,
  );
  const [storageLoaded, setStorageLoaded] = useState(false);
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const nextMessageId = useRef(0);

  useEffect(() => {
    let cancelled = false;

    browser.storage.local
      .get(SITE_ENABLED_STORAGE_KEY)
      .then((result) => {
        if (cancelled) return;
        setSiteEnabled(
          parseStoredSiteEnabled(result[SITE_ENABLED_STORAGE_KEY]),
        );
        setStorageLoaded(true);
      })
      .catch((err) => {
        console.error('Failed to load site switch states', err);
        if (!cancelled) setStorageLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!storageLoaded) return;
    browser.storage.local
      .set({ [SITE_ENABLED_STORAGE_KEY]: siteEnabled })
      .catch((err) => {
        console.error('Failed to save site switch states', err);
      });
  }, [siteEnabled, storageLoaded]);

  useEffect(() => {
    let cancelled = false;

    const refresh = async () => {
      try {
        const next = await findSiteTargets();
        if (!cancelled) setTargets(next);
      } catch (err) {
        console.error('Failed to query tabs', err);
        if (!cancelled) setTargets({});
      }
    };

    void refresh();

    const handleCreated = () => {
      void refresh();
    };
    const handleRemoved = () => {
      void refresh();
    };
    const handleUpdated = (
      _tabId: number,
      changeInfo: { url?: string },
    ) => {
      if (changeInfo.url) void refresh();
    };

    browser.tabs.onCreated.addListener(handleCreated);
    browser.tabs.onRemoved.addListener(handleRemoved);
    browser.tabs.onUpdated.addListener(handleUpdated);

    return () => {
      cancelled = true;
      browser.tabs.onCreated.removeListener(handleCreated);
      browser.tabs.onRemoved.removeListener(handleRemoved);
      browser.tabs.onUpdated.removeListener(handleUpdated);
    };
  }, []);

  const handleToggleSite = (site: Site) => {
    const enabling = !siteEnabled[site];
    setSiteEnabled((prev) => ({ ...prev, [site]: !prev[site] }));
    if (enabling) {
      browser.permissions
        .request({ origins: [SITE_ORIGINS[site]] })
        .catch((err) => {
          console.error(`Failed to request permission for ${site}`, err);
        });
    }
  };

  const handleOpenSite = async (site: Site) => {
    const target = targets[site];
    if (!target) return;

    try {
      await browser.tabs.update(target.tabId, { active: true });
      await browser.windows.update(target.windowId, { focused: true });
    } catch (err) {
      console.error(`Failed to switch to ${site}`, err);
    }
  };

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;

    el.style.height = 'auto';
    const borderHeight = el.offsetHeight - el.clientHeight;
    const maxHeight = 160;
    const nextHeight = Math.min(el.scrollHeight + borderHeight, maxHeight);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight + borderHeight > maxHeight ? 'auto' : 'hidden';
  }, [input]);

  const pushMessage = (text: string, kind: MessageItem['kind']) => {
    const item: MessageItem = { id: nextMessageId.current++, text, kind };
    setMessages((prev) => [...prev, item]);
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || sending) return;

    const activeTargets = ENABLED_SITES.flatMap((site) => {
      const target = targets[site];
      return target && siteEnabled[site]
        ? [{ site, tabId: target.tabId }]
        : [];
    });

    // No matching tab: the send button is not disabled, but clicking does nothing.
    if (activeTargets.length === 0) return;

    setSending(true);

    // Must run inside the click/submit user gesture handler chain.
    let permissionGranted = false;
    try {
      permissionGranted = await browser.permissions.request({
        origins: activeTargets.map(({ site }) => SITE_ORIGINS[site]),
      });
    } catch (err) {
      console.error('Failed to request host permissions', err);
    }

    if (!permissionGranted) {
      setSending(false);
      pushMessage(
        `未授予站点访问权限，未发送：${activeTargets
          .map(({ site }) => site)
          .join('、')}`,
        'error',
      );
      return;
    }

    setInput('');
    pushMessage(text, 'user');

    try {
      const results = await Promise.all(
        activeTargets.map(async ({ site, tabId }) => {
          try {
            await sendTextToTab(tabId, text);
            return { site, ok: true as const };
          } catch (err) {
            return {
              site,
              ok: false as const,
              error: err instanceof Error ? err.message : String(err),
            };
          }
        }),
      );

      setMessages((prev) => [
        ...prev,
        ...results.map<MessageItem>((result) => ({
          id: nextMessageId.current++,
          text: result.ok
            ? `${result.site}：已发送`
            : `${result.site}：发送失败（${result.error}）`,
          kind: result.ok ? 'success' : 'error',
        })),
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void sendMessage();
    }
  };

  return (
    <main className="sidebar">
      <section className="sidebar-body">
        <div className="site-buttons">
          {SITES.map((site) => (
            <div key={site} className="site-row">
              <button
                type="button"
                className="site-button"
                disabled={!targets[site]}
                onClick={() => handleOpenSite(site)}
              >
                {site}
              </button>
              <label
                className="switch"
                title={siteEnabled[site] ? '已开启发送' : '已关闭发送'}
              >
                <input
                  type="checkbox"
                  role="switch"
                  checked={siteEnabled[site]}
                  onChange={() => handleToggleSite(site)}
                  aria-label={`${site} 发送开关`}
                />
                <span className="switch-track" />
              </label>
            </div>
          ))}
        </div>
        <hr className="site-divider" />
        <ul className="message-list">
          {messages.map((msg) => (
            <li key={msg.id} className={`message message-${msg.kind}`}>
              {msg.text}
            </li>
          ))}
        </ul>
      </section>
      <form className="sidebar-footer" onSubmit={handleSubmit}>
        <textarea
          ref={inputRef}
          className="sidebar-input"
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder="输入消息..."
          aria-label="输入消息"
        />
        <button
          type="submit"
          className="send-button"
          disabled={!input.trim() || sending}
        >
          {sending ? '发送中...' : '发送'}
        </button>
      </form>
    </main>
  );
}

export default App;
