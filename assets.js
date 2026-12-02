// 재산 현황 · 대출 · 고정지출
// 잔액·대출·고정지출은 모두 파이어베이스 settings 문서에 저장돼요 (깃허브에는 안 올라감)
import { normMerchant } from './parsers.js?v=8';

const DAY = 864e5;
const today = () => new Date(new Date().toDateString());
const dateOf = (s) => new Date(s + 'T00:00:00');

// 지난 내역에서 매달 나가는 돈 찾기 (최근 6개월 중 3달 이상, 금액이 비슷한 것)
export function findRecurring(txs, have = []) {
  const since = new Date(Date.now() - 190 * DAY);
  const g = {};
  for (const t of txs) {
    if (t.type !== 'out' || !t.memo || dateOf(t.date) < since) continue;
    const k = normMerchant(t.memo);
    if (!k || k.length < 2) continue;
    (g[k] ||= []).push(t);
  }
  const out = [];
  for (const [k, list] of Object.entries(g)) {
    const months = new Set(list.map((t) => t.date.slice(0, 7)));
    if (months.size < 3 || list.length > months.size * 2) continue;
    const amts = list.map((t) => t.amount).sort((a, b) => a - b);
    if (amts[amts.length - 1] > amts[0] * 1.6) continue;
    if (have.some((f) => f.match && (k.includes(f.match) || f.match.includes(k)))) continue;
    const days = list.map((t) => +t.date.slice(8)).sort((a, b) => a - b);
    out.push({ name: list[0].memo, match: k, amount: amts[Math.floor(amts.length / 2)], day: days[Math.floor(days.length / 2)],
      cat: list[0].cat, account: list[0].account, months: months.size });
  }
  return out.sort((a, b) => b.amount - a.amount).slice(0, 8);
}

// 이번 달에 냈는지
function paidThisMonth(f, txs, ym) {
  return txs.find((t) => t.type === 'out' && t.date.startsWith(ym) && f.match && normMerchant(t.memo).includes(f.match));
}

export function viewAssets(c) {
  const { S, ACC, won, esc, memberClass } = c;
  const bal = S.settings.balances || {};
  const fixed = S.settings.fixed || [];
  const isLoan = (f) => f.loan != null && f.loan !== false;
  const loans = fixed.filter(isLoan);
  const owners = ['공동', ...c.MEMBERS.map((m) => m.name)];
  const others = S.settings.others || [];
  const assetSum = ACC.reduce((a, x) => a + (bal[x.name]?.amount || 0), 0);
  const ownSum = others.reduce((a, o) => a + (+o.own || 0), 0);
  const debt = loans.filter((f) => !f.excludeNet).reduce((a, f) => a + (+f.loan || 0), 0);
  const ym = c.ymd(new Date()).slice(0, 7);
  const d0 = today();

  let html = `<div class="card hero" style="margin-top:12px">
    <div class="label">순자산</div>
    <div class="big num">${won(assetSum + ownSum - debt)}원</div>
    <div class="trio">
      <div><small>통장</small><b class="num">${won(assetSum)}</b></div>
      <div><small>보증금 등 (우리 돈)</small><b class="num">${won(ownSum)}</b></div>
      <div><small>갚을 대출</small><b class="num">${won(debt)}</b></div>
    </div></div>`;

  // 통장
  html += `<div class="sec">통장</div>`;
  for (const o of owners) {
    const list = ACC.filter((x) => x.owner === o);
    if (!list.length) continue;
    const sub = list.reduce((a, x) => a + (bal[x.name]?.amount || 0), 0);
    html += `<div class="day" style="margin-top:12px"><h3><span>${o === '공동' ? '공동' : `<em class="tag ${memberClass(o)}">${esc(o)}</em>`}</span><span class="num">${won(sub)}원</span></h3><div class="card">`;
    for (const x of list) {
      const b = bal[x.name];
      const old = b && (d0 - dateOf(b.at)) / DAY > 35;
      html += `<button class="row" data-bal="${esc(x.name)}">
        <span class="ico">${x.kind === '적금' ? '🐷' : x.kind === '저축' ? '🔒' : '🏦'}</span>
        <span class="t"><b>${esc(x.name)}</b><small>${b ? `${+b.at.slice(5, 7)}월 ${+b.at.slice(8)}일 기준 · ${esc(b.how || '직접')}${old ? ' · 오래됨' : ''}` : '잔액을 넣어 주세요'}</small></span>
        <span class="a num">${b ? won(b.amount) : '—'}</span></button>`;
    }
    html += `</div></div>`;
  }

  // 보증금 등
  html += `<div class="sec">보증금 · 기타 자산</div><div class="card" style="padding:4px 0">`;
  others.forEach((o, i) => {
    html += `<button class="row" data-other="${i}"><span class="ico">🔑</span>
      <span class="t"><b>${esc(o.name)}</b><small>총 ${won(o.amount)}원 · 우리 돈 ${won(o.own)}원${o.note ? ' · ' + esc(o.note) : ''}</small></span>
      <span class="a num">${won(o.own)}</span></button>`;
  });
  html += `<button class="row" data-other="new"><span class="ico">＋</span><span class="t"><b style="color:var(--key)">보증금·기타 자산 추가</b></span></button></div>`;

  // 대출
  html += `<div class="sec">대출</div><div class="card" style="padding:4px 0">`;
  if (!loans.length) html += `<div class="hint" style="padding:12px 16px;margin:0">전세대출처럼 갚고 있는 돈을 넣으면 순자산과 이자 나가는 날을 같이 봐요.</div>`;
  for (const f of loans) html += fixedRow(c, f, fixed.indexOf(f), ym, d0, true);
  html += `<button class="row" data-addfix="loan"><span class="ico">＋</span><span class="t"><b style="color:var(--key)">대출 추가</b></span></button></div>`;

  // 고정지출
  const reg = fixed.filter((f) => !isLoan(f));
  const regSum = fixed.reduce((a, f) => a + (+f.amount || 0), 0);
  const paidSum = fixed.reduce((a, f) => a + (paidThisMonth(f, S.txs, ym) ? +f.amount || 0 : 0), 0);
  html += `<div class="sec">매달 나가는 돈</div>
    <div class="hint" style="margin:6px 4px 0">이번 달 ${won(regSum)}원 중 ${won(paidSum)}원 나갔어요 (대출 포함)</div>
    <div class="card" style="padding:4px 0">`;
  [...reg].sort((a, b) => a.day - b.day).forEach((f) => { html += fixedRow(c, f, fixed.indexOf(f), ym, d0, false); });
  html += `<button class="row" data-addfix="fixed"><span class="ico">＋</span><span class="t"><b style="color:var(--key)">고정지출 추가</b></span></button></div>`;

  const sug = findRecurring(S.txs, fixed);
  if (sug.length) {
    c.S.suggest = sug;
    html += `<div class="sec">매달 나가는 것 같아요</div><div class="hint" style="margin:6px 4px 0">지난 내역에서 찾았어요. 누르면 고정지출에 넣어요.</div><div class="card" style="padding:4px 0">`;
    sug.forEach((s, i) => {
      html += `<button class="row" data-sug="${i}"><span class="ico">↻</span><span class="t"><b>${esc(s.name)}</b><small>매달 ${s.day}일쯤 · ${s.months}개월 동안</small></span><span class="a num">${won(s.amount)}</span></button>`;
    });
    html += `</div>`;
  }
  return html;
}

function fixedRow(c, f, i, ym, d0, isLoan) {
  const { won, esc, S } = c;
  const paid = paidThisMonth(f, S.txs, ym);
  const due = new Date(d0.getFullYear(), d0.getMonth(), Math.min(+f.day || 1, 28));
  const left = Math.round((due - d0) / DAY);
  const status = paid ? `<span style="color:var(--key)">${+paid.date.slice(8)}일 냄</span>`
    : left > 0 ? `D-${left}` : left === 0 ? '<b>오늘</b>' : '<span style="color:var(--accent)">아직 안 보임</span>';
  return `<button class="row" data-fix="${i}">
    <span class="ico">${isLoan ? '🏛' : '📅'}</span>
    <span class="t"><b>${esc(f.name)}</b><small>매달 ${+f.day}일 · ${won(f.amount)}원${isLoan ? ` · 남은 돈 ${f.loan ? won(f.loan) + '원' : '미입력'}${f.excludeNet ? ' · 순자산에서 뺌' : ''}` : ''}</small></span>
    <span class="a" style="font-size:13px;font-weight:600">${status}</span></button>`;
}

// ───────── 입력 창 ─────────
export function openBalance(c, name) {
  const b = (c.S.settings.balances || {})[name] || {};
  c.openPanel(`<div class="grab"></div>
    <div class="sec" style="margin:4px 0 0">${c.esc(name)}</div>
    <div class="amt"><input id="aAmt" inputmode="numeric" placeholder="0" value="${b.amount != null ? c.won(b.amount) : ''}"><span>원</span></div>
    <label class="lab">기준일</label><input class="field" type="date" id="aAt" value="${b.at || c.ymd(new Date())}">
    <div class="hint">은행 앱에서 본 지금 잔액을 넣어 주세요. 엑셀을 올리면 저절로 바뀌어요.</div>
    <button class="btn" id="aSave">저장</button><button class="btn ghost" id="aClose">닫기</button>`, (root) => {
    numInput(root.querySelector('#aAmt'), c.won);
    root.querySelector('#aClose').onclick = c.closePanel;
    root.querySelector('#aSave').onclick = async () => {
      const amount = num(root.querySelector('#aAmt').value);
      const balances = { ...(c.S.settings.balances || {}), [name]: { amount, at: root.querySelector('#aAt').value || c.ymd(new Date()), how: '직접' } };
      c.closePanel(); await c.store.putSettings({ balances }); c.toast('잔액을 바꿨어요');
    };
  });
}

export function openFixed(c, idx, preset) {
  const list = [...(c.S.settings.fixed || [])];
  const f = idx != null ? list[idx] : { name: '', match: '', amount: 0, day: 1, loan: preset === 'loan' ? 0 : null, ...(typeof preset === 'object' ? preset : {}) };
  const isLoan = f.loan != null && f.loan !== false;
  c.openPanel(`<div class="grab"></div>
    <div class="sec" style="margin:4px 0 0">${isLoan ? '대출' : '매달 나가는 돈'}${idx != null ? ' 고치기' : ' 추가'}</div>
    <label class="lab">이름</label><input class="field" id="fName" value="${c.esc(f.name)}" placeholder="${isLoan ? '예: 전세대출' : '예: 관리비'}">
    <div class="two"><div><label class="lab">매달 금액</label><input class="field" id="fAmt" inputmode="numeric" value="${f.amount ? c.won(f.amount) : ''}" placeholder="0"></div>
      <div><label class="lab">매달 며칠</label><input class="field" id="fDay" inputmode="numeric" value="${f.day || ''}" placeholder="25"></div></div>
    ${isLoan ? `<label class="lab">남은 대출금</label><input class="field" id="fLoan" inputmode="numeric" value="${f.loan ? c.won(f.loan) : ''}" placeholder="0">
      <label class="sw"><span><b>순자산에서 빼기</b><small>전세대출처럼 만기에 보증금으로 갚는 대출</small></span><input type="checkbox" id="fEx" ${f.excludeNet ? 'checked' : ''}><i></i></label>` : ''}
    <label class="lab">내역에서 찾을 글자</label><input class="field" id="fMatch" value="${c.esc(f.match)}" placeholder="통장에 찍히는 이름 (예: 전세대출)">
    <div class="hint">이 글자가 들어간 지출이 이번 달 내역에 있으면 ‘냄’으로 표시해요.</div>
    <button class="btn" id="fSave">저장</button>
    ${idx != null ? '<button class="btn danger" id="fDel">지우기</button>' : '<button class="btn ghost" id="fClose">닫기</button>'}`, (root) => {
    ['#fAmt', '#fLoan'].forEach((s) => root.querySelector(s) && numInput(root.querySelector(s), c.won));
    root.querySelector('#fClose') && (root.querySelector('#fClose').onclick = c.closePanel);
    root.querySelector('#fDel') && (root.querySelector('#fDel').onclick = async () => {
      if (!confirm('지울까요?')) return; list.splice(idx, 1); c.closePanel(); await c.store.putSettings({ fixed: list }); c.toast('지웠어요');
    });
    root.querySelector('#fSave').onclick = async () => {
      const name = root.querySelector('#fName').value.trim();
      if (!name) return c.toast('이름을 넣어 주세요');
      const item = {
        name, amount: num(root.querySelector('#fAmt').value), day: Math.min(31, Math.max(1, num(root.querySelector('#fDay').value) || 1)),
        match: normMerchant(root.querySelector('#fMatch').value || name), loan: isLoan ? num(root.querySelector('#fLoan').value) : null,
        cat: f.cat || (isLoan ? '주거·관리비' : ''), account: f.account || '',
        excludeNet: isLoan ? !!root.querySelector('#fEx')?.checked : false,
      };
      if (idx != null) list[idx] = item; else list.push(item);
      c.closePanel(); await c.store.putSettings({ fixed: list }); c.toast('저장했어요');
    };
  });
}

const num = (v) => Number(String(v || '').replace(/[^\d]/g, '')) || 0;
function numInput(el, won) { el.addEventListener('input', () => { const n = num(el.value); el.value = n ? won(n) : ''; }); }

// 엑셀에서 통장 마지막 잔액 뽑기
export function latestBalance(items) {
  const withBal = items.filter((x) => typeof x.balance === 'number');
  if (!withBal.length) return null;
  withBal.sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  return { amount: withBal[0].balance, at: withBal[0].date, how: '엑셀' };
}

// 보증금·기타 자산 (총액과 그중 우리 돈)
export function openOther(c, idx) {
  const list = [...(c.S.settings.others || [])];
  const o = idx != null ? list[idx] : { name: '', amount: 0, own: 0, note: '' };
  c.openPanel(`<div class="grab"></div>
    <div class="sec" style="margin:4px 0 0">보증금 · 기타 자산${idx != null ? ' 고치기' : ' 추가'}</div>
    <label class="lab">이름</label><input class="field" id="oName" value="${c.esc(o.name)}" placeholder="예: 전세보증금">
    <div class="two"><div><label class="lab">총액</label><input class="field" id="oAmt" inputmode="numeric" value="${o.amount ? c.won(o.amount) : ''}" placeholder="0"></div>
      <div><label class="lab">그중 우리 돈</label><input class="field" id="oOwn" inputmode="numeric" value="${o.own ? c.won(o.own) : ''}" placeholder="0"></div></div>
    <label class="lab">메모</label><input class="field" id="oNote" value="${c.esc(o.note || '')}" placeholder="예: 2027년 6월 만기">
    <div class="hint">순자산에는 ‘우리 돈’만 들어가요.</div>
    <button class="btn" id="oSave">저장</button>
    ${idx != null ? '<button class="btn danger" id="oDel">지우기</button>' : '<button class="btn ghost" id="oClose">닫기</button>'}`, (root) => {
    ['#oAmt', '#oOwn'].forEach((s) => numInput(root.querySelector(s), c.won));
    root.querySelector('#oClose') && (root.querySelector('#oClose').onclick = c.closePanel);
    root.querySelector('#oDel') && (root.querySelector('#oDel').onclick = async () => {
      if (!confirm('지울까요?')) return; list.splice(idx, 1); c.closePanel(); await c.store.putSettings({ others: list }); c.toast('지웠어요');
    });
    root.querySelector('#oSave').onclick = async () => {
      const name = root.querySelector('#oName').value.trim();
      if (!name) return c.toast('이름을 넣어 주세요');
      const amount = num(root.querySelector('#oAmt').value);
      const item = { name, amount, own: Math.min(amount || Infinity, num(root.querySelector('#oOwn').value)), note: root.querySelector('#oNote').value.trim() };
      if (idx != null) list[idx] = item; else list.push(item);
      c.closePanel(); await c.store.putSettings({ others: list }); c.toast('저장했어요');
    };
  });
}
