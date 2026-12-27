import { defineConfig } from 'wxt';

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  browser: 'firefox',
  manifestVersion: 3,
  manifest: {
    name: 'Multi AI Chat Tab',
    short_name: 'MAICT',
    permissions: ['tabs', 'scripting', 'storage'],
    host_permissions: [
      '*://www.qianwen.com/*',
      '*://chat.deepseek.com/*',
      '*://gemini.google.com/*',
      '*://chatgpt.com/*',
    ],
    // Firefox MV3 does not automatically grant newly added host permissions
    // after an extension update/reload. Declaring them as optional as well
    // allows requesting them from a user gesture (send click / switch toggle).
    optional_host_permissions: [
      '*://www.qianwen.com/*',
      '*://chat.deepseek.com/*',
      '*://gemini.google.com/*',
      '*://chatgpt.com/*',
    ],
    browser_specific_settings: {
      gecko: {
        id: 'multi-chat-tab@example.com',
        data_collection_permissions: {
          required: ['none'],
        },
      },
    },
  },
});
