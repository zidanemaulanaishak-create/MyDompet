import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return json({ ok: true });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return json({ error: 'Supabase environment is not configured' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: authError,
  } = await caller.auth.getUser();
  if (authError || !user) return json({ error: 'Unauthorized' }, 401);

  const admin = createClient(supabaseUrl, serviceRoleKey);

  const { data: avatarObjects, error: avatarListError } = await admin.storage
    .from('avatars')
    .list(user.id);
  if (avatarListError) return json({ error: avatarListError.message }, 500);
  const avatarPaths = (avatarObjects ?? [])
    .map((object) => `${user.id}/${object.name}`)
    .filter((path) => path.length > 0);
  if (avatarPaths.length > 0) {
    const { error: avatarRemoveError } = await admin.storage.from('avatars').remove(avatarPaths);
    if (avatarRemoveError) return json({ error: avatarRemoveError.message }, 500);
  }

  const { error: profileError } = await admin.from('profiles').delete().eq('id', user.id);
  if (profileError) return json({ error: profileError.message }, 500);

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) return json({ error: deleteError.message }, 500);

  return json({ ok: true });
});
