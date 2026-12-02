import { CONFIG } from './config.js?v=8';
import { store, isDemo, hashId } from './store.js?v=8';
import {
  OUT_CATS, IN_CATS, MOVE_CAT, classify, normMerchant, parseSms, splitSmsBlock,
  parseStatementRows, txKey, ymd,
} from './parsers.js?v=8';
import { viewAssets, openBalance, openFixed, openOther, latestBalance } from './assets.js?v=8';

// ───────── 기본값 ─────────
const ICON = {
  '주거·관리비': '🏠', '공과금·보험': '🧾', '통신·구독': '📱', '장보기': '🛒', '외식·배달': '🍜', '카페·간식': '☕',
  '생활용품': '🧴', '교통·차량': '🚕', '의료·건강': '💊', '쇼핑·미용': '🛍', '문화·여가': '🎬', '데이트·여행': '✈',
  '경조사·선물': '🎁', '반려묘': '🐈', '송금·이체': '💸', '저축·적금': '🐷', '기타 지출': '•',
  '범규 입금': '💙', '정빈 입금': '💚', '월급·수입': '💼', '이자·환급': '🪙', '기타 입금': '➕', [MOVE_CAT]: '↔',
};
const iconOf = (c) => ICON[c] || (/통장으로$/.test(c) ? '↗' : '•');
const SAVE_CAT = '저축·적금';
const MEMBERS = CONFIG.members;
const OWN = CONFIG.ownAccountWords || [];
const ACC = (CONFIG.accounts || ['생활비 통장']).map((a) => (typeof a === 'string' ? { name: a, owner: '공동' } : a));
const ACCOUNTS = ACC.map((a) => a.name);
const MAIN_ACCOUNT = ACCOUNTS[0];
const SHARED_CATS = CONFIG.sharedCats || [];
const SCOPES = ['공동', ...MEMBERS.map((m) => m.name)];
const ownerOf = (acc) => ACC.find((a) => a.name === acc)?.owner || '공동';
const txOwner = (t) => t.owner || ownerOf(t.account);
const defaultBudget = (owner, type, cat) => type === 'out' && cat !== '저축·적금' && (owner === '공동' || SHARED_CATS.includes(cat));
const txBudget = (t) => (typeof t.budget === 'boolean' ? t.budget : defaultBudget(txOwner(t), t.type, t.cat));
const memberClass = (n) => (n === MEMBERS[0]?.name ? 'bum' : n === MEMBERS[1]?.name ? 'jb' : '');
const MCOLOR = { [MEMBERS[0]?.name]: '#3B9BFF', [MEMBERS[1]?.name]: '#34C77B', '공동': '#1D4D3A' };
const isContribution = (cat) => MEMBERS.some((m) => cat === `${m.name} 입금`);

const S = {
  user: null, txs: [], settings: { budgets: {}, learned: {} },
  month: ymd(new Date()).slice(0, 7), tab: 'list', scope: 'all', preview: null, previewShown: 50,
};

// ───────── 도우미 ─────────
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = (n) => Math.round(n || 0).toLocaleString('ko-KR');
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const dayLabel = (d) => { const x = new Date(d + 'T00:00:00'); return `${x.getMonth() + 1}월 ${x.getDate()}일 ${DOW[x.getDay()]}요일`; };
const ymAdd = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const ymLabel = (ym) => { const [y, m] = ym.split('-').map(Number); return (y === new Date().getFullYear() ? '' : `${y}년 `) + `${m}월`; };
const opts = () => ({ learned: S.settings.learned || {}, members: MEMBERS, own: OWN });

// 통장 주인까지 생각한 분류: 개인 통장에서 우리끼리 오간 돈은 '내 통장끼리'
function classifyFor(item, account) {
  const c = classify(item, opts());
  const owner = ownerOf(account);
  if (owner !== '공동') {
    if (c.type === 'in' && isContribution(c.cat)) return { type: 'move', cat: MOVE_CAT, owner, budget: false };
    if (c.type === 'move' && /통장으로$/.test(c.cat)) return { type: 'move', cat: MOVE_CAT, owner, budget: false };
  }
  return { ...c, owner, budget: defaultBudget(owner, c.type, c.cat) };
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }

function monthSum(ym, scope = S.scope) {
  const list = S.txs.filter((t) => t.date?.startsWith(ym) && (scope === 'all' || txOwner(t) === scope));
  let spent = 0, inBudget = 0, saved = 0, income = 0;
  const byCat = {}, byCatBudget = {}, byMember = {}, toMember = {}, byOwner = {};
  for (const t of list) {
    if (t.type === 'out') {
      if (t.cat === SAVE_CAT) { saved += t.amount; continue; }
      spent += t.amount;
      byCat[t.cat] = (byCat[t.cat] || 0) + t.amount;
      const o = txOwner(t); byOwner[o] = (byOwner[o] || 0) + t.amount;
      if (txBudget(t)) { inBudget += t.amount; byCatBudget[t.cat] = (byCatBudget[t.cat] || 0) + t.amount; }
    } else if (t.type === 'in') {
      if (isContribution(t.cat)) {
        const m = t.cat.replace(' 입금', '');
        byMember[m] = (byMember[m] || 0) + t.amount;
        if (scope === 'all') continue; // 전체로 볼 땐 우리끼리 넣은 돈은 수입이 아님
      }
      income += t.amount;
    } else if (t.type === 'move' && /통장으로$/.test(t.cat)) {
      toMember[t.cat] = (toMember[t.cat] || 0) + t.amount;
    }
  }
  return { list, spent, inBudget, outside: spent - inBudget, saved, income, byCat, byCatBudget, byMember, toMember, byOwner };
}
const scopeLabel = (sc) => (sc === 'all' ? '전체' : sc === '공동' ? '공동 통장' : `${sc} 통장`);
const scopeBar = () => `<div class="scopes">${['all', ...SCOPES].map((sc) => `<button data-scope="${esc(sc)}" class="${S.scope === sc ? 'on' : ''}">${sc === 'all' ? '전체' : esc(sc)}</button>`).join('')}</div>`;
const budgetTotal = () => Object.entries(S.settings.budgets || {}).filter(([c]) => c !== SAVE_CAT).reduce((a, [, v]) => a + (+v || 0), 0);

// ───────── 화면: 내역 ─────────
function viewList() {
  const m = monthSum(S.month);
  const bt = budgetTotal();
  const pct = bt ? Math.min(100, Math.round((m.inBudget / bt) * 100)) : 0;
  let html = `${scopeBar()}
  <div class="card hero">
    <div class="label">${ymLabel(S.month)} · ${scopeLabel(S.scope)}에서 쓴 돈</div>
    <div class="big num">${won(m.spent)}원</div>
    ${bt ? `<div class="bar ${m.inBudget > bt ? 'over' : ''}"><i style="width:${pct}%"></i></div>
      <div class="hint">예산에 넣은 ${won(m.inBudget)}원 · ${m.inBudget > bt ? `예산보다 <b>${won(m.inBudget - bt)}원</b> 더 썼어요` : `예산 ${won(bt)}원 중 <b>${won(bt - m.inBudget)}원</b> 남았어요`}</div>`
      : `<div class="hint">예산에 넣은 ${won(m.inBudget)}원 · 설정에서 한 달 예산을 넣을 수 있어요</div>`}
    <div class="trio">
      <div><small>들어온 돈</small><b class="num">${won(m.income)}</b></div>
      <div><small>모은 돈</small><b class="num">${won(m.saved)}</b></div>
      <div><small>예산 밖</small><b class="num">${won(m.outside)}</b></div>
    </div>
  </div>`;
  const days = {};
  [...m.list].sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')) || (b.createdAt || 0) - (a.createdAt || 0))
    .forEach((t) => (days[t.date] ||= []).push(t));
  const keys = Object.keys(days);
  if (!keys.length) {
    html += `<div class="empty"><b>아직 기록이 없어요</b>아래 + 를 눌러 바로 적거나<br>‘가져오기’에서 통장 엑셀을 올려 보세요.</div>`;
  }
  for (const d of keys) {
    const out = days[d].filter((t) => t.type === 'out' && t.cat !== SAVE_CAT).reduce((a, t) => a + t.amount, 0);
    html += `<div class="day"><h3><span>${dayLabel(d)}</span><span class="num">${out ? '-' + won(out) : ''}</span></h3><div class="card">`;
    for (const t of days[d]) {
      const cls = t.type === 'in' ? 'in' : t.type === 'move' ? 'move' : t.cat === SAVE_CAT ? 'save' : '';
      const sign = t.type === 'in' ? '+' : t.type === 'move' ? '' : '-';
      html += `<button class="row" data-id="${esc(t.id)}">
        <span class="ico">${iconOf(t.cat)}</span>
        <span class="t"><b>${esc(t.memo || t.cat)}</b><small>${txOwner(t) !== '공동' ? `<em class="tag ${memberClass(txOwner(t))}">${esc(txOwner(t))}</em>` : ''}${esc(t.cat)}${t.type === 'out' && t.cat !== SAVE_CAT && !txBudget(t) ? ' · 예산 밖' : ''}</small></span>
        <span class="a num ${cls}">${sign}${won(t.amount)}</span></button>`;
    }
    html += `</div></div>`;
  }
  return html;
}

// ───────── 화면: 분석 ─────────
function viewStats() {
  const m = monthSum(S.month);
  const budgets = S.settings.budgets || {};
  const cats = OUT_CATS.filter((c) => c !== SAVE_CAT && (m.byCat[c] || +budgets[c]))
    .sort((a, b) => (m.byCat[b] || 0) - (m.byCat[a] || 0));
  const max = Math.max(1, ...cats.map((c) => Math.max(m.byCat[c] || 0, +budgets[c] || 0)));
  let html = scopeBar();
  if (S.scope === 'all' && m.spent) {
    const oc = MCOLOR;
    html += `<div class="sec">누구 통장에서 썼나</div><div class="card">
      <div class="split">${SCOPES.map((o) => `<i style="width:${((m.byOwner[o] || 0) / m.spent) * 100}%;background:${oc[o] || '#12A27A'}"></i>`).join('')}</div>
      <div class="legend">${SCOPES.map((o) => `<span><b style="color:${oc[o] || '#12A27A'}">●</b> ${esc(o)} <b class="num">${won(m.byOwner[o] || 0)}</b></span>`).join('')}</div>
      <div class="hint">예산에 넣은 돈 ${won(m.inBudget)}원 · 예산 밖 ${won(m.outside)}원</div></div>`;
  }
  html += `<div class="sec">어디에 썼나</div><div class="card" style="padding:6px 20px">`;
  if (!cats.length) html += `<div class="empty" style="padding:28px 0">이번 달 지출이 없어요</div>`;
  for (const c of cats) {
    const v = m.byCat[c] || 0, vb = m.byCatBudget[c] || 0, b = +budgets[c] || 0;
    const w = b ? Math.min(100, (vb / b) * 100) : (v / max) * 100;
    const sub = [b ? `예산 ${won(b)}원 중 ${Math.round((vb / b) * 100)}%` : '', v > vb ? `예산 밖 ${won(v - vb)}원` : ''].filter(Boolean).join(' · ');
    html += `<div class="cat"><div class="h"><span class="ico" style="width:32px;height:32px;font-size:16px;border-radius:10px">${iconOf(c)}</span>
      <span>${esc(c)}${sub ? `<br><small>${sub}</small>` : ''}</span><b class="num">${won(v)}원</b></div>
      <div class="bar ${b && vb > b ? 'over' : ''}"><i style="width:${w}%"></i></div></div>`;
  }
  html += `</div>`;

  // 6개월 흐름
  const months = Array.from({ length: 6 }, (_, i) => ymAdd(S.month, i - 5));
  const vals = months.map((ym) => monthSum(ym).spent);
  const vmax = Math.max(1, ...vals);
  html += `<div class="sec">달마다 쓴 돈</div><div class="card"><div class="months">${months.map((ym, i) =>
    `<div class="${ym === S.month ? 'on' : ''}"><small class="num">${vals[i] ? Math.round(vals[i] / 10000) + '만' : ''}</small><i style="height:${(vals[i] / vmax) * 100}%"></i><small>${+ym.slice(5)}월</small></div>`).join('')}</div></div>`;

  // 누가 넣었나
  const total = Object.values(m.byMember).reduce((a, b) => a + b, 0);
  const colors = MEMBERS.map((x) => MCOLOR[x.name] || '#1D4D3A');
  if (S.scope !== 'all' && S.scope !== '공동') return html;
  html += `<div class="sec">공동 통장에 넣은 돈</div><div class="card">`;
  if (!total) html += `<div class="hint" style="margin:0">이번 달 들어온 기록이 없어요</div>`;
  else {
    html += `<div class="split">${MEMBERS.map((x, i) => `<i style="width:${((m.byMember[x.name] || 0) / total) * 100}%;background:${colors[i]}"></i>`).join('')}</div>
      <div class="legend">${MEMBERS.map((x, i) => `<span><b style="color:${colors[i]}">●</b> ${esc(x.name)} <b class="num">${won(m.byMember[x.name] || 0)}원</b></span>`).join('')}</div>`;
  }
  html += `</div>`;

  // 허브 통장으로 보낸 돈
  const tm = Object.entries(m.toMember);
  if (tm.length) {
    html += `<div class="sec">개인 통장으로 옮긴 돈</div><div class="card">
      ${tm.map(([c, v]) => `<div class="setrow"><span>${esc(c)}</span><b class="num">${won(v)}원</b></div>`).join('')}
      <div class="hint">쓴 돈에는 안 넣었어요. 그 사람 통장 엑셀을 올리면 그 돈으로 낸 전세대출 이자·공과금이 채워져요.</div></div>`;
  }
  return html;
}

// ───────── 화면: 가져오기 ─────────
function viewImport() {
  if (S.preview) return viewPreview();
  return `
  <div class="sec" style="margin-top:12px">은행 내역 가져오기</div>
  <div class="card">
    <label class="lab" style="margin-top:0">어느 통장 내역인가요?</label>
    <select class="field" id="impAcc">${ACC.map((a) => `<option value="${esc(a.name)}" ${a.name === (S.impAcc || MAIN_ACCOUNT) ? 'selected' : ''}>${esc(a.name)}${a.owner !== '공동' ? ` (${esc(a.owner)} 개인)` : ''}</option>`).join('')}</select>
    <button class="opt" id="pickFile" style="margin-top:16px">
      <span class="ico">📄</span><span><b>엑셀 파일 올리기</b><small>토스뱅크·국민은행·하나은행 거래내역</small></span>
    </button>
    <input type="file" id="fileIn" accept=".xlsx,.xls,.csv" hidden>
  </div>
  <div class="card">
    <div class="opt"><span class="ico">💬</span><span><b>알림 문자 붙여넣기</b><small>여러 개를 한꺼번에 붙여도 돼요</small></span></div>
    <textarea id="smsIn" placeholder="[Web발신]&#10;KB국민체크(1234) 최*규님 12/02 14:31 12,300원 스타벅스"></textarea>
    <button class="btn" id="smsGo">읽기</button>
  </div>
  <div class="card">
    <div class="opt"><span class="ico">⚡</span><span><b>문자 오면 저절로</b><small>설정 › 문자 자동 연결에서 아이폰 단축어를 연결해요</small></span></div>
  </div>
  <div class="hint" style="margin:14px 4px;line-height:1.6">토스 앱 › 빙구네 생활비 통장 › 관리 › 거래내역서 › 엑셀로 받으면 돼요.<br>같은 파일을 또 올려도 이미 있는 건 건너뛰어요.</div>`;
}

function viewPreview() {
  const P = S.preview;
  const fresh = P.items.filter((x) => !x.dup);
  const sel = fresh.filter((x) => x.sel).length;
  const shown = P.items.slice(0, S.previewShown);
  let html = `<div class="sec" style="margin-top:12px">${P.items.length}건을 찾았어요</div>
  <div class="hint" style="margin:6px 4px 0">${esc(P.account)} · ${P.items.length - fresh.length ? `${P.items.length - fresh.length}건은 이미 있어서 빼요 · ` : ''}분류는 넣은 뒤에도 고칠 수 있어요</div>
  ${ownerOf(P.account) !== '공동' ? `<div class="demo" style="margin-top:10px">${esc(ownerOf(P.account))} 개인 통장이에요. 모두 넣되 ${esc(SHARED_CATS.join(', '))}만 예산에 넣고 나머지는 예산 밖으로 둬요. 생활비 통장에 같은 금액이 있는 건 빼 뒀어요.</div>` : ''}
  <div class="card prev" style="padding:4px 16px">`;
  shown.forEach((x, i) => {
    const cats = x.type === 'in' ? IN_CATS : x.type === 'move' ? [x.cat === MOVE_CAT ? MOVE_CAT : x.cat, MOVE_CAT] : OUT_CATS;
    html += `<div class="prow ${x.dup ? 'dup' : ''}">
      <input type="checkbox" data-i="${i}" ${x.sel && !x.dup ? 'checked' : ''} ${x.dup ? 'disabled' : ''}>
      <div class="t"><b>${esc(x.memo)}</b><small style="color:var(--sub);font-size:12px">${x.date.slice(5).replace('-', '/')}${x.dup ? ' · 이미 있음' : x.near ? ' · 비슷한 기록 있음' : ''}${x.type === 'out' && x.cat !== SAVE_CAT && !x.budget ? ' · 예산 밖' : ''}</small><br>
        <select data-c="${i}" ${x.dup ? 'disabled' : ''}>${[...new Set([x.cat, ...cats])].map((c) => `<option ${c === x.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          ${x.type !== 'move' ? `<option value="__move">${MOVE_CAT}</option>` : `<option value="__out">지출로 보기</option>`}</select></div>
      <span class="a num ${x.type === 'in' ? 'in' : x.type === 'move' ? 'move' : ''}" style="font-weight:700">${x.type === 'in' ? '+' : x.type === 'move' ? '' : '-'}${won(x.amount)}</span></div>`;
  });
  html += `</div>`;
  if (P.items.length > S.previewShown) html += `<button class="btn ghost" id="moreP">${P.items.length - S.previewShown}건 더 보기</button>`;
  html += `<button class="btn" id="commitP" ${sel ? '' : 'disabled'}>${sel}건 넣기</button>
    <button class="btn ghost" id="cancelP">취소</button>`;
  return html;
}

function buildPreview(raw, account, src) {
  const have = new Set(S.txs.map((t) => t.id));
  const haveKey = new Set(S.txs.map((t) => t.key).filter(Boolean));
  const seen = {};
  // 다른 통장에 같은 돈이 이미 있나 (예: 생활비 통장 → 범규 통장 → 전세대출 이자)
  const nearDup = (x) => x.type !== 'move' && S.txs.some((t) => t.type === x.type && t.amount === x.amount &&
    Math.abs(new Date(t.date) - new Date(x.date)) <= 3 * 864e5 &&
    ((t.src === 'sms' && t.date === x.date) || (t.account !== account && (x.amount >= 30000 || SHARED_CATS.includes(t.cat)))));
  const items = raw.map((r) => {
    const c = classifyFor(r, account);
    const base = txKey(r) + '|' + account;
    seen[base] = (seen[base] || 0) + 1;
    const id = hashId(base + '#' + seen[base]);
    const x = { ...r, ...c, id, key: base, account, src };
    x.dup = have.has(id) || (seen[base] === 1 && haveKey.has(base));
    x.near = !x.dup && nearDup(x);
    x.sel = !x.dup && !x.near;
    return x;
  }).sort((a, b) => b.date.localeCompare(a.date));
  S.preview = { items, account, src };
  S.previewShown = 50;
}

async function readFile(file) {
  toast('파일을 읽는 중…');
  try {
    const XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    let res = { items: [], error: '읽을 수 있는 시트가 없어요.' };
    for (const name of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' });
      const r = parseStatementRows(rows);
      if (r.items.length) { res = r; break; }
      res = r;
    }
    if (!res.items.length) return toast(res.error);
    buildPreview(res.items, S.impAcc || MAIN_ACCOUNT, 'excel');
    render();
  } catch (e) {
    console.error(e);
    toast(/password|encrypt/i.test(String(e)) ? '비밀번호가 걸린 파일이에요. 한 번 열어서 다시 저장해 주세요.' : '파일을 열지 못했어요.');
  }
}

async function commitPreview() {
  const P = S.preview;
  const list = P.items.filter((x) => x.sel && !x.dup).map((x) => ({
    id: x.id,
    data: { date: x.date, time: x.time || '', type: x.type, cat: x.cat, amount: x.amount, memo: x.memo, account: x.account,
      owner: x.owner, budget: defaultBudget(x.owner, x.type, x.cat), src: x.src, key: x.key, by: S.user.name, createdAt: Date.now() },
  }));
  const btn = $('#commitP'); if (btn) { btn.disabled = true; btn.textContent = '넣는 중…'; }
  try {
    await store.putMany(list);
    if (P.src === 'excel') {
      const lb = latestBalance(P.items);
      if (lb) await store.putSettings({ balances: { ...(S.settings.balances || {}), [P.account]: lb } });
    }
    S.preview = null;
    const months = [...new Set(list.map((x) => x.data.date.slice(0, 7)))].sort();
    if (months.length) S.month = months[months.length - 1];
    S.tab = 'list';
    toast(`${list.length}건을 넣었어요`);
    render();
  } catch (e) { console.error(e); toast('저장하지 못했어요. 다시 해 주세요.'); if (btn) btn.disabled = false; }
}

// ───────── 화면: 설정 ─────────
function viewSettings() {
  const b = S.settings.budgets || {};
  return `
  <div class="sec" style="margin-top:12px">한 달 예산</div>
  <div class="hint" style="margin:6px 4px 0">‘예산에 넣기’가 켜진 지출만 예산에서 빠져요. 개인 통장 지출은 처음엔 꺼져 있어요.</div>
  <div class="card" style="padding:8px 20px">
    ${OUT_CATS.filter((c) => c !== SAVE_CAT).map((c) => `<div class="setrow"><span>${iconOf(c)} ${esc(c)}</span>
      <input inputmode="numeric" data-budget="${esc(c)}" value="${b[c] ? won(b[c]) : ''}" placeholder="0"></div>`).join('')}
    <div class="setrow"><b>합계</b><b class="num" id="btotal">${won(budgetTotal())}원</b></div>
  </div>

  <div class="sec">문자 자동 연결</div>
  <div class="card">
    <div class="hint" style="margin:0 0 6px;line-height:1.6">카드·은행 <b>문자</b>가 오면 아이폰 단축어가 이 가계부로 보내요. 토스뱅크처럼 앱 알림으로만 오는 건 단축어가 못 읽어서, 그 통장은 엑셀로 올려 주세요.</div>
    ${isDemo ? `<div class="demo">실제 사이트에 올린 뒤에 쓸 수 있어요.</div>` : `<button class="btn ghost" id="keyBtn">연결 정보 보기</button><div id="keyBox"></div>`}
  </div>

  <div class="sec">기타</div>
  <div class="card">
    <button class="btn ghost" id="csvBtn" style="margin-top:0">전체 내역 CSV로 받기</button>
    ${isDemo ? `<button class="btn danger" id="resetDemo">미리보기 기록 지우기</button>` : `<button class="btn ghost" id="logout">로그아웃</button>`}
    <div class="hint" style="line-height:1.6">휴대폰에서 이 주소를 열고 공유 › ‘홈 화면에 추가’를 누르면 앱처럼 쓸 수 있어요.</div>
  </div>`;
}

async function showKey() {
  let key = await store.getInboxKey();
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
    await store.setInboxKey(key);
  }
  const url = `https://firestore.googleapis.com/v1/projects/${CONFIG.firebase.projectId}/databases/(default)/documents/inbox?key=${CONFIG.firebase.apiKey}`;
  $('#keyBox').innerHTML = `
    <label class="lab">주소 (URL)</label><code class="key">${esc(url)}</code>
    <label class="lab">연결 키</label><code class="key">${esc(key)}</code>
    <button class="btn ghost" id="copyAll">둘 다 복사</button>
    <ol class="steps">
      <li>단축어 앱 › 자동화 › 새로운 자동화 › <b>메시지</b></li>
      <li>‘메시지에 포함’에 <b>승인</b> (또는 <b>출금</b>) 입력, ‘즉시 실행’ 선택</li>
      <li>동작: <b>URL 콘텐츠 가져오기</b> › 위 주소 › 방법 <b>POST</b> › 본문 <b>JSON</b></li>
      <li>JSON에 <b>fields</b>(사전) 하나 만들고 그 안에<br>
        <b>text</b>(사전) › <b>stringValue</b> = ‘단축어 입력’의 내용<br>
        <b>key</b>(사전) › <b>stringValue</b> = 연결 키</li>
    </ol>
    <div class="hint">연결 키를 알면 이 가계부에 문자를 보낼 수 있으니 다른 사람에게 보내지 마세요. 새로 만들려면 아래 버튼을 누르면 돼요.</div>
    <button class="btn danger" id="newKey">연결 키 새로 만들기</button>`;
  $('#copyAll').onclick = () => navigator.clipboard?.writeText(`${url}\n${key}`).then(() => toast('복사했어요'));
  $('#newKey').onclick = async () => { if (!confirm('지금 키를 쓰는 단축어는 다시 설정해야 해요. 새로 만들까요?')) return; await store.setInboxKey(''); showKey(); };
}

function downloadCsv() {
  const head = ['날짜', '구분', '분류', '내용', '금액', '통장', '누구 돈', '예산', '기록한 사람'];
  const T = { in: '입금', out: '지출', move: '이동' };
  const rows = [...S.txs].sort((a, b) => a.date.localeCompare(b.date)).map((t) => [t.date, T[t.type], t.cat, t.memo, t.amount, t.account || '', txOwner(t), t.type === 'out' ? (txBudget(t) ? '예산' : '예산 밖') : '', t.by || '']);
  const csv = '\ufeff' + [head, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `가계부_${ymd(new Date())}.csv`; a.click();
}

// ───────── 입력 시트 ─────────
let F = null;
function openSheet(tx) {
  const myAcc = S.scope !== 'all' && S.scope !== '공동' ? ACC.find((a) => a.owner === S.scope)?.name : null;
  F = tx ? { ...tx, budget: txBudget(tx), catTouched: true, budgetTouched: typeof tx.budget === 'boolean' }
    : { type: 'out', amount: 0, memo: '', cat: '', date: ymd(new Date()), account: myAcc || MAIN_ACCOUNT, catTouched: false, budgetTouched: false };
  drawSheet();
  $('#dim').hidden = false;
  requestAnimationFrame(() => { $('#dim').classList.add('show'); $('#sheet').classList.add('show'); });
  if (!tx) setTimeout(() => $('#amtIn')?.focus(), 280);
}
function closeSheet() {
  $('#dim').classList.remove('show'); $('#sheet').classList.remove('show');
  setTimeout(() => { $('#dim').hidden = true; }, 250); F = null;
}
function drawSheet() {
  const cats = F.type === 'in' ? IN_CATS : F.type === 'move' ? [MOVE_CAT, ...MEMBERS.map((m) => `${m.name} 통장으로`)] : OUT_CATS;
  if (!F.catTouched && !cats.includes(F.cat)) F.cat = '';
  $('#sheet').innerHTML = `<div class="grab"></div>
    <div class="seg">${[['out', '쓴 돈'], ['in', '들어온 돈'], ['move', '통장 이동']].map(([k, l]) => `<button data-type="${k}" class="${F.type === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="amt"><input id="amtIn" inputmode="numeric" placeholder="0" value="${F.amount ? won(F.amount) : ''}" autocomplete="off"><span>원</span></div>
    <input class="field" id="memoIn" placeholder="어디에? (예: 망원시장)" value="${esc(F.memo)}" autocomplete="off" style="margin-top:12px">
    <label class="lab">분류</label>
    <div class="chips">${cats.map((c) => `<button class="chip ${F.cat === c ? 'on' : ''}" data-cat="${esc(c)}"><i>${iconOf(c)}</i>${esc(c.replace('·', '·\u200b'))}</button>`).join('')}</div>
    <div class="two" style="margin-top:14px">
      <div><label class="lab" style="margin-top:0">날짜</label><input class="field" type="date" id="dateIn" value="${esc(F.date)}"></div>
      <div><label class="lab" style="margin-top:0">통장</label><select class="field" id="accIn">${[...new Set([F.account, ...ACCOUNTS])].filter(Boolean).map((a) => `<option ${a === F.account ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div>
    </div>
    ${F.type === 'out' && F.cat !== SAVE_CAT ? `<label class="sw"><span><b>예산에 넣기</b><small>${esc(ownerOf(F.account))}${ownerOf(F.account) === '공동' ? ' 통장' : ' 개인 통장'} · 선물이나 개인 지출은 끄세요</small></span>
      <input type="checkbox" id="budIn" ${budgetNow() ? 'checked' : ''}><i></i></label>` : ''}
    <div class="actions"><button class="btn" id="saveBtn">${F.id ? '고치기' : '저장'}</button></div>
    ${F.id ? `<button class="btn danger" id="delBtn">지우기</button>` : `<button class="btn ghost" id="closeBtn">닫기</button>`}
    ${F.id && F.by ? `<div class="hint" style="text-align:center">${esc(F.by)}${F.src && F.src !== 'manual' ? ` · ${F.src === 'excel' ? '엑셀' : '문자'}에서 가져옴` : '님이 적음'}</div>` : ''}`;
}
function budgetNow() {
  if (!F.budgetTouched) F.budget = defaultBudget(ownerOf(F.account), F.type, F.cat || '기타 지출');
  return F.budget;
}
function syncBudget() { const el = $('#budIn'); if (el && !F.budgetTouched) el.checked = budgetNow(); }
function suggestCat() {
  if (F.catTouched || !F.memo) return;
  const c = classify({ type: F.type, memo: F.memo }, opts());
  if (c.type === F.type) {
    F.cat = c.cat;
    document.querySelectorAll('.chip').forEach((el) => el.classList.toggle('on', el.dataset.cat === F.cat));
    syncBudget();
  }
}
async function saveSheet() {
  F.amount = Number(String($('#amtIn').value).replace(/[^\d]/g, '')) || 0;
  F.memo = $('#memoIn').value.trim();
  F.date = $('#dateIn').value || ymd(new Date());
  F.account = $('#accIn').value;
  if (!F.amount) { toast('금액을 넣어 주세요'); $('#amtIn').focus(); return; }
  if (!F.cat) F.cat = F.type === 'in' ? '기타 입금' : F.type === 'move' ? MOVE_CAT : classify({ type: 'out', memo: F.memo }, opts()).cat;
  const owner = ownerOf(F.account);
  const bEl = $('#budIn');
  const budget = F.type === 'out' && F.cat !== SAVE_CAT ? (bEl ? bEl.checked : defaultBudget(owner, F.type, F.cat)) : false;
  const data = { date: F.date, time: F.time || '', type: F.type, cat: F.cat, amount: F.amount, memo: F.memo, account: F.account, owner, budget,
    src: F.src || 'manual', by: F.by || S.user.name, createdAt: F.createdAt || Date.now(), updatedAt: Date.now() };
  const id = F.id;
  const learnKey = normMerchant(F.memo);
  closeSheet();
  try {
    await store.putTx(id, data);
    if (learnKey) {
      const learned = { ...(S.settings.learned || {}) };
      const v = data.type === 'move' && data.cat === MOVE_CAT ? MOVE_CAT : data.cat;
      if (learned[learnKey] !== v) { learned[learnKey] = v; store.putSettings({ learned }); }
    }
    toast(id ? '고쳤어요' : '적었어요');
    if (!id && data.date.slice(0, 7) !== S.month) { S.month = data.date.slice(0, 7); render(); }
  } catch (e) { console.error(e); toast('저장하지 못했어요'); }
}

// ───────── 문자 자동 연결: 들어온 문자 처리 ─────────
async function handleInbox(docs) {
  for (const d of docs) {
    try {
      const p = parseSms(d.text || '', d.at ? new Date(d.at) : new Date());
      if (p) {
        const key = txKey(p);
        const id = hashId(key + '#sms');
        if (!S.txs.some((t) => t.id === id)) {
          const acc = ACCOUNTS.includes(d.acc) ? d.acc : MAIN_ACCOUNT;
          const cc = classifyFor(p, acc);
          await store.putTx(id, { date: p.date, type: cc.type, cat: cc.cat, owner: cc.owner, budget: cc.budget, amount: p.amount, memo: p.memo, account: acc,
            src: 'sms', key, by: '문자', createdAt: Date.now() });
        }
      }
      await store.delInbox(d.id);
    } catch (e) { console.error(e); }
  }
}

// ───────── 재산 탭에서 쓰는 창 ─────────
function openPanel(html, bindFn) {
  F = null;
  $('#sheet').innerHTML = html;
  $('#dim').hidden = false;
  requestAnimationFrame(() => { $('#dim').classList.add('show'); $('#sheet').classList.add('show'); });
  bindFn($('#sheet'));
}
const ctx = () => ({ S, ACC, MEMBERS, store, won, esc, memberClass, toast, ymd, openPanel, closePanel: closeSheet });

// ───────── 그리기 ─────────
function render() {
  $('#monthLabel').textContent = ymLabel(S.month);
  document.querySelectorAll('nav.tabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
  const showMonth = S.tab === 'list' || S.tab === 'stats';
  $('#prevM').style.visibility = $('#nextM').style.visibility = showMonth ? 'visible' : 'hidden';
  if (!showMonth) $('#monthLabel').textContent = { import: '가져오기', settings: '설정', assets: '재산' }[S.tab];
  const v = { list: viewList, stats: viewStats, import: viewImport, settings: viewSettings, assets: () => viewAssets(ctx()) }[S.tab]();
  $('#view').innerHTML = v;
}

function bind() {
  $('#prevM').onclick = () => { S.month = ymAdd(S.month, -1); render(); };
  $('#nextM').onclick = () => { S.month = ymAdd(S.month, 1); render(); };
  document.querySelectorAll('nav.tabs [data-tab]').forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }));
  $('#addBtn').onclick = () => openSheet();
  $('#whoLabel').onclick = () => { S.tab = 'settings'; render(); window.scrollTo(0, 0); };
  $('#dim').onclick = closeSheet;

  // 화면 안 클릭
  $('#view').addEventListener('click', (e) => {
    const sc = e.target.closest('[data-scope]');
    if (sc) { S.scope = sc.dataset.scope; return render(); }
    const row = e.target.closest('.row[data-id]');
    if (row) return openSheet(S.txs.find((t) => t.id === row.dataset.id));
    const ot = e.target.closest('[data-other]');
    if (ot) return openOther(ctx(), ot.dataset.other === 'new' ? null : +ot.dataset.other);
    const ab = e.target.closest('[data-bal]');
    if (ab) return openBalance(ctx(), ab.dataset.bal);
    const fx = e.target.closest('[data-fix]');
    if (fx) return openFixed(ctx(), +fx.dataset.fix);
    const af = e.target.closest('[data-addfix]');
    if (af) return openFixed(ctx(), null, af.dataset.addfix);
    const sg = e.target.closest('[data-sug]');
    if (sg) { const x = S.suggest[+sg.dataset.sug]; return openFixed(ctx(), null, { ...x, loan: /대출/.test(x.name) ? 0 : null }); }
    const id = e.target.closest('button')?.id;
    if (id === 'pickFile') $('#fileIn').click();
    if (id === 'smsGo') {
      const parts = splitSmsBlock($('#smsIn').value).map((x) => parseSms(x)).filter(Boolean);
      if (!parts.length) return toast('금액이 있는 문자를 찾지 못했어요');
      buildPreview(parts, S.impAcc || MAIN_ACCOUNT, 'sms'); render();
    }
    if (id === 'moreP') { S.previewShown += 100; render(); }
    if (id === 'commitP') commitPreview();
    if (id === 'cancelP') { S.preview = null; render(); }
    if (id === 'keyBtn') showKey();
    if (id === 'csvBtn') downloadCsv();
    if (id === 'logout') store.signOut();
    if (id === 'resetDemo' && confirm('미리보기로 적은 기록을 모두 지울까요?')) { localStorage.clear(); location.reload(); }
  });
  $('#view').addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'fileIn' && t.files[0]) { readFile(t.files[0]); t.value = ''; }
    if (t.id === 'impAcc') S.impAcc = t.value;
    if (t.dataset.i != null) { S.preview.items[+t.dataset.i].sel = t.checked; render(); }
    if (t.dataset.c != null) {
      const x = S.preview.items[+t.dataset.c];
      if (t.value === '__move') { x.type = 'move'; x.cat = MOVE_CAT; }
      else if (t.value === '__out') { x.type = 'out'; x.cat = classify({ type: 'out', memo: x.memo }, { ...opts(), own: [] }).cat; }
      else x.cat = t.value;
      x.budget = defaultBudget(x.owner, x.type, x.cat);
      x.sel = true;
      render();
    }
  });
  let bTimer;
  $('#view').addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.budget) {
      const n = Number(t.value.replace(/[^\d]/g, '')) || 0;
      t.value = n ? won(n) : '';
      S.settings.budgets = { ...(S.settings.budgets || {}), [t.dataset.budget]: n };
      $('#btotal').textContent = won(budgetTotal()) + '원';
      clearTimeout(bTimer); bTimer = setTimeout(() => store.putSettings({ budgets: S.settings.budgets }), 600);
    }
  });

  // 시트 안
  $('#sheet').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.type) {
      F.amount = Number(String($('#amtIn').value).replace(/[^\d]/g, '')) || 0;
      F.memo = $('#memoIn').value; F.date = $('#dateIn').value; F.account = $('#accIn').value;
      F.type = b.dataset.type; F.catTouched = false; F.cat = ''; drawSheet(); suggestCat();
    }
    if (b.dataset.cat) { F.cat = b.dataset.cat; F.catTouched = true; document.querySelectorAll('.chip').forEach((el) => el.classList.toggle('on', el === b)); syncBudget(); }
    if (b.id === 'saveBtn') saveSheet();
    if (b.id === 'closeBtn') closeSheet();
    if (b.id === 'delBtn' && confirm('이 기록을 지울까요?')) { const id = F.id; closeSheet(); store.delTx(id).then(() => toast('지웠어요')); }
  });
  $('#sheet').addEventListener('change', (e) => {
    if (e.target.id === 'budIn') { F.budgetTouched = true; F.budget = e.target.checked; }
    if (e.target.id === 'accIn') { F.account = e.target.value; F.amount = Number(String($('#amtIn').value).replace(/[^\d]/g, '')) || 0; F.memo = $('#memoIn').value; F.date = $('#dateIn').value; drawSheet(); }
  });
  $('#sheet').addEventListener('input', (e) => {
    if (e.target.id === 'amtIn') { const n = Number(e.target.value.replace(/[^\d]/g, '')) || 0; e.target.value = n ? won(n) : ''; }
    if (e.target.id === 'memoIn') { F.memo = e.target.value; suggestCat(); }
  });
}

// ───────── 시작 ─────────
document.title = CONFIG.appName;
$('#loginTitle').textContent = CONFIG.appName;
bind();
let started = false;
store.start((user) => {
  if (!user) { $('#app').hidden = true; $('#login').hidden = false; $('#loginMsg').textContent = '같이 쓰는 통장, 같이 보는 가계부'; return; }
  if (!user.name) {
    $('#app').hidden = true; $('#login').hidden = false;
    $('#loginMsg').innerHTML = `${esc(user.email)} 은(는) 이 가계부에 등록돼 있지 않아요.<br>config.js 와 firestore.rules 에 주소를 넣어 주세요.`;
    $('#loginBtn').textContent = '다른 계정으로 들어가기';
    $('#loginBtn').onclick = async () => { await store.signOut(); store.signIn(); };
    return;
  }
  S.user = user;
  $('#login').hidden = true; $('#app').hidden = false;
  $('#whoLabel').textContent = user.name;
  $('#demoNote').hidden = !isDemo;
  render();
  if (started) return; started = true;
  store.watchTx((list) => { S.txs = list; if (!S.preview || S.tab !== 'import') render(); });
  store.watchSettings((s) => { S.settings = { budgets: {}, learned: {}, ...s }; if (S.tab !== 'settings') render(); });
  store.watchInbox((docs) => { if (docs.length) handleInbox(docs); });
});
$('#loginBtn').onclick = () => store.signIn().catch((e) => { console.error(e); toast('로그인하지 못했어요'); });
