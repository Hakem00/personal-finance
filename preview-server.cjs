const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, 'preview');
const BASE_PATH = '/personal-finance';
const SPA_INDEX = path.join(ROOT, 'personal-finance', 'index.html');
const PORT = 8080;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

http.createServer((req, res) => {
  let pathname = '/';
  try {
    pathname = decodeURIComponent(
      new URL(req.url, 'http://localhost').pathname
    );
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  const filePath = path.resolve(ROOT, `.${pathname}`);

  if (
    filePath !== ROOT &&
    !filePath.startsWith(ROOT + path.sep)
  ) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let target = filePath;

  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    target = path.join(target, 'index.html');
  } else if (
    (!fs.existsSync(target) || !fs.statSync(target).isFile()) &&
    fs.existsSync(`${target}.html`) &&
    fs.statSync(`${target}.html`).isFile()
  ) {
    target = `${target}.html`;
  } else if (
    (!fs.existsSync(target) || !fs.statSync(target).isFile()) &&
    !path.extname(pathname) &&
    (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`)) &&
    fs.existsSync(SPA_INDEX)
  ) {
    target = SPA_INDEX;
  }

  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }

  const contentType =
    MIME_TYPES[path.extname(target).toLowerCase()] ||
    'application/octet-stream';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  });

  fs.createReadStream(target).pipe(res);
}).listen(PORT, () => {
  console.log(`Preview server: http://localhost:${PORT}/personal-finance/`);
  console.log('Press Ctrl+C to stop.');
});
