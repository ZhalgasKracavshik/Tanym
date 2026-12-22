import { createClient } from '@/lib/supabase/server';
import { MAX_PROOF_BYTES, PROOF_BUCKET, cityProofPath, proofType } from '@/lib/cityProof';

function missing() {
  return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(_request: Request, { params }: RouteContext<'/api/city/proof/[id]'>) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return missing();
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return missing();
  const { data: profile } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (!profile || !['student', 'admin'].includes(profile.role)) return missing();

  // The database and the private bucket independently require owner or admin with MFA.
  const { data: record } = await db
    .from('portfolio_achievements')
    .select('student_id,proof_path')
    .eq('id', id)
    .maybeSingle();
  if (!record?.proof_path || (profile.role !== 'admin' && record.student_id !== user.id)) return missing();
  const path = record.proof_path;
  if (!cityProofPath(record.student_id, path)) return missing();
  const { data: blob } = await db.storage.from(PROOF_BUCKET).download(path);
  if (!blob || blob.size > MAX_PROOF_BYTES) return missing();
  const body = await blob.arrayBuffer();
  const format = proofType(new Uint8Array(body));
  if (!format || !path.endsWith('.' + format.ext)) return missing();
  const mode = format.ext === 'pdf' ? 'attachment' : 'inline';
  return new Response(body, {
    headers: {
      'Content-Type': format.mime,
      'Content-Disposition': mode + '; filename="achievement.' + format.ext + '"',
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
