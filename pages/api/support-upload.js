import { put } from '@vercel/blob';
import { checkRateLimit } from '../../lib/redis';

export const config = {
  api: {
    bodyParser: false,
  },
};

function buffer(readable) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    readable.on('data', (chunk) => chunks.push(chunk));
    readable.on('end', () => resolve(Buffer.concat(chunks)));
    readable.on('error', reject);
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  try {
    const fwd = req.headers['x-forwarded-for'];
    const ip = fwd ? fwd.split(',')[0].trim() : (req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown');
    const rl = await checkRateLimit(ip, 'support-upload', 10).catch(() => ({ allowed: true }));
    if (rl.blocked) return res.status(403).json({ error: 'Access denied.' });
    if (!rl.allowed) return res.status(429).json({ error: 'Too many uploads. Please wait a minute.' });

    const filename = req.headers['x-filename'] || `upload-${Date.now()}.jpg`;
    const contentType = req.headers['content-type'] || 'image/jpeg';
    // Public endpoint: only real images, so it cannot host HTML/JS/executables
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic'];
    if (!allowed.includes(String(contentType).split(';')[0].trim().toLowerCase())) {
      return res.status(400).json({ error: 'Only image uploads are allowed.' });
    }
    const fileBuffer = await buffer(req);

    if (fileBuffer.length > 8 * 1024 * 1024) {
      return res.status(400).json({ error: 'File too large. Max 8MB.' });
    }

    const rawToken = process.env.BLOB_READ_WRITE_TOKEN;
    if (!rawToken) {
      return res.status(500).json({ error: 'BLOB_READ_WRITE_TOKEN is not set in environment variables.' });
    }
    const token = rawToken.trim().replace(/[\r\n\t]/g, '');

    const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '');

    const blob = await put(`support/${Date.now()}-${safeFilename || 'photo.jpg'}`, fileBuffer, {
      access: 'public',
      contentType,
      addRandomSuffix: true,
      token,
    });

    res.json({ url: blob.url });
  } catch (err) {
    console.error('support upload error', err);
    res.status(500).json({ error: err.message });
  }
}
