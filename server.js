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
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
};

const PUBLIC_FILES = new Set([
  'index.html',
  'styles.css',
  'config.js',
  'home.js',
  'onboarding.js',
  'app.js',
  'engine.js',
  'avatars.js',
  'plan.js',
  'wordbank.js',
  'call.js',
  'writing.js',
  'reading.js',
  'exam.js',
  'phone.html',
  'privacy.html',
  'terms.html',
  'manifest.webmanifest',
  'sw.js',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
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

function sendHtml(res, statusCode, html, headOnly) {
  const body = Buffer.from(html, 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': body.length,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  res.end(headOnly ? undefined : body);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function legalPage(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Verbo AI</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px 16px; line-height: 1.6; }
    main { max-width: 720px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; }
    h1 { margin-top: 0; font-size: 24px; }
    h2 { font-size: 17px; margin-top: 22px; }
    a { color: #0f766e; }
  </style>
</head>
<body>
  <main>
    <p><a href="/">← Back to Verbo AI</a></p>
    <h1>${title}</h1>
    ${bodyHtml}
  </main>
</body>
</html>`;
}

function privacyHtml() {
  const email = escapeHtml((process.env.SUPPORT_EMAIL || 'ss672972@gmail.com').trim() || 'ss672972@gmail.com');
  return legalPage(
    'Privacy Policy',
    `
        <p><strong>Effective Date:</strong> December 9, 2026</p>
        <p>Verbo AI is operated by Sachin Sharma (Jaipur, India). This Privacy Policy explains how we handle your voice recordings, practice history, and account data.</p>
        <h2>1. Voice &amp; Speech Processing</h2>
        <p>When you record speech in 60s Check, Speak Roleplay, or Accent Lab, audio is sent over encrypted HTTPS to our backend solely to transcribe and evaluate your speaking clarity, pacing, and grammar. Audio clips are processed ephemerally and are not retained on our server after evaluation.</p>
        <h2>2. Account &amp; Progress Data</h2>
        <p>If you use the app without signing in, your practice history and partner memory stay saved privately on your device. If you sign in with Google, Apple, or Email, your practice scores and memory notes sync securely to your cloud profile.</p>
        <h2>3. Subscriptions &amp; Billing</h2>
        <p>Mobile subscriptions are processed securely by Google Play Billing or the Apple App Store. We never receive or store your credit card details.</p>
        <h2>4. Account &amp; Data Deletion</h2>
        <p>You can reset local data or permanently delete your cloud account and synced history anytime inside <strong>Settings → Delete Account</strong>, or by emailing <a href="mailto:${email}">${email}</a>.</p>
        `,
  );
}

function termsHtml() {
  const email = escapeHtml((process.env.SUPPORT_EMAIL || 'ss672972@gmail.com').trim() || 'ss672972@gmail.com');
  return legalPage(
    'Terms of Use',
    `
        <p><strong>Effective Date:</strong> December 9, 2026</p>
        <h2>1. Service Description</h2>
        <p>Verbo AI provides automated English speaking, listening, and pronunciation coaching tools for educational practice.</p>
        <h2>2. Subscriptions &amp; Auto-Renewal</h2>
        <p>Verbo AI Pro subscriptions (Monthly or Annual) renew automatically unless canceled at least 24 hours before the end of the current billing period through your Google Play or Apple App Store account settings.</p>
        <h2>3. Acceptable Use</h2>
        <p>You agree not to abuse, scrape, or automate requests against our AI coaching endpoints. Daily fair-use limits apply to protect service reliability.</p>
        <h2>4. Contact</h2>
        <p>For billing or support questions, contact <a href="mailto:${email}">${email}</a>.</p>
        `,
  );
}

function phonePreviewHtml(requestUrl) {
  let fresh = false;
  try {
    fresh = new URL(requestUrl, `http://127.0.0.1:${PORT}`).searchParams.get('fresh') === '1';
  } catch {
    fresh = false;
  }
  const iframeSrc = fresh ? '/?fresh=1' : '/';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verbo AI — Phone Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: #0f172a;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 12px;
      gap: 10px;
    }
    .preview-bar {
      width: min(390px, 100%);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 13px;
      color: #cbd5e1;
    }
    .preview-actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .preview-bar a,
    .preview-bar button {
      color: #93c5fd;
      text-decoration: none;
      font-weight: 600;
      font-size: 12px;
      padding: 4px 10px;
      border: 1px solid #334155;
      border-radius: 999px;
      background: #1e293b;
      cursor: pointer;
    }
    .phone-frame {
      width: 390px;
      height: min(844px, calc(100vh - 64px));
      border-radius: 34px;
      border: 8px solid #1e293b;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      overflow: hidden;
      background: #f6f5f1;
    }
    iframe {
      width: 100%;
      height: 100%;
      border: none;
      display: block;
    }
  </style>
</head>
<body>
  <div class="preview-bar">
    <span>📱 Verbo AI (390px)</span>
    <div class="preview-actions">
      <button id="freshResetBtn" type="button" title="Reset storage to preview Day-0 first download">↻ Fresh Install</button>
      <a href="/">Desktop View</a>
    </div>
  </div>
  <main class="phone-frame">
    <h1 class="visually-hidden">Verbo AI phone preview</h1>
    <iframe id="phoneFrame" title="Verbo AI Mobile View" allow="microphone"></iframe>
  </main>
  <script>
    (function () {
      const hashStr = String(window.location.hash || '').replace(/^#/, '');
      const hashParams = new URLSearchParams(hashStr);
      const searchParams = new URLSearchParams(window.location.search || '');
      const errDesc = hashParams.get('error_description') || searchParams.get('error_description');
      if (errDesc) {
        const barSpan = document.querySelector('.preview-bar span');
        if (barSpan) barSpan.textContent = 'Sign-in notice: ' + errDesc;
        history.replaceState(null, '', window.location.pathname + window.location.search);
      } else if (hashParams.get('access_token')) {
        const tok = hashParams.get('access_token');
        try { localStorage.setItem('ss_supabase_token_v1', tok); } catch {}
        history.replaceState(null, '', window.location.pathname);
      }
      const frame = document.getElementById('phoneFrame');
      frame.src = hashParams.get('access_token') ? '/' : '${iframeSrc}';
      document.getElementById('freshResetBtn').addEventListener('click', () => {
        frame.src = '/?fresh=1';
      });
    })();
  </script>
</body>
</html>`;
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

function handleHealthGet(req, res) {
  sendJson(res, 200, {
    ok: true,
    tts: 'edge-tts',
    voices: Array.from(ALLOWED_VOICES),
  });
}

const API_ROUTES = {
  '/api/health': { GET: handleHealthGet },
  '/api/tts': { POST: handleTtsPost },
};

const server = http.createServer((req, res) => {
  let pathname = '/';
  try {
    const parsed = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    pathname = parsed.pathname;
  } catch {
    sendError(res, 400, 'Bad Request');
    return;
  }

  const routeHandlers = API_ROUTES[pathname];
  const routeHandler = routeHandlers && routeHandlers[req.method];
  if (routeHandler) {
    routeHandler(req, res);
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendError(res, 405, 'Method Not Allowed');
    return;
  }

  const headOnly = req.method === 'HEAD';
  if (pathname === '/privacy') {
    sendHtml(res, 200, privacyHtml(), headOnly);
    return;
  }
  if (pathname === '/terms') {
    sendHtml(res, 200, termsHtml(), headOnly);
    return;
  }
  if (pathname === '/phone') {
    sendHtml(res, 200, phonePreviewHtml(req.url || '/'), headOnly);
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
