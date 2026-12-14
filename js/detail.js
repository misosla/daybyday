/* 일정 상세: 요약표 + 일차별 타임라인 + 경비 + 숙소 + 꿀팁 + 댓글 + 항공권 검색 */

const AIRPORTS = [
  { code: 'ICN', name: '인천' }, { code: 'GMP', name: '김포' }, { code: 'PUS', name: '부산 김해' },
  { code: 'TAE', name: '대구' }, { code: 'CJU', name: '제주' }, { code: 'CJJ', name: '청주' },
];

const t = trip(param('id')) || TRIPS[0];
const r = region(t.region);
const c = country(r.country);
document.title = `${t.title} | 데이바이데이`;

const total = totalCost(t);
const mapLink = (name) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${r.name}`)}`;
const dayCost = (d) => d.places.reduce((a, x) => a + tv(t, x.cost), 0);
const money = (n) => (n ? manwon(n) : "—");

/* 좋아요·저장 수 = 예시 데이터의 기본값 + 실제 회원들이 누른 수(DB) */
const dbCount = { likes: me.likes.has(t.id) ? 1 : 0, saves: me.saves.has(t.id) ? 1 : 0 };
const countOf = (k) => (t[k] || 0) + dbCount[k];
async function loadCounts() {
  if (!sb) return;
  for (const k of ['likes', 'saves']) {
    const { count, error } = await sb.from(k).select('trip_id', { count: 'exact', head: true }).eq('trip_id', t.id);
    if (error || count == null) continue;
    dbCount[k] = count;
    const span = $(`[data-act="${k}"] span`);
    if (span) span.textContent = countOf(k).toLocaleString();
  }
}

/* 댓글: 예시 댓글 + DB 댓글 */
let dbComments = [];
async function loadComments() {
  if (!sb) return;
  const { data, error } = await sb.from('comments').select('id, user_id, body, created_at, profiles(nickname)').eq('trip_id', t.id).order('created_at');
  if (error) return;
  dbComments = data.map((x) => ({ id: x.id, name: x.profiles?.nickname || '여행자', text: x.body, date: x.created_at.slice(0, 10), mine: me.user && (x.user_id === me.user.id || me.admin) }));
  $('#s-comments').outerHTML = commentsHTML();
}

/* 일차별 숙박: 그날 '숙소' 장소 → 없으면 전날 숙소 유지, 마지막 날은 귀국 */
function staysByDay() {
  /* 날짜마다 숙소를 적은 일정은 그대로 사용 */
  if (t.schedule.some((d) => d.stay)) return t.schedule.map((d, i) => (i === t.schedule.length - 1 ? '—' : d.stay?.name || '—'));
  /* 숙소 목록이 있으면 박 수대로 날짜에 나눔 (1일차부터 차례로) */
  if (t.stay.length) {
    const nights = t.stay.flatMap((s) => Array(s.nights || 1).fill(s.name));
    return t.schedule.map((d, i) => (i === t.schedule.length - 1 ? '—' : nights[i] || '—'));
  }
  let cur = '';
  return t.schedule.map((d, i) => {
    if (i === t.schedule.length - 1) return '—';
    const s = [...d.places].reverse().find((x) => x.type === '숙소');
    if (s) cur = s.name.replace(/\s*\(.*\)/, '').replace(/ (체크인|재체크인)$/, '');
    return cur;
  });
}

function heroHTML() {
  return `
  <p class="crumb"><a href="index.html">홈</a> › <a href="${contURL(c.continent)}">${continentOf(c.id).name}</a>${c.continent === 'korea' ? '' : ` › <a href="${countryURL(c.id)}">${c.name}</a>`} › <a href="${regionURL(r)}">${r.name}</a></p>
  ${galleryHTML()}`;
}

/* 내가 올린 일정: 대표 사진 + 장소 사진 중 앞의 2장. 사진이 부족하면 큰 사진 한 장만 */
function galleryHTML() {
  if (!t.fromDb) {
    return `<div class="gallery">
    <img class="g-main" src="${img(t.id, 1200, 800)}" alt="">
    <img src="${img(t.id + '-g1', 600, 400)}" alt="">
    <img src="${img(t.id + '-g2', 600, 400)}" alt="">
  </div>`;
  }
  const extra = t.schedule.flatMap((d) => d.places.map((x) => x.photo)).filter(Boolean).slice(0, 2);
  return extra.length === 2
    ? `<div class="gallery"><img class="g-main" src="${t.cover}" alt=""><img src="${extra[0]}" alt=""><img src="${extra[1]}" alt=""></div>`
    : `<div class="gallery gallery-one"><img class="g-main" src="${t.cover}" alt=""></div>`;
}

function headHTML() {
  const liked = store.has('likes', t.id);
  const saved = store.has('saves', t.id);
  return `
  <div class="d-head">
    <p class="card-loc">${c.name} · ${r.name}</p>
    <h1>${esc(t.title)}</h1>
    <p class="d-sum">${esc(t.summary)}</p>
    <div class="tags">${t.themes.map((x) => `<span class="tag">${x}</span>`).join('')}<span class="tag">${t.companion}</span><span class="tag">${t.budget}</span></div>
    <div class="d-author">
      <span class="avatar">${esc(t.author.name[0])}</span>
      <div><b>${esc(t.author.name)}</b><small>공유한 일정 ${t.author.trips}개 · ${t.createdAt.replaceAll('-', '.')} 작성</small></div>
      <div class="d-actions">
        <button class="act ${liked ? 'on' : ''}" data-act="likes">${ICON.heart} <span>${countOf('likes').toLocaleString()}</span></button>
        <button class="act ${saved ? 'on' : ''}" data-act="saves">${ICON.bookmark} <span>${countOf('saves').toLocaleString()}</span></button>
        <button class="act" data-share>${ICON.share} 공유</button>
        ${t.mine ? "" : '<button class="act act-ghost" data-report>신고</button>'}
      </div>
    </div>
  </div>
  <div class="info-grid">
    <div><small>여행 기간</small><b>${durationLabel(t)}</b></div>
    <div><small>여행 시기</small><b>${monthLabel(t)}</b></div>
    <div><small>동행</small><b>${t.companion}</b></div>
    <div><small>예산</small><b>${t.budget}</b></div>
    <div><small>1인 최대 경비</small><b class="accent">${money(total)}</b></div>
    <div><small>방문 장소</small><b>${placeCount(t)}곳</b></div>
  </div>`;
}

function summaryHTML() {
  const stays = staysByDay();
  return `<section class="d-sec" id="s-summary">
    <h2>일정 요약</h2>
    <table class="sum-table">
      <thead><tr><th>일차</th><th>주요 일정</th><th>식사</th><th>숙박</th></tr></thead>
      <tbody>${t.schedule.map((d, i) => {
        const route = d.places.filter((x) => x.type !== '이동' && x.type !== '숙소').map((x) => esc(x.name));
        const meals = d.places.filter((x) => x.type === '맛집').map((x) => esc(x.name));
        return `<tr>
          <td><a href="#day${i + 1}" class="day-pill">DAY ${i + 1}</a></td>
          <td><b>${esc(d.title)}</b><p class="route">${route.join('<i>→</i>') || '이동'}</p></td>
          <td class="meals"><div>${meals.length ? meals.map((m) => `<span>${m}</span>`).join('') : '<span class="muted">자유식</span>'}</div></td>
          <td class="muted">${esc(stays[i])}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>
  </section>`;
}

/* 이날 동선을 구글 지도 길찾기로: 이동 항목은 빼고, 그날 밤 숙소로 끝냄 (구글 제한: 경유지 최대 9곳) */
function routeURL(d, i) {
  const clean = (n) => n.replace(/\s*\(.*\)/, '').replace(/ (체크인|재체크인|체크아웃)$/, '').trim();
  const stops = d.places.filter((x) => x.type !== '이동' && x.name).map((x) => clean(x.name));
  const night = i < t.schedule.length - 1 ? (d.stay?.name || staysByDay()[i]) : '';
  if (night && night !== '—' && stops[stops.length - 1] !== clean(night)) stops.push(clean(night));
  const uniq = stops.filter((x, k) => x && x !== stops[k - 1]).slice(0, 11);
  if (uniq.length < 2) return '';
  const q = (n) => encodeURIComponent(`${n} ${r.name}`);
  const mid = uniq.slice(1, -1).map(q).join('%7C');
  return `https://www.google.com/maps/dir/?api=1&origin=${q(uniq[0])}&destination=${q(uniq[uniq.length - 1])}${mid ? `&waypoints=${mid}` : ''}`;
}

/* 그날 밤 숙소: 날짜별로 적은 숙소 → 없으면 일정 요약의 숙박 정보 */
function dayStayHTML(d, i) {
  if (i === t.schedule.length - 1) return '';
  const name = d.stay?.name || staysByDay()[i];
  if (!name || name === '—') return '';
  const s = d.stay || t.stay.find((x) => x.name.startsWith(name) || name.startsWith(x.name)) || { name };
  return `<div class="day-stay"><span class="type stay">숙소</span>
    <div><b>${esc(s.name)}</b>${s.area ? ` <span class="muted">· ${esc(s.area)}</span>` : ''}${s.price ? ` <span class="muted">· 1박 ${maxLabel(tv(t, s.price))}</span>` : ''}${s.memo ? `<p>${esc(s.memo)}</p>` : ''}</div>
    <a href="${mapLink(s.name)}" target="_blank" rel="noopener">${ICON.pin} 지도</a></div>`;
}

function daysHTML() {
  return `<section class="d-sec" id="s-days">
    <h2>일차별 일정</h2>
    <div class="day-nav">${t.schedule.map((d, i) => `<a href="#day${i + 1}">DAY ${i + 1}</a>`).join('')}</div>
    ${t.schedule.map((d, i) => `
      <article class="day" id="day${i + 1}">
        <header class="day-hd">
          <span class="day-num">DAY<b>${i + 1}</b></span>
          <div><h3>${esc(d.title)}</h3><p>장소 ${d.places.length}곳 · 이날 최대 ${manwon(dayCost(d))} (항공·숙박 제외)</p></div>
          ${routeURL(d, i) ? `<a class="day-route" href="${routeURL(d, i)}" target="_blank" rel="noopener">${ICON.pin} 이날 동선 지도로 보기</a>` : ''}
        </header>
        <ol class="tl">${d.places.map((x, j) => placeHTML(x, `${i}-${j}`)).join('')}</ol>
        ${dayStayHTML(d, i)}
        ${nearEatsHTML(d, i)}
      </article>`).join('')}
  </section>`;
}

function placeHTML(x, key) {
  const m = TYPE_META[x.type] || TYPE_META.관광;
  const photo = t.fromDb ? x.photo : (x.type !== '이동' ? img(t.id + '-' + key, 300, 300) : '');
  return `<li class="tl-item">
    <span class="tl-time">${x.time}</span>
    <span class="tl-dot ${m.cls}">${Number(key.split('-')[1]) + 1}</span>
    <div class="tl-card">
      <div class="tl-main">
        <span class="type ${m.cls}">${x.type}</span>
        <h4>${esc(x.name)}</h4>
        ${x.memo ? `<p class="tl-memo">${esc(x.memo)}</p>` : ''}
        <div class="tl-meta">
          ${x.cost ? `<span class="max">${maxLabel(tv(t, x.cost))}</span>` : ''}
          <a href="${mapLink(x.name)}" target="_blank" rel="noopener">${ICON.pin} 지도</a>
        </div>
      </div>
      ${photo ? `<img class="tl-photo" src="${photo}" alt="" loading="lazy">` : ''}
    </div>
    ${x.move ? `<div class="tl-move">${esc(x.move)}</div>` : ''}
  </li>`;
}

function costHTML() {
  const entries = Object.entries(t.cost || {}).map(([k, v]) => [k, tv(t, v)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return `<section class="d-sec" id="s-cost"><h2>경비</h2><p class="muted">경비 정보가 없어요.</p></section>`;
  const max = entries[0][1];
  return `<section class="d-sec" id="s-cost">
    <h2>경비 <small>1인, ${t.fromDb && !t.sampleId ? "작성자가 적은 최대 금액" : "대략적인 최대치"}</small></h2>
    <div class="cost-box">
      <div class="cost-total"><small>1인 최대</small><b>${maxLabel(total)}</b><p>항공 제외 하루 최대 ${manwon(Math.ceil((total - tv(t, t.cost.항공 || 0)) / t.days / 10000) * 10000)}</p></div>
      <ul class="bars">${entries.map(([k, v]) => `<li><span class="bar-k">${k}</span><span class="bar"><i style="width:${(v / max) * 100}%"></i></span><span class="bar-v">${manwon(v)}<em>${Math.round((v / total) * 100)}%</em></span></li>`).join('')}</ul>
    </div>
    ${t.fromDb && !t.sampleId ? "" : `<p class="max-note">${MAX_NOTE}</p>`}
  </section>`;
}

/* 그날 들르는 장소 이름에 맛집의 near 키워드가 들어 있으면 '이 동선 근처 맛집'으로 추천 */
const usedEats = new Set(); // 같은 맛집이 여러 날에 반복 추천되지 않게
function nearEatsHTML(d, i) {
  const inRoute = d.places.map((x) => x.name).join(' ');
  const list = RESTAURANTS
    .filter((e) => e.region === t.region && !inRoute.includes(e.name) && !usedEats.has(e.name))
    .map((e) => ({ e, hit: e.near.find((k) => inRoute.includes(k)) }))
    .filter((x) => x.hit)
    .slice(0, 4);
  list.forEach(({ e }) => usedEats.add(e.name));
  if (!list.length) return '';
  return `<div class="eats">
    <h4 class="eats-hd">이 근처에서 먹을 만한 곳</h4>
    <div class="eats-list">${list.map(({ e, hit }) => `
      <div class="eat">
        <div class="eat-top"><span class="type food">${e.meal}</span><span class="eat-near">${esc(hit)} 근처</span></div>
        <h5>${esc(e.name)}</h5>
        <p class="eat-food">${esc(e.food)}</p>
        <p class="eat-why">${esc(e.why)}</p>
        <div class="eat-foot"><b>1인 ${maxLabel(maxOf(e.price))}</b><a href="${mapLink(e.name)}" target="_blank" rel="noopener">지도 ›</a></div>
      </div>`).join('')}</div>
  </div>`;
}

/* 추천 숙소: 일정 동선과 가까운 지역 → 같은 예산 → 저렴한 순 */
function recoStays() {
  const text = [...t.schedule.flatMap((d) => d.places.map((x) => x.name)), ...t.stay.map((s) => s.area)].join(' ');
  const skip = ['강변', '비치', '시티', '반도'];
  return HOTELS.filter((h) => h.region === t.region && !t.stay.some((s) => s.name === h.name))
    .map((h) => {
      const near = h.area.split(/[·\s]/).some((w) => w.length >= 2 && !skip.includes(w) && text.includes(w));
      return { h, near, score: (near ? 2 : 0) + (h.level === t.budget ? 1 : 0) };
    })
    .sort((a, b) => b.score - a.score || a.h.price - b.h.price);
}

function recoStayHTML(level = '') {
  const list = recoStays().filter((x) => !level || x.h.level === level);
  return list.length ? list.slice(0, 6).map(({ h, near }, i) => `
    <div class="reco">
      <div class="reco-img"><img src="${img('hotel-' + h.name, 500, 340)}" alt="" loading="lazy">
        ${near ? '<span class="reco-badge">동선 근처</span>' : ''}${h.level === t.budget ? '<span class="reco-badge alt">같은 예산</span>' : ''}</div>
      <div class="reco-body">
        <p class="reco-meta"><span class="type stay">${esc(h.type)}</span> ${esc(h.area)} · ${h.level}</p>
        <h4>${esc(h.name)}</h4>
        <p class="reco-why">${esc(h.why)}</p>
        <div class="tags">${h.tags.map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</div>
        <div class="reco-foot">
          <span>1박 <b>${maxLabel(maxOf(h.price))}</b></span>
          <span class="reco-links"><a href="${mapLink(h.name)}" target="_blank" rel="noopener">지도</a><a href="https://www.booking.com/searchresults.ko.html?ss=${encodeURIComponent(h.name)}" target="_blank" rel="noopener">예약 검색 ›</a></span>
        </div>
      </div>
    </div>`).join('') : '<p class="muted">이 예산대의 추천 숙소가 아직 없어요.</p>';
}

function stayHTML() {
  const levels = BUDGETS.filter((b) => recoStays().some((x) => x.h.level === b));
  return `<section class="d-sec" id="s-stay">
    <h2>숙소 정보</h2>
    ${t.stay.length ? '<h3 class="sub-h">작성자가 묵은 곳</h3>' : '<p class="muted">당일치기 일정이라 묵은 숙소가 없어요. 1박으로 늘린다면 아래 숙소를 참고하세요.</p>'}
    <div class="stays">${t.stay.map((s, i) => `
      <div class="stay-card">
        ${t.fromDb ? '' : `<img src="${img(t.id + '-stay' + i, 400, 300)}" alt="">`}
        <div>${s.area ? `<span class="type stay">${esc(s.area)}</span>` : ''}<h4>${esc(s.name)}</h4>
          <p class="muted">${s.nights}박${s.price ? ` · 1박 ${maxLabel(tv(t, s.price))}` : ''}</p>${s.memo ? `<p>${esc(s.memo)}</p>` : ''}
          <a href="${mapLink(s.name)}" target="_blank" rel="noopener">${ICON.pin} 지도</a></div>
      </div>`).join('')}</div>
    ${recoStays().length ? `
    <h3 class="sub-h">근처 다른 숙소</h3>
    <div class="f-chips reco-tabs">
      <button class="chip on" data-lv="">전체</button>
      ${levels.map((b) => `<button class="chip" data-lv="${b}">${b}</button>`).join('')}
    </div>
    <div class="recos" id="recos">${recoStayHTML()}</div>
    <p class="max-note">금액은 대략적인 최대치예요. 예약 전에 가격과 위치를 확인하세요.</p>` : ''}
  </section>`;
}

/* 수정·삭제는 본문 맨 아래에 (작성자 본인, 관리자) */
function ownerBarHTML() {
  if (!t.mine && !me.admin) return '';
  const msg = t.mine ? '내가 올린 일정이에요' : t.fromDb ? '관리자 권한으로 관리할 수 있어요' : '예시 일정이에요. 수정해서 저장하면 DB로 옮겨져요';
  return `<div class="owner-bar">
    <span class="muted sm">${msg}</span>
    <div><a class="btn btn-line btn-sm" href="edit.html?id=${t.id}">수정</a>${t.fromDb ? '<button class="btn btn-line btn-sm owner-del" data-delete>삭제</button>' : ''}</div>
  </div>`;
}

function tipsHTML() {
  return `<section class="d-sec" id="s-tips">
    <h2>팁과 후기</h2>
    <ul class="tips">${t.tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    ${t.review ? `<blockquote class="review">“${esc(t.review)}”<cite>— ${esc(t.author.name)}</cite></blockquote>` : ''}
  </section>`;
}

function commentsHTML() {
  const all = [...t.comments, ...dbComments];
  return `<section class="d-sec" id="s-comments">
    <h2>댓글 <span class="count">${all.length}</span></h2>
    <form class="c-form" id="cForm"><input placeholder="${me.user ? '댓글 남기기' : '로그인하고 댓글 남기기'}" maxlength="300" required><button class="btn btn-primary">등록</button></form>
    <ul class="comments">${all.length ? all.map((x) => `<li><span class="avatar sm">${esc(x.name[0])}</span><div><b>${esc(x.name)}</b><small>${x.date}${x.mine ? ` · <button class="c-del" data-cdel="${x.id}">삭제</button>` : ''}</small><p>${esc(x.text)}</p></div></li>`).join('') : '<li class="muted">아직 댓글이 없어요.</li>'}</ul>
  </section>`;
}

const domestic = c.continent === 'korea';
const backWord = domestic ? '돌아오는 날' : '귀국일';

/* 비행기로 가는 곳은 항공권 검색, 기차로 가는 국내 여행지는 KTX·SRT 예매 안내 */
function transportBoxHTML() {
  if (!r.airport && !r.train) {
    /* 직접 입력한 지역: 공항 코드를 몰라서 도시 이름으로 구글 항공권 검색 */
    return `<div class="box"><h3>항공권 검색</h3><p class="muted sm">${esc(r.name)}까지 가는 항공권</p><div class="f-btns"><a class="btn btn-primary" href="https://www.google.com/travel/flights?hl=ko&q=${encodeURIComponent(`Flights to ${r.name}`)}" target="_blank" rel="noopener">구글 항공권</a></div></div>`;
  }
  if (!r.airport) {
    return `<div class="box">
      <h3>기차 예매</h3>
      <p class="muted sm">${esc(r.train)}까지 KTX·SRT로 이동하는 일정이에요</p>
      <div class="f-btns">
        <a class="btn btn-primary" href="https://www.letskorail.com" target="_blank" rel="noopener">코레일 (KTX)</a>
        <a class="btn btn-line" href="https://etk.srail.kr" target="_blank" rel="noopener">SRT</a>
      </div>
      <p class="muted xs">새 창에서 예매 사이트로 이동해요. 주말·연휴는 일찍 예매하세요.</p>
    </div>`;
  }
  const d = new Date(); d.setDate(d.getDate() + 30);
  const froms = AIRPORTS.filter((a) => a.code !== r.airport && !(domestic && a.code === 'ICN'));
  return `<div class="box">
      <h3>항공권 검색</h3>
      <p class="muted sm">${r.name}(${r.airport}) 왕복 · ${durationLabel(t)} 기준</p>
      <label>출발 공항<select id="fFrom">${froms.map((a) => `<option value="${a.code}">${a.name} (${a.code})</option>`).join('')}</select></label>
      <label>출발일<input type="date" id="fDate" value="${d.toISOString().slice(0, 10)}"></label>
      <p class="muted sm" id="fRet"></p>
      <div class="f-btns">
        <a class="btn btn-primary" id="fSky" target="_blank" rel="noopener">스카이스캐너</a>
        <a class="btn btn-line" id="fGoogle" target="_blank" rel="noopener">구글 항공권</a>
      </div>
      <p class="muted xs">새 창에서 외부 사이트로 이동해요. 가격은 해당 사이트 기준이에요.</p>
    </div>`;
}

function asideHTML() {
  return `<aside class="aside"><div class="aside-in">
    <div class="box">
      <p class="muted">1인 최대 예상 경비</p>
      <p class="aside-price">${money(total)}</p>
      <p class="muted sm">${durationLabel(t)} · ${t.companion} · ${monthLabel(t)} 여행 기준</p>
    </div>
    ${transportBoxHTML()}
  </div></aside>`;
}

function relatedHTML() {
  const list = TRIPS.filter((x) => x.region === t.region && x.id !== t.id).sort((a, b) => b.likes - a.likes).slice(0, 4);
  if (!list.length) return '';
  return `<section class="sec"><div class="sec-hd"><div><h2>${r.name}의 다른 일정</h2></div>
    <a class="more" href="region.html?country=${c.id}&region=${r.id}">전체 보기 ›</a></div>
    <div class="grid">${list.map((x) => cardHTML(x)).join('')}</div></section>`;
}

/* ── 렌더 ── */
$('#detail').innerHTML = `
  ${heroHTML()}
  <div class="d-layout">
    <div class="d-main">
      ${headHTML()}
      <nav class="d-tabs">
        <a href="#s-summary">일정 요약</a><a href="#s-days">일차별 일정</a><a href="#s-cost">경비</a>
        <a href="#s-stay">숙소</a><a href="#s-tips">팁·후기</a><a href="#s-comments">댓글</a>
      </nav>
      ${summaryHTML()}${daysHTML()}${costHTML()}${stayHTML()}${tipsHTML()}${commentsHTML()}${ownerBarHTML()}
    </div>
    ${asideHTML()}
  </div>
  ${relatedHTML()}`;

/* 항공권 링크: 출발일 + 박수로 귀국일 계산 */
function updateFlights() {
  const from = $('#fFrom').value;
  const dep = new Date($('#fDate').value);
  if (isNaN(dep)) return;
  const ret = new Date(dep); ret.setDate(ret.getDate() + t.days - 1);
  const iso = (x) => x.toISOString().slice(0, 10);
  const yymmdd = (x) => iso(x).slice(2).replaceAll('-', '');
  $('#fRet').textContent = `${backWord} ${iso(ret).replaceAll('-', '.')} (자동 계산)`;
  $('#fSky').href = `https://www.skyscanner.co.kr/transport/flights/${from.toLowerCase()}/${r.airport.toLowerCase()}/${yymmdd(dep)}/${yymmdd(ret)}/`;
  $('#fGoogle').href = `https://www.google.com/travel/flights?hl=ko&q=${encodeURIComponent(`Flights to ${r.airport} from ${from} on ${iso(dep)} through ${iso(ret)}`)}`;
}
if ($('#fFrom')) {
  $('#fFrom').addEventListener('change', updateFlights);
  $('#fDate').addEventListener('change', updateFlights);
  updateFlights();
}

/* 좋아요·저장·공유·신고 */
document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]');
  if (a) {
    const k = a.dataset.act;
    a.disabled = true;
    const on = await store.toggle(k, t.id);
    a.disabled = false;
    if (on === null) return;
    dbCount[k] = Math.max(0, dbCount[k] + (on ? 1 : -1));
    a.classList.toggle('on', on);
    $('span', a).textContent = countOf(k).toLocaleString();
    toast(k === 'likes' ? (on ? '좋아요' : '좋아요 취소') : (on ? '저장했어요' : '저장을 취소했어요'));
  }
  const cdel = e.target.closest('[data-cdel]');
  if (cdel && confirm('댓글을 삭제할까요?')) {
    const { error } = await sb.from('comments').delete().eq('id', cdel.dataset.cdel);
    if (error) return toast('삭제하지 못했어요');
    dbComments = dbComments.filter((x) => x.id !== cdel.dataset.cdel);
    $('#s-comments').outerHTML = commentsHTML();
  }
  const lv = e.target.closest('[data-lv]');
  if (lv) {
    $$('.reco-tabs .chip').forEach((x) => x.classList.toggle('on', x === lv));
    $('#recos').innerHTML = recoStayHTML(lv.dataset.lv);
  }
  if (e.target.closest('[data-share]')) {
    navigator.clipboard?.writeText(location.href);
    toast('링크 복사됨');
  }
  if (e.target.closest('[data-report]')) {
    if (!me.user) return goLogin();
    if (!confirm('이 일정을 신고할까요? 관리자가 확인 후 조치해요.')) return;
    const { error } = await sb.from('reports').insert({ trip_id: t.id });
    toast(error ? '신고를 접수하지 못했어요' : '신고가 접수됐어요');
  }
  if (e.target.closest('[data-delete]') && t.fromDb && (t.mine || me.admin) && confirm('이 일정을 삭제할까요? 되돌릴 수 없어요.')) {
    const { error } = await sb.from('trips').delete().eq('id', t.id);
    if (error) return toast('삭제하지 못했어요. 잠시 후 다시 시도해 주세요.');
    location.href = t.mine ? 'my.html?deleted=1' : 'index.html';
  }
});

document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'cForm') return;
  e.preventDefault();
  if (!me.user) return goLogin();
  const text = $('input', e.target).value.trim();
  if (!text) return;
  const btn = $('button', e.target);
  btn.disabled = true;
  const { data, error } = await sb.from('comments').insert({ trip_id: t.id, body: text }).select('id, created_at').single();
  btn.disabled = false;
  if (error) return toast('댓글을 등록하지 못했어요');
  dbComments.push({ id: data.id, name: me.nickname || '나', text, date: data.created_at.slice(0, 10), mine: true });
  $('#s-comments').outerHTML = commentsHTML();
  toast('댓글을 등록했어요');
});

loadCounts();
loadComments();

/* 스크롤 위치에 따라 탭 강조 */
const tabLinks = $$('.d-tabs a');
const io = new IntersectionObserver((ents) => {
  ents.forEach((en) => {
    if (en.isIntersecting) tabLinks.forEach((l) => l.classList.toggle('on', l.getAttribute('href') === '#' + en.target.id));
  });
}, { rootMargin: '-40% 0px -55% 0px' });
$$('.d-sec').forEach((s) => io.observe(s));
bindCardSave();

/* 올리기·수정 직후 안내 */
if (param('saved')) {
  toast('저장했어요');
  history.replaceState(null, '', `detail.html?id=${t.id}`);
}
