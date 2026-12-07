/* 대륙/나라/지역별 일정 목록: 테마 컬렉션 섹션 + 카테고리 필터 */

const state = {
  continent: param('continent'),
  country: param('country'),
  region: param('region'),
  q: param('q') || '',
  col: param('col') || '',
  duration: param('duration') || '',
  themes: (param('themes') || '').split(',').filter(Boolean),
  companion: param('companion') || '',
  season: param('season') || '',
  budget: param('budget') || '',
  sort: param('sort') || 'popular',
};
if (state.region && !state.country) state.country = region(state.region)?.country;
if (state.country) state.continent = country(state.country)?.continent;
/* 나라가 하나뿐인 대륙(국내)은 바로 그 나라로 */
if (state.continent && !state.country && countriesOf(state.continent).length === 1) state.country = countriesOf(state.continent)[0].id;

/* 현재 대륙/나라/지역/검색어 범위의 일정 */
function scoped() {
  return TRIPS.filter((t) => {
    const r = region(t.region);
    const c = country(r.country);
    if (state.continent && c.continent !== state.continent) return false;
    if (state.country && r.country !== state.country) return false;
    if (state.region && t.region !== state.region) return false;
    if (state.q) {
      const hay = [t.title, t.summary, r.name, c.name, continentOf(c.id).name, ...t.themes, t.companion].join(' ');
      if (!state.q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

function hasFilter() {
  return state.col || state.duration || state.themes.length || state.companion || state.season || state.budget;
}

function filtered() {
  const col = COLLECTIONS.find((c) => c.key === state.col);
  const list = scoped().filter((t) =>
    (!col || col.test(t)) &&
    (!state.duration || durationBucket(t) === state.duration) &&
    (!state.themes.length || state.themes.every((x) => t.themes.includes(x))) &&
    (!state.companion || t.companion === state.companion) &&
    (!state.season || season(t) === state.season) &&
    (!state.budget || t.budget === state.budget));
  const sorters = {
    popular: (a, b) => b.likes - a.likes,
    recent: (a, b) => b.createdAt.localeCompare(a.createdAt),
    cheap: (a, b) => totalCost(a) - totalCost(b),
    saves: (a, b) => b.saves - a.saves,
  };
  return list.sort(sorters[state.sort]);
}

function syncURL() {
  const u = new URLSearchParams();
  Object.entries(state).forEach(([k, v]) => {
    const val = Array.isArray(v) ? v.join(',') : v;
    if (val && !(k === 'sort' && val === 'popular')) u.set(k, val);
  });
  history.replaceState(null, '', '?' + u.toString());
}

/* ── 히어로 & 나라/지역 탭 ── */
function renderHero() {
  const r = state.region && region(state.region);
  const c = state.country && country(state.country);
  const ct = state.continent && CONTINENTS.find((x) => x.id === state.continent);
  const single = ct && countriesOf(ct.id).length === 1;
  const count = scoped().length;
  let title, sub, en, seed;
  if (r) { title = r.name; en = r.en; sub = r.intro; seed = r.id + '-hero'; }
  else if (c) { title = c.name; en = c.en; sub = `${c.name}의 모든 지역 일정을 모아봤어요`; seed = c.cover; }
  else if (ct) { title = ct.name; en = ct.en; sub = `${ct.name} 여행자들의 일정을 나라별로 찾아보세요`; seed = ct.id + '-continent'; }
  else { title = state.q ? `'${state.q}' 검색 결과` : '전체 일정'; en = state.q ? 'SEARCH' : 'ALL TRIPS'; sub = '실제 여행자들이 다녀온 루트'; seed = 'search-hero'; }
  document.title = `${title} 여행 일정 | 데이바이데이`;
  const crumb = ['<a href="index.html">홈</a>'];
  if (ct) crumb.push(`<a href="${contURL(ct.id)}">${ct.name}</a>`);
  if (c && !single) crumb.push(`<a href="${countryURL(c.id)}">${c.name}</a>`);
  if (r) crumb.push(r.name);
  $('#hero').innerHTML = `
    <img src="${img(seed, 1600, 600)}" alt="">
    <div class="r-hero-dim"></div>
    <div class="wrap r-hero-in">
      <p class="crumb">${crumb.join(' › ')}</p>
      <p class="r-hero-en">${en}</p>
      <h1>${esc(title)}</h1>
      <p class="r-hero-sub">${esc(sub)}</p>
      <p class="r-hero-count">여행자 일정 <b>${count}</b>개</p>
    </div>`;

  if (!ct) { $('.r-tabs-bar').style.display = 'none'; return; }
  /* 1줄: 대륙 안의 나라 탭 (국내처럼 나라가 하나면 생략) */
  if (!single) {
    $('#countryTabs').innerHTML =
      `<a class="r-tab ${!c ? 'on' : ''}" href="${contURL(ct.id)}">${ct.name} 전체</a>` +
      countriesOf(ct.id).map((x) => `<a class="r-tab ${c && c.id === x.id ? 'on' : ''} ${countTrips(x.id) ? '' : 'dim'}" href="${countryURL(x.id)}">${x.name}<span>${countTrips(x.id)}</span></a>`).join('');
  } else $('#countryTabs').remove();
  /* 2줄: 나라 안의 지역 탭 */
  const regs = c ? regionsOf(c.id) : [];
  if (regs.length) {
    $('#regionTabs').innerHTML =
      `<a class="r-chip ${!r ? 'on' : ''}" href="${countryURL(c.id)}">${c.name} 전체</a>` +
      regs.map((x) => `<a class="r-chip ${r && r.id === x.id ? 'on' : ''}" href="${regionURL(x)}">${x.name}<span>${TRIPS.filter((t) => t.region === x.id).length}</span></a>`).join('');
  } else $('#regionTabs').remove();
}

/* ── 테마 원형 바로가기 ── */
function renderCircles() {
  const base = scoped();
  const cols = COLLECTIONS.filter((col) => base.some(col.test));
  if (!cols.length) { $('#themeSec').style.display = 'none'; return; }
  $('#themeCircles').innerHTML = cols.map((col) => {
    const first = base.filter(col.test).sort((a, b) => b.likes - a.likes)[0];
    return `<button class="circle ${state.col === col.key ? 'on' : ''}" data-col="${col.key}">
      <span class="circle-img"><img src="${img(first.id + '-c', 300, 300)}" alt=""><span class="circle-dim"></span>
        <span class="circle-txt"><em>${col.icon}</em>${col.title}</span></span>
      <span class="circle-cnt">${base.filter(col.test).length}개 일정</span>
    </button>`;
  }).join('');
}

/* ── 필터 ── */
function chipRow(label, key, items, multi) {
  return `<div class="f-row"><span class="f-label">${label}</span><div class="f-chips">
    <button class="chip ${(multi ? !state[key].length : !state[key]) ? 'on' : ''}" data-f="${key}" data-v="">전체</button>
    ${items.map((v) => `<button class="chip ${(multi ? state[key].includes(v) : state[key] === v) ? 'on' : ''}" data-f="${key}" data-v="${v}" ${multi ? 'data-multi' : ''}>${v}</button>`).join('')}
  </div></div>`;
}

function renderFilter() {
  $('#filter').innerHTML = `
    ${chipRow('기간', 'duration', DURATIONS)}
    ${chipRow('테마', 'themes', THEMES, true)}
    ${chipRow('동행', 'companion', COMPANIONS)}
    ${chipRow('계절', 'season', SEASONS)}
    ${chipRow('예산', 'budget', BUDGETS)}`;
}

/* ── 본문 ── */
function sectionHTML({ id, icon, title, desc, list, col, rank }) {
  return `<section class="sec" id="${id}">
    <div class="sec-hd">
      <div><h2>${icon ? `<span class="sec-icon">${icon}</span>` : ''}${title}</h2>${desc ? `<p>${desc}</p>` : ''}</div>
      ${col ? `<button class="more" data-col="${col}">전체 ${list.length}개 보기 ›</button>` : ''}
    </div>
    <div class="grid">${list.slice(0, 4).map((t, i) => cardHTML(t, { rank: rank ? i + 1 : 0 })).join('')}</div>
  </section>`;
}

function renderCurated() {
  const base = scoped();
  if (!base.length) return firstTripHTML();
  const where = state.region ? region(state.region).name : state.country ? country(state.country).name : state.continent ? CONTINENTS.find((x) => x.id === state.continent).name : '';
  let html = sectionHTML({ id: 'best', icon: '🏆', title: `이번 주 ${where} 인기 일정`, desc: '좋아요를 가장 많이 받은 루트', list: [...base].sort((a, b) => b.likes - a.likes), rank: true });

  const cols = COLLECTIONS.filter((col) => base.some(col.test));
  cols.forEach((col, i) => {
    html += sectionHTML({ id: 'col-' + col.key, icon: col.icon, title: col.title, desc: col.desc, list: base.filter(col.test).sort((a, b) => b.likes - a.likes), col: col.key });
    if (i === 2) html += `
      <section class="banner">
        <div><p class="banner-eyebrow">다녀온 여행이 있나요?</p><h3>당신의 일정이 누군가의 여행이 돼요</h3><p>일차별 루트와 꿀팁을 공유해 주세요</p></div>
        <a href="#" class="btn btn-white" data-todo>내 일정 등록하기</a>
      </section>`;
  });

  html += `<section class="sec" id="byDuration">
    <div class="sec-hd"><div><h2><span class="sec-icon">🗓️</span>기간별로 보기</h2><p>여행 일수에 맞는 일정을 골라보세요</p></div></div>
    <div class="tabs" id="durTabs">${DURATIONS.filter((d) => base.some((t) => durationBucket(t) === d)).map((d, i) => `<button class="tab ${i === 0 ? 'on' : ''}" data-dur="${d}">${d}</button>`).join('')}</div>
    <div class="grid" id="durGrid"></div>
  </section>`;
  return html;
}

function renderDurGrid(d) {
  $('#durGrid').innerHTML = scoped().filter((t) => durationBucket(t) === d).sort((a, b) => b.likes - a.likes).slice(0, 8).map((t) => cardHTML(t)).join('');
}

/* 아직 일정이 없는 나라/지역: 첫 일정 등록 안내 */
function firstTripHTML() {
  const name = state.region ? region(state.region).name : state.country ? country(state.country).name : state.q ? `'${esc(state.q)}'` : '이 지역';
  return `<div class="empty"><p class="empty-ico">🗺️</p><p><b>${name}</b> 일정이 아직 없어요.</p><p class="muted">다녀온 여행이 있다면 첫 번째 일정을 공유해 주세요!</p><a href="#" class="btn btn-primary" data-todo>내 일정 등록하기</a></div>`;
}

function emptyHTML() {
  return `<div class="empty"><p class="empty-ico">🧳</p><p>조건에 맞는 일정이 아직 없어요.</p><button class="btn btn-line" data-reset>필터 초기화</button></div>`;
}

function renderResults() {
  const list = filtered();
  const col = COLLECTIONS.find((c) => c.key === state.col);
  const active = [col && `${col.icon} ${col.title}`, state.duration, ...state.themes, state.companion, state.season, state.budget].filter(Boolean);
  return `<section class="sec">
    <div class="result-hd">
      <div>
        <h2>${col ? col.title : '검색 결과'} <span class="count">${list.length}</span></h2>
        <div class="active-chips">${active.map((a) => `<span>${a}</span>`).join('')}<button data-reset>초기화 ↺</button></div>
      </div>
      <select id="sort">
        <option value="popular">인기순</option><option value="saves">저장 많은 순</option>
        <option value="recent">최신순</option><option value="cheap">경비 낮은 순</option>
      </select>
    </div>
    ${list.length ? `<div class="grid">${list.map((t) => cardHTML(t)).join('')}</div>` : emptyHTML()}
  </section>`;
}

function render() {
  renderCircles();
  renderFilter();
  $('#filter').style.display = scoped().length ? '' : 'none';
  $('#content').innerHTML = hasFilter() ? renderResults() : renderCurated();
  if (!hasFilter()) { const f = $('#durTabs .tab'); if (f) renderDurGrid(f.dataset.dur); }
  if ($('#sort')) $('#sort').value = state.sort;
  syncURL();
}

/* ── 이벤트 ── */
document.addEventListener('click', (e) => {
  const colBtn = e.target.closest('[data-col]');
  if (colBtn) {
    state.col = state.col === colBtn.dataset.col ? '' : colBtn.dataset.col;
    render();
    $('#filter').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const chip = e.target.closest('[data-f]');
  if (chip) {
    const { f, v } = chip.dataset;
    if (chip.hasAttribute('data-multi')) {
      state[f] = state[f].includes(v) ? state[f].filter((x) => x !== v) : [...state[f], v];
    } else {
      state[f] = state[f] === v ? '' : v;
    }
    if (!v) state[f] = Array.isArray(state[f]) ? [] : '';
    render();
    return;
  }
  if (e.target.closest('[data-reset]')) {
    Object.assign(state, { col: '', duration: '', themes: [], companion: '', season: '', budget: '' });
    render();
    return;
  }
  const tab = e.target.closest('[data-dur]');
  if (tab) {
    $$('#durTabs .tab').forEach((x) => x.classList.toggle('on', x === tab));
    renderDurGrid(tab.dataset.dur);
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'sort') { state.sort = e.target.value; render(); }
});

renderHero();
render();
bindCardSave();
