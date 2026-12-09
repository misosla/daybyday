// 네이버 로그인 → Supabase 로그인
// 1) 브라우저가 네이버에서 받은 code·state를 보냄
// 2) 여기서 네이버 비밀키로 토큰을 받고 회원 정보(이름·휴대전화번호)를 조회
// 3) 네이버 회원번호로 만든 고정 이메일로 Supabase 계정을 찾거나 만들고, 로그인용 1회성 토큰을 돌려줌
//
// 필요한 Secrets (Supabase 대시보드 → Edge Functions → Secrets): NAVER_CLIENT_ID, NAVER_CLIENT_SECRET
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY는 Supabase가 자동으로 넣어 줘요.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/* 네이버 휴대전화번호(010-1234-5678 또는 +82 10-...)를 010-1234-5678 형식으로 */
function formatPhone(raw?: string) {
  if (!raw) return null;
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('82')) d = '0' + d.slice(2);
  if (!/^01[016789]\d{7,8}$/.test(d)) return null;
  return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { code, state } = await req.json();
    if (!code || !state) return json({ error: 'code와 state가 필요해요' }, 400);

    const id = Deno.env.get('NAVER_CLIENT_ID')!;
    const secret = Deno.env.get('NAVER_CLIENT_SECRET')!;
    const tokenRes = await fetch('https://nid.naver.com/oauth2.0/token?' + new URLSearchParams({
      grant_type: 'authorization_code', client_id: id, client_secret: secret, code, state,
    }));
    const token = await tokenRes.json();
    if (!token.access_token) return json({ error: '네이버 인증에 실패했어요', detail: token.error_description }, 401);

    const meRes = await fetch('https://openapi.naver.com/v1/nid/me', { headers: { Authorization: `Bearer ${token.access_token}` } });
    const me = (await meRes.json()).response;
    if (!me?.id) return json({ error: '네이버 회원 정보를 받지 못했어요' }, 401);

    const realName = (me.name || '').trim().slice(0, 30) || null;
    const phone = formatPhone(me.mobile);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // 네이버 회원번호로 만든 고정 이메일 (실제로 메일을 보내지 않음)
    const email = `naver_${me.id}@daybyday.invalid`.toLowerCase();
    const { error: createErr } = await admin.auth.admin.createUser({
      email, email_confirm: true,
      user_metadata: { nickname: me.nickname || realName || '여행자', real_name: realName, phone, provider: 'naver', agreed: true },
    });
    if (createErr && !/already|registered|exists/i.test(createErr.message)) throw createErr;

    const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    if (linkErr) throw linkErr;

    // 다시 로그인할 때마다 네이버의 최신 이름·번호로 갱신
    await admin.from('private_profiles').upsert({
      user_id: link.user.id, real_name: realName, phone, provider: 'naver', agreed_at: new Date().toISOString(),
    });

    return json({ token_hash: link.properties.hashed_token });
  } catch (e) {
    console.error(e);
    return json({ error: '로그인 처리 중 오류가 났어요' }, 500);
  }
});
