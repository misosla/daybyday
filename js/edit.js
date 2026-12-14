/* 일정 올리기 / 수정
 * Supabase에 저장. 사진은 trip-photos 저장소에 올리고 주소만 일정에 넣음. 내가 올린 일정만 수정·삭제 가능(RLS).
 * 폼은 draft(작성 중인 일정)로 그리고, 장소 추가·삭제·순서 변경 때는 화면 값을 draft에 모은 뒤 다시 그림. */

const PLACE_TYPES = ['관광', '맛집', '카페', '쇼핑', '숙소', '체험', '이동'];
const COST_KEYS = ['항공', '숙소', '식비', '교통', '입장·체험', '쇼핑'];
const editId = param('id');
/* 수정: 내 일정, 또는 관리자는 모든 일정. 코드에 있는 예시 일정은 관리자가 저장하면 DB로 옮겨짐(isSample) */
const editing = (() => {
  const x = editId ? TRIPS.find((tr) => tr.id === editId && (tr.mine || me.admin)) : null;
  if (!x || x.fromDb) return x;
  return { ...x, ...sampleToRow(x).data, isSample: true };
})();

const blankPlace = () => ({ time: '', type: '관광', name: '', memo: '', cost: '', move: '', photo: '' });
const blankDay = () => ({ title: '', places: [blankPlace()] });

let draft = editing ? withBlankRows(JSON.parse(JSON.stringify(editing))) : {
  title: '', summary: '', cover: '', region: '', nights: 2, days: 3, month: '',
  themes: [], companion: '', budget: '', cost: {}, stay: [], tips: [], review: '',
  schedule: [blankDay(), blankDay(), blankDay()],
};
let newRegion = null; // '직접 입력'으로 만든 지역 { country, name }
let newCountry = null; // '직접 입력'으로 만든 나라 { continent, name } (이때 지역도 직접 입력)

/* 수정할 때 장소가 없는 날은 빈 입력 칸을 하나 넣어 둠 */
function withBlankRows(tr) {
  tr.schedule.forEach((d) => { if (!d.places.length) d.places.push(blankPlace()); });
  spreadStays(tr);
  return tr;
}

/* ── 사진: 큰 사진은 줄여서 저장 (브라우저 저장 공간이 작아서) ── */
function compress(file, max) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => {
        const s = Math.min(1, max / Math.max(im.width, im.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(im.width * s);
        cv.height = Math.round(im.height * s);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        resolve(cv.toDataURL('image/jpeg', 0.8));
      };
      im.onerror = reject;
      im.src = fr.result;
    };
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}

/* ── 지역 선택 (대륙 → 나라 → 지역) ── */
function regionPick() {
  const r = draft.region && region(draft.region);
  const cId = newCountry ? '__newc' : newRegion ? newRegion.country : r ? r.country : (draft._country || '');
  const contId = newCountry ? newCountry.continent : cId ? country(cId).continent : (draft._cont || '');
  const opt = (v, label, sel) => `<option value="${v}" ${sel ? 'selected' : ''}>${label}</option>`;
  return `
    <div class="ed-row3">
      <select id="fCont"><option value="">대륙</option>${CONTINENTS.map((x) => opt(x.id, x.name, x.id === contId)).join('')}</select>
      <select id="fCountry" ${contId ? '' : 'disabled'}><option value="">나라</option>${contId ? countriesOf(contId).map((x) => opt(x.id, x.name, x.id === cId)).join('') + opt('__newc', '+ 목록에 없으면 직접 입력', !!newCountry) : ''}</select>
      ${newCountry ? '<span></span>' : `<select id="fRegion" ${cId ? '' : 'disabled'}><option value="">지역</option>${cId ? regionsOf(cId).map((x) => opt(x.id, x.name, !newRegion && x.id === draft.region)).join('') : ''}${cId ? opt('__new', '+ 목록에 없으면 직접 입력', !!newRegion) : ''}</select>`}
    </div>
    ${newCountry || newRegion ? `<div class="ed-row3 ed-mt">
      ${newCountry ? `<input id="fNewCountry" placeholder="나라 이름 (예: 포르투갈)" value="${esc(newCountry.name)}">` : ''}
      <input id="fNewRegion" placeholder="지역 이름 (예: 리스본, 삿포로)" value="${esc(newRegion?.name || '')}">
    </div>` : ''}`;
}

function chips(name, items, selected, multi) {
  return `<div class="f-chips">${items.map((v) => `
    <label class="chip ${(multi ? selected.includes(v) : selected === v) ? 'on' : ''}">
      <input type="${multi ? 'checkbox' : 'radio'}" name="${name}" value="${v}" ${(multi ? selected.includes(v) : selected === v) ? 'checked' : ''} hidden>${v}
    </label>`).join('')}</div>`;
}

function placeHTML(x, d, j, n) {
  return `<li class="ed-place" data-d="${d}" data-j="${j}">
    <div class="ed-place-hd">
      <span class="ed-num">${j + 1}</span>
      <div class="ed-place-btns">
        <button type="button" data-move="-1" ${j === 0 ? 'disabled' : ''} aria-label="위로">↑</button>
        <button type="button" data-move="1" ${j === n - 1 ? 'disabled' : ''} aria-label="아래로">↓</button>
        <button type="button" data-del-place aria-label="장소 삭제">삭제</button>
      </div>
    </div>
    <div class="ed-grid">
      ${timeFieldHTML(x.time, draft.schedule[d]?.places[j - 1]?.time)}
      <label class="ed-f"><span>종류</span><select name="type">${PLACE_TYPES.map((v) => `<option ${v === x.type ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="ed-f ed-span2"><span>장소 이름 <em>*</em></span><input name="name" value="${esc(x.name)}" placeholder="예: 도톤보리"></label>
      <label class="ed-f ed-span4"><span>메모·팁</span><textarea name="memo" rows="2" placeholder="가 보니 어땠는지, 알아두면 좋은 점">${esc(x.memo)}</textarea></label>
      <label class="ed-f"><span>최대 금액 (1인, 원)</span><input type="number" name="cost" min="0" step="1000" value="${esc(x.cost || '')}" placeholder="0"></label>
      <label class="ed-f ed-span2"><span>다음 장소까지 이동</span><input name="move" value="${esc(x.move)}" placeholder="예: 지하철 10분"></label>
      <div class="ed-f"><span>사진</span>
        <div class="ed-photo-sm">${x.photo ? `<img src="${x.photo}" alt=""><button type="button" data-clear-photo>지우기</button>` : `<label class="ed-file-sm">사진 선택<input type="file" accept="image/*" data-place-photo hidden></label>`}</div>
        <input type="hidden" name="photo" value="${x.photo || ''}">
      </div>
      <div class="ed-span4 ed-map" data-map>${x.type === '이동' ? '' : mapPreviewHTML(x.name)}</div>
    </div>
  </li>`;
}

/* ── 구글 지도 미리보기: 장소·숙소 이름을 적으면 지역 이름과 함께 검색해서 작은 지도로 보여줌 ── */
function regionNameNow() {
  const v = $('#fRegion')?.value || draft.region;
  if (v === '__new' || newRegion) return $('#fNewRegion')?.value.trim() || newRegion?.name || '';
  const r = region(v);
  return r ? r.name : '';
}
function mapPreviewHTML(name) {
  if (!name || !name.trim()) return '';
  const q = `${name.trim()} ${regionNameNow()}`.trim();
  /* 키 없이 쓰는 구글 지도 임베드 주소 (검색어는 URL-safe base64) */
  const b64 = btoa(unescape(encodeURIComponent(q))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `<iframe src="https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1z${b64}!6i15!3m1!1sko!5m1!1sko" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="${esc(name)} 지도"></iframe>
    <p class="ed-map-foot">위치가 다르면 이름을 더 자세히 적어 주세요 (예: 지점명). <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}" target="_blank" rel="noopener">구글 지도에서 열기 ›</a></p>`;
}

function dayHTML(day, d) {
  return `<div class="ed-day" data-d="${d}">
    <div class="ed-day-hd"><span class="day-num">DAY<b>${d + 1}</b></span>
      <input name="dayTitle" value="${esc(day.title)}" placeholder="${d + 1}일차 제목 (예: 도착 & 미나미 먹방)"></div>
    <ol class="ed-places">${day.places.map((x, j) => placeHTML(x, d, j, day.places.length)).join('')}</ol>
    <button type="button" class="btn btn-line btn-sm" data-add-place="${d}">+ 장소 추가</button>
    ${d < draft.schedule.length - 1 ? dayStayHTML(day.stay, d) : ''}
  </div>`;
}

/* 그날 밤 묵은 숙소 (마지막 날은 돌아오는 날이라 없음) */
function dayStayHTML(s, d) {
  if (!s) {
    return `<div class="ed-daystay ed-daystay-empty">
      <button type="button" class="btn btn-line btn-sm" data-add-daystay="${d}">+ 이날 숙소 추가</button>
      ${d > 0 && draft.schedule[d - 1].stay ? `<button type="button" class="btn btn-line btn-sm" data-same-stay="${d}">전날 숙소에 계속 묵음</button>` : ''}
    </div>`;
  }
  return `<div class="ed-daystay">
    <div class="ed-daystay-hd"><b>${d + 1}일차 밤 숙소</b><button type="button" data-del-daystay="${d}">삭제</button></div>
    <div class="ed-grid">
      <label class="ed-f ed-span2"><span>숙소 이름</span><input name="sName" value="${esc(s.name)}" placeholder="예: 크로스 호텔 오사카"></label>
      <label class="ed-f"><span>동네</span><input name="sArea" value="${esc(s.area)}" placeholder="예: 난바"></label>
      <label class="ed-f"><span>1박 최대 금액 (원)</span><input type="number" name="sPrice" min="0" step="1000" value="${esc(s.price || '')}" placeholder="0"></label>
      <label class="ed-f ed-span4"><span>한 줄 메모</span><input name="sMemo" value="${esc(s.memo)}" placeholder="위치, 방 상태, 다시 묵을지 등"></label>
      <div class="ed-span4 ed-map" data-map>${mapPreviewHTML(s.name)}</div>
    </div>
  </div>`;
}

/* 예전 형식(전체 숙소 목록)만 있는 일정은 박 수대로 날짜에 나눠 넣음 */
function spreadStays(tr) {
  if (tr.schedule.some((d) => d.stay)) return;
  let d = 0;
  (tr.stay || []).forEach((s) => {
    for (let n = 0; n < (s.nights || 1) && d < tr.schedule.length - 1; n++, d++) {
      tr.schedule[d].stay = { name: s.name, area: s.area || '', price: s.price || '', memo: s.memo || '' };
    }
  });
}

/* 날짜별 숙소 → 전체 숙소 목록 (연달아 같은 곳이면 박 수를 합침) */
function staysFromDays(schedule) {
  const out = [];
  schedule.forEach((d, i) => {
    const s = d.stay;
    if (!s?.name) return;
    const last = out[out.length - 1];
    if (last && last.name === s.name && last._end === i - 1) { last.nights++; last._end = i; return; }
    out.push({ name: s.name, area: s.area, nights: 1, price: Number(s.price) || 0, memo: s.memo, _end: i });
  });
  return out.map(({ _end, ...s }) => s);
}

function render() {
  document.title = `${editing ? '일정 수정' : '일정 올리기'} | 데이바이데이`;
  $('#editor').innerHTML = `
  <div class="ed-head">
    <h1>${editing ? '일정 수정' : '일정 올리기'}</h1>
    <p class="muted"><em class="req">*</em> 표시는 꼭 입력해 주세요.</p>
  </div>
  <form id="edForm" novalidate>
    <section class="ed-sec">
      <h2>기본 정보</h2>
      <label class="ed-f"><span>제목 <em>*</em></span><input id="fTitle" value="${esc(draft.title)}" placeholder="예: 오사카 3박 4일 먹방 루트" maxlength="60"></label>
      <div class="ed-f"><span>대표 사진 <em>*</em> <small>목록 카드에 크게 보여요</small></span>
        <div class="ed-cover" id="fCoverBox">${draft.cover ? `<img src="${draft.cover}" alt=""><button type="button" class="btn btn-line btn-sm" data-clear-cover>다른 사진으로</button>` : `<label class="ed-file">사진 선택<input type="file" id="fCover" accept="image/*" hidden></label>`}</div>
      </div>
      <div class="ed-f"><span>지역 <em>*</em></span><div id="fRegionBox">${regionPick()}</div></div>
      <div class="ed-row3">
        <label class="ed-f"><span>기간 <em>*</em></span>
          <select id="fNights">${Array.from({ length: 15 }, (_, n) => `<option value="${n}" ${n === draft.nights ? 'selected' : ''}>${n === 0 ? '당일치기' : n + '박'}</option>`).join('')}</select></label>
        <label class="ed-f"><span>일수</span>
          <select id="fDays">${[draft.nights + 1, draft.nights + 2].map((n) => `<option value="${n}" ${n === draft.days ? 'selected' : ''}>${n}일${n === draft.nights + 2 ? ' (밤 비행기)' : ''}</option>`).join('')}</select></label>
        <label class="ed-f"><span>여행 시기 <em>*</em></span><input id="fMonth" inputmode="numeric" maxlength="7" autocomplete="off" placeholder="2026.10" value="${esc((draft.month || "").replace("-", "."))}"></label>
      </div>
      <label class="ed-f"><span>한 줄 소개</span><input id="fSummary" value="${esc(draft.summary)}" placeholder="예: 하루 다섯 끼, 걸어서 다닌 미나미 위주 일정" maxlength="80"></label>
    </section>

    <section class="ed-sec">
      <h2>카테고리</h2>
      <div class="ed-f"><span>테마 <small>여러 개 고를 수 있어요</small></span>${chips('themes', THEMES, draft.themes, true)}</div>
      <div class="ed-f"><span>동행 <em>*</em></span>${chips('companion', COMPANIONS, draft.companion)}</div>
      <div class="ed-f"><span>예산 <em>*</em></span>${chips('budget', BUDGETS, draft.budget)}</div>
    </section>

    <section class="ed-sec">
      <h2>날짜별 일정</h2>
      <p class="muted sm">하루에 다닌 곳을 순서대로 적어 주세요. 장소 이름만 적어도 괜찮아요. 그날 묵은 숙소는 날짜마다 따로 넣을 수 있어요.</p>
      ${draft.schedule.map(dayHTML).join('')}
    </section>

    <section class="ed-sec">
      <h2>경비 <small>선택 · 1인 최대 금액</small></h2>
      <div class="ed-costs">${COST_KEYS.map((k) => `<label class="ed-f"><span>${k}</span><input type="number" min="0" step="1000" name="cost" data-k="${k}" value="${esc(draft.cost[k] || '')}" placeholder="0"></label>`).join('')}</div>
    </section>

    <section class="ed-sec">
      <h2>팁과 후기 <small>선택</small></h2>
      <label class="ed-f"><span>팁 <small>한 줄에 하나씩</small></span><textarea id="fTips" rows="4" placeholder="예: 인기 맛집은 오픈 30분 전 도착">${esc((draft.tips || []).join('\n'))}</textarea></label>
      <label class="ed-f"><span>전체 후기</span><textarea id="fReview" rows="4">${esc(draft.review)}</textarea></label>
    </section>

    <div class="ed-bar">
      <div class="wrap ed-bar-in">
        ${editing && !editing.isSample ? '<button type="button" class="btn btn-line ed-del" data-delete>삭제</button>' : ''}
        <a class="btn btn-line" href="${editing ? `detail.html?id=${editing.id}` : 'index.html'}">취소</a>
        <button class="btn btn-primary">${editing ? '수정 완료' : '올리기'}</button>
      </div>
    </div>
  </form>`;
}

/* ── 화면 값 → draft ── */
function collect() {
  draft.title = $('#fTitle').value.trim();
  draft.summary = $('#fSummary').value.trim();
  draft.month = monthValue($('#fMonth').value);
  draft._cont = $('#fCont').value;
  draft._country = newCountry ? '' : $('#fCountry').value;
  if (newCountry) {
    newCountry.name = $('#fNewCountry')?.value.trim() || '';
    newRegion.name = $('#fNewRegion')?.value.trim() || '';
    draft.region = '';
  } else {
    const regVal = $('#fRegion').value;
    if (regVal && regVal !== '__new') { draft.region = regVal; newRegion = null; }
    if (!regVal && !newRegion) draft.region = '';
    if (newRegion) newRegion.name = $('#fNewRegion')?.value.trim() || '';
  }
  draft.themes = $$('input[name="themes"]:checked').map((x) => x.value);
  draft.companion = $('input[name="companion"]:checked')?.value || '';
  draft.budget = $('input[name="budget"]:checked')?.value || '';
  draft.schedule = $$('.ed-day').map((dayEl) => {
    const stEl = $('.ed-daystay:not(.ed-daystay-empty)', dayEl);
    const sv = (n) => $(`[name="${n}"]`, stEl).value.trim();
    return {
      title: $('input[name="dayTitle"]', dayEl).value.trim(),
      places: $$('.ed-place', dayEl).map((el) => {
        const v = (n) => $(`[name="${n}"]`, el).value;
        return { time: timeValue(v('time')) || v('time'), type: v('type'), name: v('name').trim(), memo: v('memo').trim(), cost: v('cost'), move: v('move').trim(), photo: v('photo') };
      }),
      ...(stEl ? { stay: { name: sv('sName'), area: sv('sArea'), price: sv('sPrice'), memo: sv('sMemo') } } : {}),
    };
  });
  draft.cost = {};
  $$('input[name="cost"][data-k]').forEach((x) => { if (Number(x.value) > 0) draft.cost[x.dataset.k] = Number(x.value); });
  draft.tips = $('#fTips').value.split('\n').map((x) => x.trim()).filter(Boolean);
  draft.review = $('#fReview').value.trim();
}

/* 다시 그리기만 함. 화면 값은 호출하는 쪽에서 먼저 collect()로 모아 둘 것 */
function rerender() {
  const y = scrollY;
  render();
  scrollTo(0, y);
}

/* 기간을 바꾸면 날짜 칸 수를 맞춤 (줄어들 때 적어 둔 내용이 있으면 확인) */
function setDays(days) {
  collect();
  const cur = draft.schedule.length;
  if (days < cur) {
    const lost = draft.schedule.slice(days).some((d) => d.title || d.places.some((x) => x.name));
    if (lost && !confirm(`${days + 1}일차 이후에 적어 둔 내용이 지워져요. 계속할까요?`)) return false;
    draft.schedule = draft.schedule.slice(0, days);
  }
  while (draft.schedule.length < days) draft.schedule.push(blankDay());
  draft.days = days;
  return true;
}

/* ── 검사 & 저장 ── */
function validate() {
  $$('.ed-err').forEach((x) => x.classList.remove('ed-err'));
  const errs = [];
  const mark = (el, msg) => { el.classList.add('ed-err'); errs.push({ el, msg }); };
  if (!draft.title) mark($('#fTitle'), '제목을 입력해 주세요');
  if (!draft.cover) mark($('#fCoverBox'), '대표 사진을 골라 주세요');
  if (newCountry && !newCountry.name) mark($('#fRegionBox'), '나라 이름을 입력해 주세요');
  else if (newRegion ? !newRegion.name : !draft.region) mark($('#fRegionBox'), '지역을 골라 주세요');
  if (!draft.month) mark($('#fMonth'), '여행 시기를 2026.10처럼 입력해 주세요');
  $$('.ed-place [name="time12"]').forEach((el) => { if (el.value && !time12Valid(el.value)) mark(el.closest('.ed-time'), '시간을 10:30처럼 입력해 주세요'); });
  if (!draft.companion) mark($('input[name="companion"]').closest('.ed-f'), '동행을 골라 주세요');
  if (!draft.budget) mark($('input[name="budget"]').closest('.ed-f'), '예산을 골라 주세요');
  $$('.ed-place').forEach((el) => {
    const filled = ['time', 'memo', 'cost', 'move', 'photo'].some((n) => $(`[name="${n}"]`, el).value);
    const name = $('[name="name"]', el);
    if (filled && !name.value.trim()) mark(name, '장소 이름을 입력해 주세요');
  });
  if (!draft.schedule.some((d) => d.places.some((x) => x.name))) mark($('.ed-place [name="name"]'), '장소를 하나 이상 입력해 주세요');
  if (errs.length) {
    errs[0].el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast(errs[0].msg);
  }
  return !errs.length;
}

/* 화면에서 고른 사진(data:...)을 저장소에 올리고 공개 주소로 바꿈. 이미 올라간 사진은 그대로 */
async function uploadPhoto(src) {
  if (!src || !src.startsWith('data:')) return src;
  const blob = await (await fetch(src)).blob();
  const path = `${me.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await sb.storage.from('trip-photos').upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw error;
  return sb.storage.from('trip-photos').getPublicUrl(path).data.publicUrl;
}

let saving = false;
async function save() {
  if (saving) return;
  collect();
  if (!validate()) return;

  /* 직접 입력한 나라·지역: 같은 이름이 이미 있으면(다른 회원이 먼저 만든 것 포함) 그걸 쓰고, 없으면 새로 만듦.
     일정 data 안에 같이 저장해 두어서, 이 일정을 불러올 때 메뉴·목록에도 나라·지역이 생김 */
  let regionId = draft.region;
  let customRegion = null;
  let customCountry = null;
  if (newCountry) {
    customCountry = COUNTRIES.find((c) => c.continent === newCountry.continent && c.name === newCountry.name)
      || { id: 'my-c-' + Date.now(), continent: newCountry.continent, name: newCountry.name, en: '', cover: 'my-c-' + newCountry.name };
    newRegion.country = customCountry.id;
  }
  if (newRegion) {
    const same = REGIONS.find((x) => x.country === newRegion.country && x.name === newRegion.name);
    customRegion = same || { id: 'my-r-' + Date.now(), country: newRegion.country, name: newRegion.name, en: '', airport: null, intro: '' };
    regionId = customRegion.id;
  } else if (editing?.customRegion?.id === regionId) {
    customRegion = editing.customRegion;
  }
  /* 기본 목록(data.js)에 없는 나라면 일정에 같이 저장 */
  const regCountry = customRegion ? customRegion.country : region(regionId)?.country;
  if (!customCountry && editing?.customCountry?.id === regCountry) customCountry = editing.customCountry;
  if (customCountry && !customCountry.id.startsWith('my-c-')) customCountry = null;
  if (customRegion && !customRegion.id.startsWith('my-r-')) customRegion = null;

  const btn = $('#edForm button.btn-primary');
  saving = true; btn.disabled = true; btn.textContent = '저장하는 중…';
  try {
    const cover = await uploadPhoto(draft.cover);
    const schedule = [];
    for (const [i, d] of draft.schedule.entries()) {
      const places = [];
      for (const x of d.places.filter((p) => p.name)) places.push({ ...x, cost: Number(x.cost) || 0, photo: await uploadPhoto(x.photo) });
      const last = i === draft.schedule.length - 1;
      const stay = !last && d.stay?.name ? { ...d.stay, price: Number(d.stay.price) || 0 } : null;
      schedule.push({ title: d.title || `${i + 1}일차`, places, ...(stay ? { stay } : {}) });
    }
    const data = {
      summary: draft.summary, cover,
      nights: draft.nights, days: draft.days, month: draft.month,
      themes: draft.themes, companion: draft.companion, budget: draft.budget,
      cost: draft.cost, stay: staysFromDays(schedule), schedule,
      tips: draft.tips, review: draft.review,
      ...(customRegion ? { customRegion } : {}),
      ...(customCountry ? { customCountry } : {}),
      /* 옮겨 온 예시 일정의 원래 작성자·작성일·좋아요 수·댓글은 그대로 유지 */
      ...(editing ? Object.fromEntries(['sampleId', 'authorName', 'authorTrips', 'baseLikes', 'baseSaves', 'createdAt', 'comments'].filter((k) => k in editing && (k !== 'createdAt' || editing.sampleId) && (k !== 'comments' || editing.sampleId)).map((k) => [k, editing[k]])) : {}),
    };
    const row = { region: regionId, title: draft.title, data };
    const res = editing && !editing.isSample
      ? await sb.from('trips').update(row).eq('id', editing.id).select('id').single()
      : await sb.from('trips').insert(row).select('id').single();
    if (res.error) throw res.error;
    location.href = `detail.html?id=${res.data.id}&saved=1`;
  } catch (err) {
    console.warn(err);
    toast('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
    saving = false; btn.disabled = false; btn.textContent = editing ? '수정 완료' : '올리기';
  }
}

/* ── 이벤트 ── */
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.id === 'fCover' && el.files[0]) {
    collect();
    draft.cover = await compress(el.files[0], 1400);
    rerender();
  } else if (el.matches('[data-place-photo]') && el.files[0]) {
    const box = el.closest('.ed-place');
    $('[name="photo"]', box).value = await compress(el.files[0], 800);
    collect();
    rerender();
  } else if (el.name === 'name' || el.name === 'sName') {
    /* 이름을 다 적고 칸을 벗어나면 지도 갱신 */
    const box = $('[data-map]', el.closest('.ed-place, .ed-daystay'));
    const isMove = el.name === 'name' && $('[name="type"]', el.closest('.ed-place')).value === '이동';
    if (box) box.innerHTML = isMove ? '' : mapPreviewHTML(el.value);
  } else if (el.name === 'type' && el.closest('.ed-place')) {
    const place = el.closest('.ed-place');
    $('[data-map]', place).innerHTML = el.value === '이동' ? '' : mapPreviewHTML($('[name="name"]', place).value);
  } else if (el.id === 'fCont') {
    draft._cont = el.value; draft._country = ''; draft.region = ''; newRegion = null; newCountry = null;
    $('#fRegionBox').innerHTML = regionPick();
  } else if (el.id === 'fCountry') {
    draft.region = '';
    if (el.value === '__newc') {
      newCountry = { continent: $('#fCont').value, name: '' }; newRegion = { country: '__newc', name: '' }; draft._country = '';
      $('#fRegionBox').innerHTML = regionPick();
      $('#fNewCountry').focus();
    } else {
      newCountry = null; newRegion = null; draft._country = el.value;
      $('#fRegionBox').innerHTML = regionPick();
    }
  } else if (el.id === 'fRegion') {
    if (el.value === '__new') {
      newRegion = { country: $('#fCountry').value, name: '' }; draft.region = '';
      $('#fRegionBox').innerHTML = regionPick();
      $('#fNewRegion').focus();
    } else { newRegion = null; draft.region = el.value; }
  } else if (el.id === 'fNights') {
    const n = Number(el.value);
    if (setDays(n + 1)) { draft.nights = n; rerender(); } else el.value = draft.nights;
  } else if (el.id === 'fDays') {
    if (setDays(Number(el.value))) rerender(); else el.value = draft.days;
  } else if (el.name === 'themes' || el.name === 'companion' || el.name === 'budget') {
    $$(`input[name="${el.name}"]`).forEach((x) => x.closest('.chip').classList.toggle('on', x.checked));
  }
});

document.addEventListener('click', async (e) => {
  const t = e.target;
  const place = t.closest('.ed-place');
  if (t.closest('[data-add-place]')) {
    collect(); draft.schedule[Number(t.closest('[data-add-place]').dataset.addPlace)].places.push(blankPlace()); rerender();
  } else if (t.closest('[data-move]') && place) {
    collect();
    const ps = draft.schedule[place.dataset.d].places;
    const j = Number(place.dataset.j); const k = j + Number(t.closest('[data-move]').dataset.move);
    [ps[j], ps[k]] = [ps[k], ps[j]];
    rerender();
  } else if (t.closest('[data-del-place]') && place) {
    collect();
    const ps = draft.schedule[place.dataset.d].places;
    ps.splice(Number(place.dataset.j), 1);
    if (!ps.length) ps.push(blankPlace());
    rerender();
  } else if (t.closest('[data-clear-photo]') && place) {
    $('[name="photo"]', place).value = ''; collect(); rerender();
  } else if (t.closest('[data-clear-cover]')) {
    collect(); draft.cover = ''; rerender();
  } else if (t.closest('[data-add-daystay]')) {
    collect(); draft.schedule[Number(t.closest('[data-add-daystay]').dataset.addDaystay)].stay = { name: '', area: '', price: '', memo: '' }; rerender();
  } else if (t.closest('[data-same-stay]')) {
    collect();
    const d = Number(t.closest('[data-same-stay]').dataset.sameStay);
    if (!draft.schedule[d - 1].stay?.name) return toast('전날 숙소 이름을 먼저 적어 주세요');
    draft.schedule[d].stay = { ...draft.schedule[d - 1].stay };
    rerender();
  } else if (t.closest('[data-del-daystay]')) {
    collect(); delete draft.schedule[Number(t.closest('[data-del-daystay]').dataset.delDaystay)].stay; rerender();
  } else if (t.closest('[data-delete]') && editing && !editing.isSample) {
    if (!confirm('이 일정을 삭제할까요? 되돌릴 수 없어요.')) return;
    const { error } = await sb.from('trips').delete().eq('id', editing.id);
    if (error) return toast('삭제하지 못했어요. 잠시 후 다시 시도해 주세요.');
    location.href = 'my.html?deleted=1';
  }
});

document.addEventListener('submit', (e) => {
  if (e.target.id !== 'edForm') return;
  e.preventDefault();
  save();
});

if (!me.user) {
  $('#editor').innerHTML = `<div class="empty" style="margin:80px 0"><p>일정을 올리려면 로그인해 주세요.</p><a class="btn btn-primary" href="login.html?next=${encodeURIComponent(location.pathname.split('/').pop() + location.search)}">로그인</a></div>`;
} else if (editId && !editing) {
  $('#editor').innerHTML = `<div class="empty"><p>내가 올린 일정만 수정할 수 있어요.${me.admin ? '' : ' (관리자는 관리자 계정으로 로그인해야 다른 사람 일정을 고칠 수 있어요)'}</p><a class="btn btn-line" href="index.html">홈으로</a></div>`;
} else {
  render();
}

/* 입력 중 엔터를 눌러도 저장되지 않게. 저장은 '올리기/수정 완료' 버튼으로만 (여러 줄 칸에서는 줄바꿈) */
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  const el = e.target;
  if (el.closest('#edForm') && el.tagName === 'INPUT') e.preventDefault();
});

/* ── 여행 시기(2026.10) · 시간(10:30): 숫자만 치면 모양을 맞추고, 다 쓰면 다음 칸으로 ── */
function monthValue(v) {
  const m = /^(\d{4})\.(\d{2})$/.exec(v.trim());
  return m && +m[2] >= 1 && +m[2] <= 12 ? `${m[1]}-${m[2]}` : '';
}
function timeValue(v) {
  const m = /^(\d{2}):(\d{2})$/.exec(v.trim());
  return m && +m[1] <= 23 && +m[2] <= 59 ? `${m[1]}:${m[2]}` : '';
}
function formatMonth(v) {
  let d = v.replace(/\D/g, '');
  if (d.length === 5 && d[4] > '1') d = d.slice(0, 4) + '0' + d[4]; // 20263 → 2026.03
  d = d.slice(0, 6);
  return d.length > 4 ? `${d.slice(0, 4)}.${d.slice(4)}` : d;
}
/* 시간은 오전/오후 버튼 + 12시간제 숫자(10:30)로 입력하고, 저장은 24시간제(22:30)로 */
function pad2(n) { return String(n).padStart(2, '0'); }
function timeFieldHTML(t24, prev24) {
  const v = timeValue(t24 || '');
  const pm = v ? +v.slice(0, 2) >= 12 : !!(prev24 && +prev24.slice(0, 2) >= 12); // 비어 있으면 앞 장소의 오전/오후를 따라감
  const shown = v ? `${pad2(+v.slice(0, 2) % 12 || 12)}:${v.slice(3)}` : '';
  return `<div class="ed-f"><span>시간</span>
    <div class="ed-time">
      <button type="button" class="${pm ? '' : 'on'}" data-ampm="am">오전</button>
      <button type="button" class="${pm ? 'on' : ''}" data-ampm="pm">오후</button>
      <input name="time12" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="10:30" value="${shown}">
    </div>
    <input type="hidden" name="time" value="${v}">
  </div>`;
}
function time12Valid(v) {
  const m = /^(\d{2}):(\d{2})$/.exec(v.trim());
  return !!m && +m[1] >= 1 && +m[1] <= 12 && +m[2] <= 59;
}
/* 화면의 오전/오후 + 12시간제 → 숨은 칸에 24시간제로 */
function syncTime(box) {
  const v = $('[name="time12"]', box).value;
  const pm = $('[data-ampm="pm"]', box).classList.contains('on');
  let out = '';
  if (time12Valid(v)) { const h = +v.slice(0, 2) % 12 + (pm ? 12 : 0); out = `${pad2(h)}:${v.slice(3)}`; }
  $('[name="time"]', box.closest('.ed-f')).value = out;
}
function formatTime(v) {
  let d = v.replace(/\D/g, '');
  if (d.length === 1 && d > '1') d = '0' + d; // 9 → 09 (12시간제라 2~9로 시작하면 한 자리 시)
  d = d.slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
}
document.addEventListener('input', (e) => {
  const el = e.target;
  const typing = (e.inputType || '').startsWith('insert');
  if (el.id === 'fMonth') {
    if (typing) el.value = formatMonth(el.value);
    if (typing && monthValue(el.value)) $('#fSummary').focus();
  } else if (el.name === 'time12') {
    if (typing) el.value = formatTime(el.value);
    syncTime(el.closest('.ed-time'));
    if (typing && time12Valid(el.value)) $('[name="name"]', el.closest('.ed-place')).focus();
  }
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ampm]');
  if (!b) return;
  const box = b.closest('.ed-time');
  $$('[data-ampm]', box).forEach((x) => x.classList.toggle('on', x === b));
  syncTime(box);
  const input = $('[name="time12"]', box);
  if (!input.value) input.focus();
});
