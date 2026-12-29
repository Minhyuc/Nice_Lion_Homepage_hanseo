import { createClient } from 'npm:@supabase/supabase-js@2.49.8';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};

function reply(status: string, http = 200) {
  return Response.json({ status }, { status: http, headers });
}

function generateCode() {
  const value = new Uint32Array(1);
  do {
    crypto.getRandomValues(value);
  } while (value[0] >= 4294000000);
  return String(value[0] % 1000000).padStart(6, '0');
}

async function digest(secret: string, fields: string[]) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify(fields)));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  if (request.method !== 'POST') return reply('invalid', 405);

  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply('denied', 401);

  const secret = Deno.env.get('DELETE_CODE_SECRET');
  const resendKey = Deno.env.get('RESEND_API_KEY');
  const sender = Deno.env.get('DELETE_EMAIL_FROM');
  if (!secret || secret.length < 32 || !resendKey || !sender) return reply('unavailable', 503);

  try {
    const client = createClient(
      Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data: { user }, error: authError } = await client.auth.getUser(token);
    if (authError || !user?.email || !user.email_confirmed_at) return reply('denied', 403);

    const body = await request.json().catch(() => null);
    const { action, applicationId, code } = body ?? {};
    if (typeof applicationId !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(applicationId)
      || !['send', 'confirm'].includes(action)
      || (action === 'confirm' && (typeof code !== 'string' || !/^[0-9]{6}$/.test(code)))) {
      return reply('invalid', 400);
    }

    const value = action === 'send' ? generateCode() : code;
    const { data: status, error } = await client.rpc(
      action === 'send' ? 'issue_application_delete_code' : 'confirm_application_delete',
      {
        p_admin: user.id, p_application: applicationId, p_email: user.email,
        p_digest: await digest(secret, [user.id, user.email, applicationId, value]),
      },
    );
    if (error) return reply('unavailable', 503);
    if (status !== 'issued') return reply(status);

    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: sender, to: [user.email],
        subject: '한서대 멋쟁이사자처럼 지원서 삭제 확인',
        text: '지원서 삭제 확인 코드 ' + value + '\n10분 안에 관리자 페이지에 입력하세요. 요청하지 않았다면 이 메일을 무시하세요.',
      }),
    });
    return sent.ok ? reply('sent') : reply('delivery_failed');
  } catch {
    return reply('unavailable', 503);
  }
});
