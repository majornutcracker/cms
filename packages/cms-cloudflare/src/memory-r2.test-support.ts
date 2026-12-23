/** An R2 bucket in memory, with what the adapter uses: put, get and delete. */
export function memoryR2() {
  const objects = new Map<
    string,
    { bytes: Uint8Array; contentType?: string }
  >();
  const bucket = {
    put: async (
      key: string,
      bytes: Uint8Array,
      options?: { httpMetadata?: { contentType?: string } },
    ) => {
      objects.set(key, {
        bytes: bytes.slice(),
        contentType: options?.httpMetadata?.contentType,
      });
    },
    get: async (key: string) => {
      const object = objects.get(key);
      if (!object) return null;
      const response = new Response(object.bytes);
      return {
        body: response.body,
        arrayBuffer: () => response.arrayBuffer(),
      };
    },
    delete: async (keys: string | string[]) => {
      for (const key of [keys].flat()) objects.delete(key);
    },
  } as unknown as R2Bucket;
  return { bucket, objects };
}
