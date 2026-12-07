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
const dayCost = (d) => d.places.reduce((a, x) => a + maxOf(x.cost), 0);

/* 일차별 숙박: 그날 '숙소' 장소 → 없으면 전날 숙소 유지, 마지막 날은 귀국 */
function staysByDay() {
  let cur = t.stay[0]?.name || '';
  return t.schedule.map((d, i) => {
    if (i === t.schedule.length - 1) return '—';
    const s = [...d.places].reverse().find((x) => x.type === '숙소');
    if (s) cur = s.name.replace(/\s*\(.*\)/, '').replace(/ (체크인|재체크인)$/, '');
    return cur;
  });
}

function heroHTML() {
  return `
  <p class="crumb"><a href="index.html">홈</a> › <a href="region.html?country=${c.id}">${c.name}</a> › <a href="region.html?country=${c.id}&region=${r.id}">${r.name}</a></p>
  <div class="gallery">
    <img class="g-main" src="${img(t.id, 1200, 800)}" alt="">
    <img src="${img(t.id + '-g1', 600, 400)}" alt="">
    <img src="${img(t.id + '-g2', 600, 400)}" alt="">
  </div>`;
}

function headHTML() {
  const liked = store.has('likes', t.id);
  const saved = store.has('saves', t.id);
  return `
  <div class="d-head">
    <p class="card-loc">${c.name} · ${r.name}</p>
    <h1>${esc(t.title)}</h1>
    <p class="d-sum">${esc(t.summary)}</p>
    <div class="tags">${t.themes.map((x) => `<span class="tag">#${x}</span>`).join('')}<span class="tag">#${t.companion}</span><span class="tag">#${t.budget}</span></div>
    <div class="d-author">
      <span class="avatar">${esc(t.author.name[0])}</span>
      <div><b>${esc(t.author.name)}</b><small>공유한 일정 ${t.author.trips}개 · ${t.createdAt.replaceAll('-', '.')} 작성</small></div>
      <div class="d-actions">
        <button class="act ${liked ? 'on' : ''}" data-act="likes">♥ <span>${(t.likes + (liked ? 1 : 0)).toLocaleString()}</span></button>
        <button class="act ${saved ? 'on' : ''}" data-act="saves">★ <span>${(t.saves + (saved ? 1 : 0)).toLocaleString()}</span></button>
        <button class="act" data-share>공유</button>
        <button class="act act-ghost" data-report>신고</button>
      </div>
    </div>
  </div>
  <div class="info-grid">
    <div><small>여행 기간</small><b>${durationLabel(t)}</b></div>
    <div><small>여행 시기</small><b>${monthLabel(t)}</b></div>
    <div><small>동행</small><b>${t.companion}</b></div>
    <div><small>예산</small><b>${t.budget}</b></div>
    <div><small>1인 최대 예상 경비</small><b class="accent">${manwon(total)}</b></div>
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

function daysHTML() {
  return `<section class="d-sec" id="s-days">
    <h2>일차별 일정</h2>
    <div class="day-nav">${t.schedule.map((d, i) => `<a href="#day${i + 1}">DAY ${i + 1}</a>`).join('')}</div>
    ${t.schedule.map((d, i) => `
      <article class="day" id="day${i + 1}">
        <header class="day-hd">
          <span class="day-num">DAY<b>${i + 1}</b></span>
          <div><h3>${esc(d.title)}</h3><p>장소 ${d.places.length}곳 · 이날 최대 ${manwon(dayCost(d))} (항공·숙박 제외)</p></div>
        </header>
        <ol class="tl">${d.places.map((x, j) => placeHTML(x, `${i}-${j}`)).join('')}</ol>
      </article>`).join('')}
  </section>`;
}

function placeHTML(x, key) {
  const m = TYPE_META[x.type] || TYPE_META.관광;
  const photo = x.type !== '이동';
  return `<li class="tl-item">
    <span class="tl-time">${x.time}</span>
    <span class="tl-dot ${m.cls}">${m.icon}</span>
    <div class="tl-card">
      <div class="tl-main">
        <span class="type ${m.cls}">${x.type}</span>
        <h4>${esc(x.name)}</h4>
        ${x.memo ? `<p class="tl-memo">💡 ${esc(x.memo)}</p>` : ''}
        <div class="tl-meta">
          ${x.cost ? `<span class="max">💰 ${maxLabel(maxOf(x.cost))}</span>` : ''}
          <a href="${mapLink(x.name)}" target="_blank" rel="noopener">📍 구글 지도에서 보기</a>
        </div>
      </div>
      ${photo ? `<img class="tl-photo" src="${img(t.id + '-' + key, 300, 300)}" alt="" loading="lazy">` : ''}
    </div>
    ${x.move ? `<div class="tl-move">${esc(x.move)}</div>` : ''}
  </li>`;
}

function costHTML() {
  const entries = Object.entries(t.cost).map(([k, v]) => [k, maxOf(v)]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const max = entries[0][1];
  return `<section class="d-sec" id="s-cost">
    <h2>최대 예상 경비 <small>1인 기준 · 참고용</small></h2>
    <div class="cost-box">
      <div class="cost-total"><small>이 정도면 충분해요</small><b>${maxLabel(total)}</b><p>항공 제외 하루 최대 ${manwon(Math.ceil((total - maxOf(t.cost.항공 || 0)) / t.days / 10000) * 10000)}</p></div>
      <ul class="bars">${entries.map(([k, v]) => `<li><span class="bar-k">${k}</span><span class="bar"><i style="width:${(v / max) * 100}%"></i></span><span class="bar-v">${manwon(v)}<em>${Math.round((v / total) * 100)}%</em></span></li>`).join('')}</ul>
    </div>
    <p class="max-note">ⓘ ${MAX_NOTE}</p>
  </section>`;
}

function stayHTML() {
  return `<section class="d-sec" id="s-stay">
    <h2>숙소 정보</h2>
    <div class="stays">${t.stay.map((s, i) => `
      <div class="stay-card">
        <img src="${img(t.id + '-stay' + i, 400, 300)}" alt="">
        <div><span class="type stay">${esc(s.area)}</span><h4>${esc(s.name)}</h4>
          <p class="muted">${s.nights}박 · 1박 ${maxLabel(maxOf(s.price))}</p>${s.memo ? `<p>${esc(s.memo)}</p>` : ''}
          <a href="${mapLink(s.name)}" target="_blank" rel="noopener">📍 구글 지도에서 보기</a></div>
      </div>`).join('')}</div>
  </section>`;
}

function tipsHTML() {
  return `<section class="d-sec" id="s-tips">
    <h2>꿀팁 & 후기</h2>
    <ul class="tips">${t.tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    ${t.review ? `<blockquote class="review">“${esc(t.review)}”<cite>— ${esc(t.author.name)}</cite></blockquote>` : ''}
  </section>`;
}

function commentsHTML() {
  const mine = store.get('comments:' + t.id);
  const all = [...t.comments, ...mine];
  return `<section class="d-sec" id="s-comments">
    <h2>댓글 <span class="count">${all.length}</span></h2>
    <form class="c-form" id="cForm"><input placeholder="이 일정에 대해 궁금한 점이나 후기를 남겨주세요" maxlength="300" required><button class="btn btn-primary">등록</button></form>
    <ul class="comments">${all.length ? all.map((x) => `<li><span class="avatar sm">${esc(x.name[0])}</span><div><b>${esc(x.name)}</b><small>${x.date}</small><p>${esc(x.text)}</p></div></li>`).join('') : '<li class="muted">첫 댓글을 남겨보세요.</li>'}</ul>
  </section>`;
}

function asideHTML() {
  const d = new Date(); d.setDate(d.getDate() + 30);
  return `<aside class="aside"><div class="aside-in">
    <div class="box">
      <p class="muted">1인 최대 예상 경비</p>
      <p class="aside-price">${manwon(total)}</p>
      <p class="muted sm">${durationLabel(t)} · ${t.companion} · ${monthLabel(t)} 여행 기준</p>
      <p class="max-note">ⓘ 대략적인 최대 금액이에요. 실제와 다를 수 있어요.</p>
    </div>
    <div class="box">
      <h3>✈️ 항공권 검색</h3>
      <p class="muted sm">${r.name}(${r.airport}) 왕복 · ${durationLabel(t)} 기준</p>
      <label>출발 공항<select id="fFrom">${AIRPORTS.map((a) => `<option value="${a.code}">${a.name} (${a.code})</option>`).join('')}</select></label>
      <label>출발일<input type="date" id="fDate" value="${d.toISOString().slice(0, 10)}"></label>
      <p class="muted sm" id="fRet"></p>
      <div class="f-btns">
        <a class="btn btn-primary" id="fSky" target="_blank" rel="noopener">스카이스캐너</a>
        <a class="btn btn-line" id="fGoogle" target="_blank" rel="noopener">구글 항공권</a>
      </div>
      <p class="muted xs">새 창에서 외부 사이트로 이동해요. 가격은 해당 사이트 기준이에요.</p>
    </div>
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
        <a href="#s-stay">숙소</a><a href="#s-tips">꿀팁·후기</a><a href="#s-comments">댓글</a>
      </nav>
      ${summaryHTML()}${daysHTML()}${costHTML()}${stayHTML()}${tipsHTML()}${commentsHTML()}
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
  $('#fRet').textContent = `귀국일 ${iso(ret).replaceAll('-', '.')} (자동 계산)`;
  $('#fSky').href = `https://www.skyscanner.co.kr/transport/flights/${from.toLowerCase()}/${r.airport.toLowerCase()}/${yymmdd(dep)}/${yymmdd(ret)}/`;
  $('#fGoogle').href = `https://www.google.com/travel/flights?hl=ko&q=${encodeURIComponent(`Flights to ${r.airport} from ${from} on ${iso(dep)} through ${iso(ret)}`)}`;
}
$('#fFrom').addEventListener('change', updateFlights);
$('#fDate').addEventListener('change', updateFlights);
updateFlights();

/* 좋아요·저장·공유·신고 */
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]');
  if (a) {
    const k = a.dataset.act;
    const on = store.toggle(k, t.id);
    a.classList.toggle('on', on);
    $('span', a).textContent = (t[k] + (on ? 1 : 0)).toLocaleString();
    toast(k === 'likes' ? (on ? '좋아요를 눌렀어요' : '좋아요를 취소했어요') : (on ? '저장한 일정에 추가했어요' : '저장을 취소했어요'));
  }
  if (e.target.closest('[data-share]')) {
    navigator.clipboard?.writeText(location.href);
    toast('링크를 복사했어요');
  }
  if (e.target.closest('[data-report]') && confirm('이 일정을 신고할까요? 관리자가 확인 후 조치해요.')) toast('신고가 접수됐어요');
});

document.addEventListener('submit', (e) => {
  if (e.target.id !== 'cForm') return;
  e.preventDefault();
  const text = $('input', e.target).value.trim();
  if (!text) return;
  const list = store.get('comments:' + t.id);
  list.push({ name: '나', text, date: new Date().toISOString().slice(0, 10) });
  store.set('comments:' + t.id, list);
  $('#s-comments').outerHTML = commentsHTML();
  toast('댓글을 등록했어요');
});

/* 스크롤 위치에 따라 탭 강조 */
const tabLinks = $$('.d-tabs a');
const io = new IntersectionObserver((ents) => {
  ents.forEach((en) => {
    if (en.isIntersecting) tabLinks.forEach((l) => l.classList.toggle('on', l.getAttribute('href') === '#' + en.target.id));
  });
}, { rootMargin: '-40% 0px -55% 0px' });
$$('.d-sec').forEach((s) => io.observe(s));
bindCardSave();
