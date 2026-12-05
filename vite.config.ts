import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * The page may load and talk to nothing but the place it was served from. Styles written in
 * the page are allowed because the sample page in the Window brings its own; scripts are not.
 * (A policy in the page cannot say who may frame it: that is for the server that hosts it.)
 */
const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "font-src 'self'",
  "worker-src 'self' blob:",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** What the enterprise profile changes in the built site. See src/profile.ts. */
const enterprise = (): Plugin => {
  let out = 'dist';
  return {
    name: 'questworld-enterprise',
    apply: 'build',
    configResolved(config) {
      out = config.build.outDir;
    },
    transformIndexHtml(html) {
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />`);
    },
    closeBundle() {
      // The generated voice is not shipped at all, so it cannot be played or passed on.
      rmSync(join(out, 'assets', 'voice'), { recursive: true, force: true });
    },
  };
};

// Relative base keeps the static build portable (any sub-path, any static host).
export default defineConfig(({ mode }) => {
  const profile = process.env.VITE_PROFILE ?? (mode === 'enterprise' ? 'enterprise' : '');
  return {
    base: './',
    server: { host: true, port: 5173 },
    preview: { host: true, port: 4173 },
    build: { target: 'es2022', chunkSizeWarningLimit: 900 },
    plugins: profile === 'enterprise' ? [enterprise()] : [],
  };
});
