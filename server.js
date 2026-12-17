// server.js
// Servidor estático minimalista para desarrollo local.
// Uso: node server.js [puerto]
//
// No requiere dependencias: usa sólo los módulos nativos de Node.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PUERTO = Number(process.argv[2] || process.env.PORT || 8080);

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'text/javascript; charset=utf-8',
  '.mjs':  'text/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.webp': 'image/webp',
  '.woff2':'font/woff2',
  '.txt':  'text/plain; charset=utf-8',
  '.sql':  'text/plain; charset=utf-8',
  '.md':   'text/markdown; charset=utf-8',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    let ruta = decodeURIComponent(url.pathname);
    if (ruta === '/') ruta = '/index.html';

    // Evita path traversal fuera de RAIZ
    const destino = join(RAIZ, normalize(ruta).replace(/^(\.\.[/\\])+/, ''));
    if (!destino.startsWith(RAIZ)) {
      res.writeHead(403).end('403 Prohibido');
      return;
    }

    const info = await stat(destino).catch(() => null);
    if (!info || !info.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>404</h1><p>No encontrado: ' + ruta + '</p>');
      return;
    }

    const contenido = await readFile(destino);
    const ext = extname(destino).toLowerCase();
    res.writeHead(200, {
      'Content-Type': TIPOS[ext] || 'application/octet-stream',
      // `no-store` evita que el navegador cachee los módulos ES: durante el
      // desarrollo es lo que se quiere (los cambios se ven al recargar).
      'Cache-Control': 'no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
    });
    res.end(contenido);
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('500 Error interno: ' + e.message);
  }
});

server.listen(PUERTO, () => {
  console.log(`IAFE Cobranza → http://localhost:${PUERTO}`);
});
