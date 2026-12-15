const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile } = require('child_process');

const PORT = Number(process.env.PORT) || 3456;
const HOST = process.env.HOST || '127.0.0.1';
const ROOT_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
};

const PUBLIC_FILES = new Set([
  'index.html',
  'styles.css',
  'app.js',
  'engine.js',
  'avatars.js',
]);

const ALLOWED_VOICES = new Set([
  'en-US-AvaNeural',
  'en-US-AndrewNeural',
  'en-GB-SoniaNeural',
  'en-IN-NeerjaNeural',
  'en-IN-PrabhatNeural',
]);

const DEFAULT_VOICE = 'en-US-AvaNeural';
const MAX_TTS_TEXT_CHARS = 2000;
const MAX_BODY_BYTES = 64 * 1024;

function sendJson(res, statusCode, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(message);
}

function resolveSafePath(requestUrl) {
  let pathname = '/';
  try {
    const parsed = new URL(requestUrl, `http://127.0.0.1:${PORT}`);
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }

  if (pathname === '/') {
    pathname = '/index.html';
  }

  const relativePath = pathname.replace(/^\/+/, '');
  const resolved = path.resolve(ROOT_DIR, relativePath);

  if (resolved !== ROOT_DIR && !resolved.startsWith(ROOT_DIR + path.sep)) {
    return null;
  }

  const relFromRoot = path.relative(ROOT_DIR, resolved);
  if (!PUBLIC_FILES.has(relFromRoot)) {
    return { notFound: true };
  }

  return { filePath: resolved };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });

    req.on('error', (err) => {
      reject(Object.assign(err, { statusCode: 400 }));
    });
  });
}

function formatEdgeRate(rawRate) {
  const num = Number(rawRate);
  const clamped = Number.isFinite(num) ? Math.min(1.25, Math.max(0.75, num)) : 1.0;
  const pct = Math.round((clamped - 1.0) * 100);
  return pct >= 0 ? `+${pct}%` : `${pct}%`;
}

function synthesizeWithEdgeTts(text, voice, rateFlag) {
  const tmpName = `stimuler-tts-${crypto.randomUUID()}.mp3`;
  const tmpPath = path.join(os.tmpdir(), tmpName);

  return new Promise((resolve, reject) => {
    const args = [
      '-m',
      'edge_tts',
      '--voice',
      voice,
      `--rate=${rateFlag}`,
      '--text',
      text,
      '--write-media',
      tmpPath,
    ];

    execFile('python3', args, { timeout: 25000 }, (err, _stdout, stderr) => {
      if (err) {
        fs.unlink(tmpPath, () => {});
        reject(new Error(stderr ? stderr.trim() : err.message));
        return;
      }

      fs.readFile(tmpPath, (readErr, data) => {
        fs.unlink(tmpPath, () => {});
        if (readErr) {
          reject(readErr);
          return;
        }
        if (!data || data.length === 0) {
          reject(new Error('edge-tts produced an empty audio file'));
          return;
        }
        resolve(data);
      });
    });
  });
}

async function handleTtsPost(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, err.statusCode || 400, { error: err.message });
    return;
  }

  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  if (!rawText) {
    sendJson(res, 400, { error: 'Missing required non-empty "text" field.' });
    return;
  }

  const text = rawText.slice(0, MAX_TTS_TEXT_CHARS);
  const requestedVoice = typeof body.voice === 'string' && body.voice.trim()
    ? body.voice.trim()
    : DEFAULT_VOICE;

  if (!ALLOWED_VOICES.has(requestedVoice)) {
    sendJson(res, 400, {
      error: `Unsupported voice "${requestedVoice}". Allowed: ${Array.from(ALLOWED_VOICES).join(', ')}`,
    });
    return;
  }

  const rateFlag = formatEdgeRate(body.rate);

  try {
    const mp3Buffer = await synthesizeWithEdgeTts(text, requestedVoice, rateFlag);
    res.writeHead(200, {
      'Content-Type': 'audio/mpeg',
      'Content-Length': mp3Buffer.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });
    res.end(mp3Buffer);
  } catch (err) {
    sendJson(res, 502, {
      error: 'Neural TTS generation failed.',
      detail: err.message,
    });
  }
}

const server = http.createServer((req, res) => {
  let pathname = '/';
  try {
    const parsed = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    pathname = parsed.pathname;
  } catch {
    sendError(res, 400, 'Bad Request');
    return;
  }

  if (pathname === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      tts: 'edge-tts',
      voices: Array.from(ALLOWED_VOICES),
    });
    return;
  }

  if (pathname === '/api/tts' && req.method === 'POST') {
    handleTtsPost(req, res);
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendError(res, 405, 'Method Not Allowed');
    return;
  }

  const resolved = resolveSafePath(req.url || '/');
  if (!resolved) {
    sendError(res, 403, 'Forbidden');
    return;
  }
  if (resolved.notFound) {
    sendError(res, 404, 'Not Found');
    return;
  }

  const ext = path.extname(resolved.filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(resolved.filePath, (err, data) => {
    if (err) {
      sendError(res, err.code === 'ENOENT' ? 404 : 500, err.code === 'ENOENT' ? 'Not Found' : 'Internal Server Error');
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': data.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(data);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Stimuler Studio running at http://${HOST}:${PORT}`);
  console.log(`Open http://localhost:${PORT} in Chrome/Edge/Safari (Ctrl+C to stop)`);
});
