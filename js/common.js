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
const trip = (id) => TRIPS.find((t) => t.id === id);
/* 내가 올린 일정·직접 추가한 지역 (서버 연결 전: 이 브라우저 localStorage에 저장) */
const myStore = {
  read(k) { try { return JSON.parse(localStorage.getItem('dbd:' + k)) || []; } catch { return []; } },
  write(k, v) { localStorage.setItem('dbd:' + k, JSON.stringify(v)); },
  trips() { return this.read('mytrips'); },
  regions() { return this.read('myregions'); },
};
REGIONS.push(...myStore.regions());
TRIPS.unshift(...myStore.trips());

/* 금액: 샘플 데이터는 추정치라 여유를 더해 '최대'로 보여주고, 내가 올린 일정은 입력한 최대 금액 그대로 */
const tv = (t, n) => (t.mine ? Number(n) || 0 : maxOf(n));
const totalCost = (t) => Object.values(t.cost || {}).reduce((a, b) => a + tv(t, b), 0);
const coverOf = (t, w, h) => t.cover || img(t.id, w, h);
const durationLabel = (t) => (t.nights === 0 ? '당일치기' : `${t.nights}박 ${t.days}일`);
const durationBucket = (t) => (t.nights === 0 ? '당일치기' : t.days >= 5 ? '5일 이상' : `${t.nights}박 ${t.days}일`);
const monthNum = (t) => Number(t.month.split('-')[1]);
const monthLabel = (t) => `${t.month.split('-')[0]}년 ${monthNum(t)}월`;
const season = (t) => { const m = monthNum(t); return m >= 3 && m <= 5 ? '봄' : m >= 6 && m <= 8 ? '여름' : m >= 9 && m <= 11 ? '가을' : '겨울'; };
const placeCount = (t) => t.schedule.reduce((a, d) => a + d.places.filter((x) => x.type !== '이동').length, 0);

/* 좋아요·저장 (프로토타입: 브라우저 localStorage) */
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('dbd:' + k)) || []; } catch { return []; } },
  set(k, v) { localStorage.setItem('dbd:' + k, JSON.stringify(v)); },
  has(k, id) { return this.get(k).includes(id); },
  toggle(k, id) { const a = this.get(k); const i = a.indexOf(id); i >= 0 ? a.splice(i, 1) : a.push(id); this.set(k, a); return i < 0; },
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
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-save]');
    if (!b) return;
    e.preventDefault();
    const on = store.toggle('saves', b.dataset.save);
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
  return `<div class="mega-col"><a class="mega-h" href="${contURL(cont.id)}">${cont.name}</a><div class="mega-list">${body}</div></div>`;
}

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
      <div class="hd-right">
        <a href="my.html" class="hd-link">내 일정</a>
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
    <p class="ft-note">사진은 임시 이미지예요.</p>
  </div></footer>`);
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-todo]')) { e.preventDefault(); toast('준비 중이에요'); }
  });
}
renderHeader();
