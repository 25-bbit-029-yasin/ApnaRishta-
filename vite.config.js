import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Runs the files in /api during `npm run dev` / `npm run preview`,
// the same way Vercel runs them after deployment.
function localApi(mode) {
  const root = process.cwd();
  Object.assign(process.env, loadEnv(mode, root, ''));
  const mount = (server, load) => {
    server.middlewares.use('/api', async (req, res) => {
      res.status = (code) => { res.statusCode = code; return res; };
      res.json = (body) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
      try {
        const name = req.url.split('?')[0].replace(/^\/|\/$/g, '');
        const file = path.join(root, 'api', `${name}.js`);
        if (!/^[a-z0-9-]+$/i.test(name) || !fs.existsSync(file)) return res.status(404).json({ error: 'Not found' });
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 15 * 1024 * 1024) return res.status(413).json({ error: 'Request too large' });
          chunks.push(chunk);
        }
        try { req.body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { req.body = {}; }
        const module = await load(file);
        await module.default(req, res);
      } catch (err) {
        console.error('[api]', err);
        if (!res.writableEnded) res.status(500).json({ error: 'Server error: see the terminal.' });
      }
    });
  };
  return {
    name: 'local-api',
    configureServer: (server) => mount(server, (file) => server.ssrLoadModule(file)),
    configurePreviewServer: (server) => mount(server, (file) => import(pathToFileURL(file).href)),
  };
}

export default defineConfig(({ mode }) => ({ plugins: [react(), localApi(mode)] }));
