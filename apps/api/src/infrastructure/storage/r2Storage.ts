export async function uploadObject(
  bucket: R2Bucket,
  params: {
    key: string;
    body: Uint8Array | ArrayBuffer;
    contentType: string;
    cacheControl?: string;
  }
): Promise<void> {
  await bucket.put(params.key, params.body, {
    httpMetadata: {
      contentType: params.contentType,
      cacheControl: params.cacheControl ?? 'public, max-age=31536000, immutable',
    },
  });
}

export async function getObject(bucket: R2Bucket, key: string): Promise<R2ObjectBody | null> {
  return bucket.get(key);
}

export async function deleteObject(bucket: R2Bucket, key: string): Promise<void> {
  await bucket.delete(key);
}

/**
 * Clones an immutable preview snapshot from R2 into a contest-scoped key.
 * Returns null if the source object is missing or empty so callers can handle cleanly.
 */
export async function cloneSnapshotObject(
  bucket: R2Bucket,
  sourceKey: string,
  contestId: string,
  side: 'front' | 'back'
): Promise<string | null> {
  const sourceObj = await getObject(bucket, sourceKey);
  if (!sourceObj) return null;
  const body = await sourceObj.arrayBuffer();
  if (body.byteLength === 0) return null;
  const ext = sourceKey.endsWith('.png') ? 'png' : 'webp';
  const frozenKey = `contests/${contestId}/frozen-${crypto.randomUUID()}-${side}.${ext}`;
  await uploadObject(bucket, {
    key: frozenKey,
    body,
    contentType: sourceObj.httpMetadata?.contentType ?? (ext === 'png' ? 'image/png' : 'image/webp'),
  });
  return frozenKey;
}

export function buildMediaUrl(
  storageKey: string | null | undefined,
  publicApiUrl = ''
): string | null {
  if (!storageKey) return null;
  if (storageKey.startsWith('procedural://')) return null;
  const encodedKey = storageKey
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const prefix = publicApiUrl ? publicApiUrl.replace(/\/$/, '') : '';
  return `${prefix}/api/v1/media/${encodedKey}`;
}
