import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length < 10) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Secure Google Drive Student Photo Proxy (strictly allowlisted by Drive File ID — prevents CORS/Referer/iframe failures)
  app.get('/api/photo-proxy', async (req, res) => {
    try {
      const rawId = String(req.query.id || '').trim();
      if (!/^[a-zA-Z0-9_-]{10,120}$/.test(rawId)) {
        res.status(400).send('Invalid file id');
        return;
      }

      const candidateUrls = [
        `https://lh3.googleusercontent.com/d/${rawId}=w800`,
        `https://drive.google.com/thumbnail?id=${rawId}&sz=w800`,
        `https://lh3.googleusercontent.com/d/${rawId}`,
        `https://drive.google.com/uc?export=view&id=${rawId}`,
      ];

      for (const targetUrl of candidateUrls) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 8000);
          const upstream = await fetch(targetUrl, {
            method: 'GET',
            redirect: 'follow',
            signal: controller.signal,
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; Super100Library/1.0)',
              'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            },
          });
          clearTimeout(timeoutId);

          if (!upstream.ok) continue;
          const contentType = String(upstream.headers.get('content-type') || '').toLowerCase();
          if (!contentType.startsWith('image/')) continue;

          const arrayBuf = await upstream.arrayBuffer();
          if (!arrayBuf || arrayBuf.byteLength < 100) continue;

          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
          res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
          res.status(200).send(Buffer.from(arrayBuf));
          return;
        } catch {
          // Try next candidate URL
        }
      }

      res.status(404).send('Image unavailable');
    } catch {
      res.status(502).send('Proxy error');
    }
  });

  app.post('/api/ai/chat', async (req, res) => {
    try {
      const { role, userMessage, history, systemInstruction, analysisMode } = req.body || {};

      if (!role || String(role).toUpperCase() === 'USER') {
        res.status(403).json({
          error: 'Workspace AI is restricted strictly to library management (Admin, Owner, Master).',
        });
        return;
      }

      if (!userMessage || typeof userMessage !== 'string') {
        res.status(400).json({ error: 'userMessage is required.' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI service key is not configured on the server.',
          fallback: true,
        });
        return;
      }

      const safeHistory = Array.isArray(history)
        ? history
            .filter((h: any) => h && (h.role === 'user' || h.role === 'model') && typeof h.text === 'string')
            .slice(-12)
            .map((h: any) => ({
              role: h.role === 'user' ? 'user' : 'model',
              parts: [{ text: h.text }],
            }))
        : [];

      const thinkingLevel = String(analysisMode || '').toUpperCase() === 'DEEP'
        ? ThinkingLevel.MEDIUM
        : ThinkingLevel.LOW;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          ...safeHistory,
          { role: 'user', parts: [{ text: userMessage }] },
        ],
        config: {
          systemInstruction: typeof systemInstruction === 'string' ? systemInstruction : undefined,
          thinkingConfig: { thinkingLevel },
        },
      });

      const text = response.text || '';
      res.json({ text });
    } catch (err: any) {
      console.error('Server /api/ai/chat error:', err?.message || err);
      res.status(err?.status || 500).json({
        error: err?.message || 'Failed to generate AI response.',
        fallback: true,
      });
    }
  });

  app.post('/api/ai/extract-receipt', async (req, res) => {
    try {
      const { cleanBase64, mimeType, prompt } = req.body || {};
      if (!cleanBase64 || !prompt) {
        res.status(400).json({ error: 'Image data and prompt are required.' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({ error: 'AI service key is not configured on the server.' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                data: cleanBase64,
                mimeType: mimeType || 'image/jpeg',
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({ text: response.text || '' });
    } catch (err: any) {
      console.error('Server /api/ai/extract-receipt error:', err?.message || err);
      res.status(err?.status || 500).json({
        error: err?.message || 'Failed to extract receipt details.',
      });
    }
  });

  if (!isProd) {
    // Clear any previously installed dev PWA service worker so stale cached Vite dep hashes never cause duplicate React instances
    app.get(['/dev-sw.js', '/sw.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(`
        self.addEventListener('install', () => self.skipWaiting());
        self.addEventListener('activate', (event) => {
          event.waitUntil((async () => {
            try {
              const keys = await caches.keys();
              await Promise.all(keys.map((k) => caches.delete(k)));
            } catch {}
            try {
              await self.registration.unregister();
            } catch {}
            try {
              const clients = await self.clients.matchAll({ type: 'window' });
              clients.forEach((client) => {
                if (client.url && 'navigate' in client) client.navigate(client.url);
              });
            } catch {}
          })());
        });
      `);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Super 100 server running on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
