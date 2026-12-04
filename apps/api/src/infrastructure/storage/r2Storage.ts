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
