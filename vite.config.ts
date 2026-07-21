import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { sendInvoiceSmtp } from './api/_smtp.js';

/** Local /api/send-invoice — same handler as Vercel (no separate npm run server). */
function invoiceApiPlugin(): Plugin {
  return {
    name: 'invoice-smtp-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0] || '';
        if (url !== '/api/send-invoice' && url !== '/api/send-invoice/') {
          next();
          return;
        }

        const sendJson = (status: number, body: unknown) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        if (req.method === 'GET') {
          sendJson(200, {
            ok: true,
            acceptsSettingsSmtp: true,
            hint: 'POST with from + smtpPass + to + csv',
          });
          return;
        }

        if (req.method !== 'POST') {
          sendJson(405, { ok: false, error: 'Method not allowed' });
          return;
        }

        const chunks: Buffer[] = [];
        req.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
        req.on('end', () => {
          void (async () => {
            try {
              const raw = Buffer.concat(chunks).toString('utf8');
              const body = raw ? JSON.parse(raw) : {};
              const result = await sendInvoiceSmtp(body);
              if (!result.ok) {
                sendJson(result.status || 500, { ok: false, error: result.error });
                return;
              }
              sendJson(200, {
                ok: true,
                messageId: result.messageId,
                via: result.via,
              });
            } catch (err) {
              const message = err instanceof Error ? err.message : 'Failed to send email';
              sendJson(500, { ok: false, error: message });
            }
          })();
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), invoiceApiPlugin()],
  server: {
    port: 5174,
  },
});
