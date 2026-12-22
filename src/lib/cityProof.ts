export const MAX_PROOF_BYTES = 4 * 1024 * 1024;
export const PROOF_BUCKET = 'achievement-proofs';

// Only server-chosen extensions. Do not use a submitted filename as a storage path.
export function proofType(data: Uint8Array) {
  if (data.length < 16 || data.length > MAX_PROOF_BYTES) return null;
  function at(offset: number, bytes: number[]) {
    return bytes.every((b, i) => data[offset + i] === b);
  }
  if (at(0, [0xff, 0xd8, 0xff]) && at(data.length - 2, [0xff, 0xd9])) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (
    at(0, [137, 80, 78, 71, 13, 10, 26, 10]) &&
    at(12, [73, 72, 68, 82]) &&
    at(data.length - 8, [73, 69, 78, 68])
  ) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (at(0, [82, 73, 70, 70]) && at(8, [87, 69, 66, 80, 86, 80, 56])) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  if (at(0, [37, 80, 68, 70, 45]) && new TextDecoder().decode(data.slice(-1024)).trimEnd().endsWith('%%EOF')) {
    return { mime: 'application/pdf', ext: 'pdf' };
  }
  return null;
}

export function cityProofPath(owner: string, path: string) {
  const parts = path.split('/');
  return (
    parts.length === 3 &&
    parts[0] === owner &&
    parts[1] === 'city' &&
    /^[0-9a-f-]{36}\.(pdf|jpg|webp|png)$/.test(parts[2])
  );
}
