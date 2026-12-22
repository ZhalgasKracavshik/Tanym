import { createClient } from '@/lib/supabase/server';
import { CitySubmissionSchema } from '@/lib/security/schemas';
import { MAX_PROOF_BYTES, PROOF_BUCKET, proofType } from '@/lib/cityProof';
import { almatyDateIso } from '@/lib/date';

const limit = MAX_PROOF_BYTES + 32 * 1024;

function fail(error: string, status = 400) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return fail('unauthorized', 401);
  const profile = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile.error) return fail('failed', 503);
  if (profile.data?.role !== 'student') return fail('unauthorized', 403);

  if (!request.headers.get('content-type')?.startsWith('multipart/form-data')) return fail('invalid');
  if (Number(request.headers.get('content-length')) > limit) return fail('too_large', 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail('invalid');
  }
  // Reject ambiguous duplicate fields as well as any additional keys.
  for (const name of form.keys()) if (form.getAll(name).length !== 1) return fail('invalid');
  const file = form.get('file');
  form.delete('file');
  const result = CitySubmissionSchema.safeParse(Object.fromEntries(form));
  if (!result.success || result.data.happened_on > almatyDateIso()) return fail('invalid');
  const fields = result.data;
  if (!file && !fields.proof_url) return fail('invalid');

  let path: string | null = null;
  const bucket = db.storage.from(PROOF_BUCKET);
  if (file !== null) {
    if (typeof file === 'string' || !file.size) return fail('invalid_file');
    if (file.size > MAX_PROOF_BYTES) return fail('too_large', 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const format = proofType(bytes);
    if (!format || format.mime !== file.type) return fail('invalid_file');
    path = user.id + '/city/' + crypto.randomUUID() + '.' + format.ext;
    const { error } = await bucket.upload(path, bytes, {
      contentType: format.mime,
      upsert: false,
      cacheControl: '0',
    });
    if (error) return fail('failed', 503);
  }

  const { error } = await db.from('portfolio_achievements').insert({
    ...fields,
    student_id: user.id,
    proof_path: path,
    organizer: fields.organizer || null,
  });
  if (error) {
    // RLS only permits deletion of the owner's unlinked uploads. A lost API
    // response after commit must never delete a submitted proof.
    if (path) await bucket.remove([path]);
    if (error.code === '23505') return fail('duplicate', 409);
    if (error.code === 'P0001' && error.message === 'city_pending_limit') return fail('limit', 429);
    if (error.code === '23514') return fail('invalid');
    return fail('failed', 503);
  }
  return Response.json({ ok: true }, { status: 201 });
}
