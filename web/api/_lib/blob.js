// Private Blob store helpers. Every object is private: reads go through these functions or
// short-lived signed URLs handed only to the signed-in owner.
import { get, put, del, list, issueSignedToken, presignUrl, BlobPreconditionFailedError } from '@vercel/blob';

export const KEY_RE = /^[a-z]+-[0-9A-Za-z_-]{1,40}$/;
export const reviewPath = (key) => `inbox/${key}/review.json`;

async function readTagged(pathname) {
  const r = await get(pathname, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return { data: null, etag: null };
  // get() answers with a weak tag (W/"..."); a conditional put wants the plain one.
  return { data: JSON.parse(await new Response(r.stream).text()), etag: r.blob.etag.replace(/^W\//, '') };
}
export const readJson = async (pathname) => (await readTagged(pathname)).data;

/** ifMatch: write only over that version. createOnly: fail if the file already exists. */
export function writeJson(pathname, data, ifMatch, { createOnly = false } = {}) {
  return put(pathname, JSON.stringify(data), {
    access: 'private', allowOverwrite: !createOnly, addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60,
    ...(ifMatch ? { ifMatch } : {}),
  });
}

/**
 * Read-change-write that never loses someone else's write (the phone, the PC sync and a
 * second tab can all change the same file): the write only lands if nobody wrote in between,
 * otherwise it starts over from the fresh copy. fn returns the new data, or null to skip writing.
 */
export async function mutate(pathname, fn) {
  for (let i = 0; ; i++) {
    const { data, etag } = await readTagged(pathname);
    const next = await fn(data);
    if (!next) return data;
    try {
      await writeJson(pathname, next, etag);
      return next;
    } catch (e) {
      if (!(e instanceof BlobPreconditionFailedError) || i >= 4) throw e;
    }
  }
}

export async function listAll(prefix) {
  const out = [];
  let cursor;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    out.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out;
}

export { del };

/** One-hour read links for the given private pathnames. */
export async function readLinks(pathnames) {
  if (!pathnames.length) return {};
  const token = await issueSignedToken({ pathname: '*', operations: ['get'], validUntil: Date.now() + 3600_000 });
  const pairs = await Promise.all(pathnames.map(async (p) => [p, (await presignUrl(token, { operation: 'get', pathname: p, access: 'private' })).presignedUrl]));
  return Object.fromEntries(pairs);
}
