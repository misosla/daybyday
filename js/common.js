/* 공통 유틸 + 헤더/푸터 + 카드 렌더링 */

const THEMES = ['맛집', '쇼핑', '자연·힐링', '액티비티', '문화·역사'];
const COMPANIONS = ['혼자', '친구', '커플', '가족', '아이와 함께'];
const BUDGETS = ['저예산', '보통', '여유'];
const DURATIONS = ['당일치기', '1박 2일', '2박 3일', '3박 4일', '5일 이상'];
const SEASONS = ['봄', '여름', '가을', '겨울'];

/* 지역 페이지의 테마 컬렉션 (기획서 카테고리 조합으로 만든 큐레이션) */
const COLLECTIONS = [
  { key: 'food', title: '미식여행', desc: '맛집 위주로 짠 일정', test: (t) => t.themes.includes('맛집') },
  { key: 'budget', title: '초특가 여행', desc: '경비를 아껴서 다녀온 일정', test: (t) => t.budget === '저예산' },
  { key: 'premium', title: '고품격 여행', desc: '숙소와 식사에 힘을 준 일정', test: (t) => t.budget === '여유' },
  { key: 'healing', title: '힐링 여행', desc: '온천, 바다, 숲 위주로 쉬어 가는 일정', test: (t) => t.themes.includes('자연·힐링') },
  { key: 'activity', title: '액티비티', desc: '테마파크, 체험 위주 일정', test: (t) => t.themes.includes('액티비티') },
  { key: 'culture', title: '문화·역사', desc: '사원, 성, 옛 거리 위주 일정', test: (t) => t.themes.includes('문화·역사') },
  { key: 'kids', title: '가족 여행', desc: '부모님, 아이와 함께 다녀온 일정', test: (t) => t.companion === '아이와 함께' || t.companion === '가족' },
  { key: 'couple', title: '커플 여행', desc: '기념일, 허니문 일정', test: (t) => t.companion === '커플' },
  { key: 'solo', title: '혼자 여행', desc: '혼자 다녀온 일정', test: (t) => t.companion === '혼자' },
];

const TYPE_META = {
  맛집: { cls: 'food' },
  카페: { cls: 'food' },
  관광: { cls: 'sight' },
  숙소: { cls: 'stay' },
  이동: { cls: 'move' },
  쇼핑: { cls: 'shop' },
  체험: { cls: 'act' },
  액티비티: { cls: 'act' },
};

/* 선 아이콘 (이모지 대신) */
const svg = (d, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  close: svg('<path d="M18 6 6 18M6 6l12 12"/>', 22),
  heart: svg('<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>', 16),
  bookmark: svg('<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>', 16),
  pin: svg('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>', 14),
  share: svg('<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/>', 16),
};

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const param = (k) => new URLSearchParams(location.search).get(k);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = (n) => n.toLocaleString('ko-KR') + '원';
const manwon = (n) => (n >= 10000 ? (Math.round(n / 1000) / 10).toLocaleString('ko-KR') + '만원' : won(n));

/* 최대 예상 금액: 추정치에 20% 여유를 더하고 보기 좋은 단위로 올림 (참고용, 실제 가격 조회 아님) */
const maxOf = (n) => {
  if (!n) return 0;
  const v = n * 1.2;
  const step = v < 50000 ? 5000 : v < 300000 ? 10000 : v < 1000000 ? 50000 : 100000;
  return Math.ceil(v / step) * step;
};
const maxLabel = (n) => `최대 ${manwon(n)}`;
const MAX_NOTE = '여행자가 쓴 금액에 여유를 더한 대략적인 최대 예상 금액이에요. 시기·환율에 따라 달라질 수 있어요.';

/* 임시 이미지: 시드 기반 고정 사진. 실제 서비스에서는 사용자가 올린 사진으로 대체 */
const img = (seed, w = 800, h = 600) => `https://picsum.photos/seed/${encodeURIComponent(seed)}/${w}/${h}`;

const region = (id) => REGIONS.find((r) => r.id === id);
const country = (id) => COUNTRIES.find((c) => c.id === id);
/* DB로 옮긴 예시 일정은 예전 주소(예: osaka-food)로 들어와도 찾아짐 */
const trip = (id) => TRIPS.find((t) => t.id === id) || TRIPS.find((t) => t.sampleId === id);
/* ───────── Supabase: 로그인 · 회원이 올린 일정 · 좋아요/저장/댓글 ─────────
 * publishable 키는 브라우저에 공개되는 키예요. 실제 권한은 DB 규칙(supabase/schema.sql)으로 막아요. */
const SUPABASE_URL = 'https://fobscemitjwebwngfufu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_k53lpD7Tn2iFFyz5mDnV4Q_IRDAoc1H';
const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
/* 네이버 로그인: 네이버 개발자센터에서 받은 Client ID (공개돼도 되는 값). 비밀키는 Supabase Edge Function Secrets에만 */
const NAVER_CLIENT_ID = 'VryQizV5aCtdk_7qxh5B';
const NAVER_CALLBACK = 'https://misosla.github.io/daybyday/login.html';
/* 네이버 로그인을 처리하는 Supabase Edge Function 이름 (대시보드에서 자동으로 붙은 이름) */
const NAVER_FUNCTION = 'swift-responder';
const me = { user: null, nickname: '', likes: new Set(), saves: new Set(), admin: false };

/* DB 행 → 화면에서 쓰는 일정 객체 */
function rowToTrip(row, tripCounts) {
  const d = row.data || {};
  /* 회원이 직접 추가한 나라·지역도 메뉴와 목록에 나오게 */
  if (d.customCountry && !country(d.customCountry.id)) COUNTRIES.push(d.customCountry);
  if (d.customRegion && !region(d.customRegion.id)) REGIONS.push(d.customRegion);
  return {
    ...d, id: row.id, region: row.region, title: row.title,
    fromDb: true, userId: row.user_id, mine: !!me.user && row.user_id === me.user.id,
    /* 예시 일정을 옮겨 온 경우 원래 작성자·작성일·좋아요 수·댓글을 그대로 보여줌 */
    author: { name: d.authorName || row.profiles?.nickname || '여행자', trips: d.authorTrips || tripCounts[row.user_id] || 1 },
    createdAt: d.createdAt || row.created_at.slice(0, 10),
    likes: d.baseLikes || 0, saves: d.baseSaves || 0, comments: d.comments || [],
    themes: d.themes || [], stay: d.stay || [], tips: d.tips || [], schedule: d.schedule || [],
  };
}

/* 예시 일정(js/data.js) → DB 행. 예시 금액은 추정치라 화면에 보이던 '최대 금액'(maxOf)으로 바꿔서 저장 */
function sampleToRow(t) {
  const m = (n) => (n ? maxOf(n) : 0);
  return {
    region: t.region, title: t.title,
    data: {
      summary: t.summary, cover: img(t.id, 1200, 800),
      nights: t.nights, days: t.days, month: t.month,
      themes: t.themes, companion: t.companion, budget: t.budget,
      cost: Object.fromEntries(Object.entries(t.cost || {}).map(([k, v]) => [k, m(v)])),
      stay: t.stay.map((s) => ({ ...s, price: m(s.price) })),
      schedule: t.schedule.map((d, i) => ({
        title: d.title,
        places: d.places.map((x, j) => ({ ...x, cost: m(x.cost), photo: x.type === '이동' ? '' : img(`${t.id}-${i}-${j}`, 300, 300) })),
      })),
      tips: t.tips, review: t.review,
      sampleId: t.id, authorName: t.author.name, authorTrips: t.author.trips,
      baseLikes: t.likes, baseSaves: t.saves, createdAt: t.createdAt, comments: t.comments || [],
    },
  };
}

async function loadRemote() {
  if (!sb) return;
  const { data: { session } } = await sb.auth.getSession();
  me.user = session?.user || null;
  const jobs = [sb.from('trips').select('id, user_id, region, title, data, created_at, profiles(nickname)').order('created_at', { ascending: false })];
  if (me.user) {
    jobs.push(
      sb.from('likes').select('trip_id').eq('user_id', me.user.id),
      sb.from('saves').select('trip_id').eq('user_id', me.user.id),
      sb.from('profiles').select('*').eq('id', me.user.id).maybeSingle(),
    );
  }
  const [trips, likes, saves, prof] = await Promise.all(jobs);
  if (trips.error) console.warn('일정을 불러오지 못했어요', trips.error.message);
  else {
    const counts = {};
    trips.data.forEach((r) => { counts[r.user_id] = (counts[r.user_id] || 0) + 1; });
    const rows = trips.data.map((r) => rowToTrip(r, counts));
    /* DB로 옮긴 예시 일정은 코드에 있는 원본을 숨김 */
    const moved = new Set(rows.map((x) => x.sampleId).filter(Boolean));
    for (let i = TRIPS.length - 1; i >= 0; i--) if (moved.has(TRIPS[i].id)) TRIPS.splice(i, 1);
    TRIPS.unshift(...rows);
  }
  if (me.user) {
    (likes.data || []).forEach((x) => me.likes.add(x.trip_id));
    (saves.data || []).forEach((x) => me.saves.add(x.trip_id));
    me.nickname = prof.data?.nickname || me.user.user_metadata?.nickname || '여행자';
    me.admin = !!prof.data?.is_admin;
  }
}

/* 페이지 스크립트는 데이터가 준비된 뒤에 실행: <script>boot('js/xxx.js')</script> */
/* DB 일정을 불러온 뒤: 로그인 표시 + 회원이 추가한 나라·지역이 메뉴에 나오게 다시 그림 */
function refreshMenus() {
  CONTINENTS.forEach((c) => $$(`.mega-col[data-cont="${c.id}"]`).forEach((el) => { el.outerHTML = megaColHTML(c); }));
}
const ready = loadRemote().catch((e) => console.warn(e)).then(() => { renderAuthArea(); refreshMenus(); });
function boot(src) {
  ready.then(() => { const s = document.createElement('script'); s.src = src; document.body.appendChild(s); });
}

function goLogin(msg = '로그인이 필요해요') {
  toast(msg);
  const here = location.pathname.split('/').pop() + location.search;
  setTimeout(() => { location.href = `login.html?next=${encodeURIComponent(here)}`; }, 700);
}

/* 금액: 샘플 데이터는 추정치라 여유를 더해 '최대'로 보여주고, 회원이 올린 일정은 입력한 최대 금액 그대로 */
const tv = (t, n) => (t.fromDb ? Number(n) || 0 : maxOf(n));
const totalCost = (t) => Object.values(t.cost || {}).reduce((a, b) => a + tv(t, b), 0);
const coverOf = (t, w, h) => t.cover || img(t.id, w, h);
const durationLabel = (t) => (t.nights === 0 ? '당일치기' : `${t.nights}박 ${t.days}일`);
const durationBucket = (t) => (t.nights === 0 ? '당일치기' : t.days >= 5 ? '5일 이상' : `${t.nights}박 ${t.days}일`);
const monthNum = (t) => Number(t.month.split('-')[1]);
const monthLabel = (t) => `${t.month.split('-')[0]}년 ${monthNum(t)}월`;
const season = (t) => { const m = monthNum(t); return m >= 3 && m <= 5 ? '봄' : m >= 6 && m <= 8 ? '여름' : m >= 9 && m <= 11 ? '가을' : '겨울'; };
const placeCount = (t) => t.schedule.reduce((a, d) => a + d.places.filter((x) => x.type !== '이동').length, 0);

/* 좋아요·저장 (k: 'likes' | 'saves'). 로그인한 회원만 가능, Supabase에 저장 */
const store = {
  get(k) { return [...me[k]]; },
  has(k, id) { return me[k].has(id); },
  /* 성공하면 true(켜짐)/false(꺼짐), 실패하거나 로그인이 필요하면 null */
  async toggle(k, id) {
    if (!me.user) { goLogin(); return null; }
    const on = !me[k].has(id);
    const { error } = on
      ? await sb.from(k).insert({ trip_id: id })
      : await sb.from(k).delete().eq('user_id', me.user.id).eq('trip_id', id);
    if (error) { toast('저장하지 못했어요. 잠시 후 다시 시도해 주세요.'); return null; }
    on ? me[k].add(id) : me[k].delete(id);
    return on;
  },
};

function cardHTML(t, opts = {}) {
  const r = region(t.region);
  const c = country(r.country);
  const saved = store.has('saves', t.id);
  return `
  <a class="card" href="detail.html?id=${t.id}">
    <div class="card-img">
      <img src="${coverOf(t, 600, 450)}" alt="" loading="lazy">
      <span class="card-badge">${durationLabel(t)}</span>
      ${opts.rank ? `<span class="card-rank">${opts.rank}</span>` : ''}
      <button class="card-save ${saved ? 'on' : ''}" data-save="${t.id}" aria-label="저장">${ICON.bookmark}</button>
    </div>
    <div class="card-body">
      <p class="card-loc">${c.name} · ${r.name}</p>
      <h3 class="card-title">${esc(t.title)}</h3>
      <p class="card-sum">${esc(t.summary)}</p>
      <div class="tags">${t.themes.map((x) => `<span class="tag">${x}</span>`).join('')}<span class="tag">${t.companion}</span></div>
      <div class="card-foot">
        <span class="card-cost">${totalCost(t) ? `1인 최대 <b>${manwon(totalCost(t))}</b>` : ''}${t.mine ? ' <span class="mine-badge">내 일정</span>' : ''}</span>
        <span class="card-meta">${t.month.replace('-', '.')} · 저장 ${t.saves.toLocaleString()}</span>
      </div>
    </div>
  </a>`;
}

function bindCardSave(root = document) {
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-save]');
    if (!b) return;
    e.preventDefault();
    const on = await store.toggle('saves', b.dataset.save);
    if (on === null) return;
    b.classList.toggle('on', on);
    toast(on ? '저장했어요' : '저장을 취소했어요');
  });
}

function toast(msg) {
  let el = $('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 1800);
}

/* 대륙·나라·지역 링크 */
const continentOf = (countryId) => CONTINENTS.find((x) => x.id === country(countryId)?.continent);
const countriesOf = (contId) => COUNTRIES.filter((c) => c.continent === contId);
const regionsOf = (countryId) => REGIONS.filter((r) => r.country === countryId);
const countTrips = (countryId) => TRIPS.filter((t) => region(t.region).country === countryId).length;
const contURL = (id) => `region.html?continent=${id}`;
const countryURL = (id) => `region.html?country=${id}`;
const regionURL = (r) => `region.html?country=${r.country}&region=${r.id}`;

/* 메가 메뉴 한 열: 대륙 제목 + 나라(굵게) + 지역 링크. 나라가 하나뿐인 대륙(국내)은 지역을 바로 나열 */
function megaColHTML(cont) {
  const cs = countriesOf(cont.id);
  const body = cs.length === 1
    ? regionsOf(cs[0].id).map((r) => `<a href="${regionURL(r)}">${r.name}</a>`).join('')
    : cs.map((c) => {
      const rs = regionsOf(c.id);
      return `<div class="mega-country"><a class="mega-c ${countTrips(c.id) ? '' : 'none'}" href="${countryURL(c.id)}">${c.name}</a>
        ${rs.length ? `<span class="mega-rs">${rs.map((r) => `<a href="${regionURL(r)}">${r.name}</a>`).join('')}</span>` : ''}</div>`;
    }).join('');
  return `<div class="mega-col" data-cont="${cont.id}"><a class="mega-h" href="${contURL(cont.id)}">${cont.name}</a><div class="mega-list">${body}</div></div>`;
}

/* 헤더 오른쪽: 로그인 상태에 따라 */
function renderAuthArea() {
  const box = $('#hdRight');
  if (!box) return;
  const page = location.pathname.split('/').pop();
  const next = encodeURIComponent(page === 'login.html' ? 'index.html' : page + location.search);
  box.innerHTML = me.user
    ? `<a href="my.html" class="hd-link hd-me">${esc(me.nickname)}님</a>
       ${me.admin ? '<a href="admin.html" class="hd-link">관리</a>' : ''}
       <button class="hd-link" data-logout>로그아웃</button>
       <a href="edit.html" class="btn btn-primary btn-sm">일정 올리기</a>`
    : `<a href="login.html?next=${next}" class="hd-link">로그인</a>
       <a href="edit.html" class="btn btn-primary btn-sm">일정 올리기</a>`;
}
document.addEventListener('click', async (e) => {
  if (!e.target.closest('[data-logout]')) return;
  await sb.auth.signOut();
  location.reload();
});

function renderHeader() {
  const navCont = CONTINENTS.map((cont) => `
    <div class="nav-item"><a href="${contURL(cont.id)}">${cont.name}</a>
      <div class="nav-drop">${megaColHTML(cont)}</div></div>`).join('');
  const themeCol = `<div class="mega-col"><span class="mega-h">테마여행</span><div class="mega-list">
    ${COLLECTIONS.map((c) => `<a href="region.html?col=${c.key}">${c.title}</a>`).join('')}</div></div>`;
  document.body.insertAdjacentHTML('afterbegin', `
  <header class="hd">
    <div class="wrap hd-top">
      <a class="logo" href="index.html">데이바이데이</a>
      <form class="hd-search" action="region.html">
        <input name="q" placeholder="도시나 일정 검색" value="${esc(param('q') || '')}">
        <button aria-label="검색">${ICON.search}</button>
      </form>
      <div class="hd-right" id="hdRight">
        <a href="edit.html" class="btn btn-primary btn-sm">일정 올리기</a>
      </div>
    </div>
    <div class="hd-nav">
      <div class="wrap hd-nav-in">
        <button class="all-btn" id="allBtn" aria-expanded="false"><span class="burger"></span>전체메뉴</button>
        <nav class="nav">
          <div class="nav-item"><a href="region.html">베스트</a></div>
          ${navCont}
          <div class="nav-item"><a href="region.html?col=food">테마여행</a><div class="nav-drop">${themeCol}</div></div>
        </nav>
      </div>
      <div class="mega" id="mega">
        <div class="wrap mega-in">
          ${CONTINENTS.map(megaColHTML).join('')}${themeCol}
          <button class="mega-close" id="megaClose" aria-label="닫기">${ICON.close}</button>
        </div>
      </div>
    </div>
  </header>`);
  const toggleMega = (open) => {
    $('#mega').classList.toggle('open', open);
    $('#allBtn').classList.toggle('on', open);
    $('#allBtn').setAttribute('aria-expanded', open);
  };
  $('#allBtn').addEventListener('click', () => toggleMega(!$('#mega').classList.contains('open')));
  $('#megaClose').addEventListener('click', () => toggleMega(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggleMega(false); });
  document.body.insertAdjacentHTML('beforeend', `
  <footer class="ft"><div class="wrap">
    <a class="logo" href="index.html">데이바이데이</a>
    <p>여행자들이 직접 다녀온 일정을 날짜별로 모아 둔 곳</p>
    <p class="ft-note">사진은 임시 이미지예요. · <a href="privacy.html"><b>개인정보 처리방침</b></a></p>
  </div></footer>`);
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-todo]')) { e.preventDefault(); toast('준비 중이에요'); }
  });
}
renderHeader();
