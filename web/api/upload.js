// Upload permission for the browser: the file goes straight from the phone to the private
// Blob store (no 4.5 MB function limit). Only the owner (Naver login or a linked device), only photos and videos, 2 GB max.
import { handleUpload } from '@vercel/blob/client';
import { safeSession, json, sameOrigin, readBody } from './_lib/http.js';
import { linked } from './_lib/device.js';

const PATH = /^inbox\/[a-z]+-[0-9A-Za-z_-]{1,40}\/(files|thumbs)\/[^/]{1,140}$/;

export default async function handler(req, res) {
  if (req.method !== 'POST' || !sameOrigin(req)) return json(res, 405, { error: 'method' });
  try {
    const body = await readBody(req);
    const out = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!safeSession(req) && !(await linked(req))) throw new Error('login');
        if (!PATH.test(pathname)) throw new Error('path');
        return {
          allowedContentTypes: ['image/*', 'video/*'],
          maximumSizeInBytes: 2 * 1024 ** 3,
          addRandomSuffix: true,
          validUntil: Date.now() + 60 * 60_000,
        };
      },
    });
    return json(res, 200, out);
  } catch (e) {
    return json(res, e.message === 'login' ? 401 : 400, { error: e.message });
  }
}
