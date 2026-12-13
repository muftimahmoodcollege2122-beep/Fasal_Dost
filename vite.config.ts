import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function resolveBuildId(): string {
  const sha = process.env.GITHUB_SHA?.trim().slice(0, 12);
  const explicit = process.env.BUILD_ID?.trim();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return explicit || sha || `fd-${stamp}`;
}

function fasaldostWebCdnPlugin(buildId: string): Plugin {
  return {
    name: 'fasaldost-web-cdn-delivery',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      if (!fs.existsSync(distDir)) return;

      const versionPayload = {
        version: buildId,
        builtAt: new Date().toISOString(),
        channel: 'web-cdn',
        cdnBaseUrl: process.env.VITE_CDN_BASE_URL || '/',
      };
      fs.writeFileSync(
        path.join(distDir, 'version.json'),
        JSON.stringify(versionPayload, null, 2)
      );

      const swPath = path.join(distDir, 'sw.js');
      if (fs.existsSync(swPath)) {
        const swContent = fs.readFileSync(swPath, 'utf8');
        fs.writeFileSync(swPath, swContent.replace(/__BUILD_ID__/g, buildId));
      }
    },
  };
}

const buildId = resolveBuildId();

// https://vitejs.dev/config/
export default defineConfig({
  base: process.env.VITE_CDN_BASE_URL || '/',
  define: {
    __APP_BUILD__: JSON.stringify(buildId),
  },
  plugins: [react(), tailwindcss(), fasaldostWebCdnPlugin(buildId)],
  resolve: {
    extensions: ['.tsx', '.ts', '.jsx', '.js', '.json'],
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
});
