// 우리 가계부 — 문자·엑셀 읽기와 자동 분류
// 브라우저와 Node 양쪽에서 쓰는 순수 함수만 둡니다.

export const OUT_CATS = [
  '주거·관리비', '공과금·보험', '통신·구독', '장보기', '외식·배달', '카페·간식',
  '생활용품', '교통·차량', '의료·건강', '쇼핑·미용', '문화·여가',
  '데이트·여행', '경조사·선물', '반려묘', '송금·이체', '저축·적금', '기타 지출',
];
export const IN_CATS = ['범규 입금', '정빈 입금', '월급·수입', '이자·환급', '기타 입금'];

// 가게 이름에 들어 있으면 그 분류로 보는 단어들 (앞에 있을수록 먼저 봄)
const KEYWORDS = [
  ['반려묘', ['동물병원', '펫', '고양이', '캣', '냥', '츄르', '어바웃펫', '펫프렌즈']],
  ['저축·적금', ['적금', '저축', '청약']],
  ['주거·관리비', ['관리비', '월세', '임대료', '부동산', '전세대출', '대출이자', '대출 이자', '주담대']],
  ['공과금·보험', ['한국전력', '한전', '도시가스', '가스', '수도', '아리수', '전기요금', '전기료', '지방세', '국세', '건강보험', '국민연금', '연금', '사회보험', '세금', '보험', '손해보험', '생명', '화재']],
  ['통신·구독', ['SKT', 'SK텔레콤', 'KT ', '케이티', 'LGU', 'LG U', '유플러스', '알뜰폰', '넷플릭스', 'NETFLIX', '유튜브', 'YOUTUBE', 'GOOGLE', '구글', 'APPLE', '애플', '스포티파이', 'SPOTIFY', '멜론', '티빙', 'TVING', '웨이브', '왓챠', '디즈니', 'DISNEY', '쿠팡와우', '네이버플러스', '멤버십', '구독', 'CHATGPT', 'OPENAI', 'CLAUDE', 'ANTHROPIC', 'ADOBE', '어도비']],
  ['외식·배달', ['배달의민족', '배민', '우아한형제', '요기요', '쿠팡이츠', '땡겨요', '식당', '김밥', '치킨', '피자', '국밥', '고기', '분식', '버거', '맥도날드', '롯데리아', '서브웨이', '맘스터치', '초밥', '스시', '라멘', '면옥', '반점', '짬뽕', '족발', '보쌈', '삼겹', '갈비', '곱창', '포차', '주점', '호프', '이자카야', '푸드', '레스토랑', '한식', '중식', '일식', '양식', '쌀국수', '떡볶이', '돈까스', '밥집', '막창', '횟집', '회센터', '구이', '숯불', '참숯', '밀면', '냉면', '국수', '카레', 'CURRY', '하이디라오', '야끼니꾸', '훠궈', '마라', '샤브', '덮밥', '우동', '곰탕', '해장', '순대', '감자탕', '찌개', '닭갈비', '가든', '을밀대', '양꼬치', '타코', '삼계탕', '교자', '만두', '카츠', '순도리', '스키야', '기름집', '파스타', '비스트로', '키친', '다이닝']],
  ['카페·간식', ['스타벅스', 'STARBUCKS', '투썸', '이디야', '메가MGC', '메가커피', '컴포즈', '빽다방', '할리스', '폴바셋', '블루보틀', '커피', '카페', 'CAFE', 'COFFEE', '베이커리', '제과', '파리바게뜨', '뚜레쥬르', '배스킨', '던킨', '설빙', '디저트', '도넛', '마카롱', '떡집', '빵', '베이글', '아이스크림', '젤라또', '매머드', '텐덜리', '지에스25', '세븐일레븐', 'GS25', 'CU ', '씨유', '세븐일레븐', '이마트24', '미니스톱', '편의점']],
  ['장보기', ['이마트', '홈플러스', '롯데마트', '코스트코', '트레이더스', '노브랜드', '하나로', '컬리', '오아시스', '마트', '청과', '정육', '수산', '반찬', '시장', '쿠팡프레시', '로켓프레시', 'SSG', '농협']],
  ['교통·차량', ['티머니', 'T-money', '카카오T', '카카오모빌리티', '택시', '주유', 'SK에너지', 'GS칼텍스', 'S-OIL', '에쓰오일', '현대오일뱅크', '알뜰주유', '충전', '코레일', 'KORAIL', 'SRT', '철도', '승차권', '주유소', '에너비스', '카센타', '카센터', '아마노', '캐피탈', '현대캐', '정비소', '고속버스', '시외버스', '주차', '하이패스', '도로공사', '쏘카', '그린카', '타다', '지하철', '교통', '세차', '정비', '타이어']],
  ['의료·건강', ['병원', '의원', '약국', '치과', '한의원', '안과', '피부과', '내과', '정형외과', '이비인후과', '산부인과', '검진', '메디', '헬스', '필라테스', '요가', 'PT']],
  ['쇼핑·미용', ['올리브영', '무신사', '29CM', '지그재그', '에이블리', 'W컨셉', '유니클로', 'ZARA', 'H&M', '자라', '탑텐', '스파오', '미용실', '헤어', '바버', '네일', '스타필드', '에프알엘', '에프지코리아', '이니스프리', '왁싱', '뷰티', '화장품', '백화점', '아울렛', '신세계', '현대백화점', '롯데백화점', '더현대', '나이키', '아디다스']],
  ['문화·여가', ['CGV', '메가박스', '롯데시네마', '영화', '인터파크', 'NOL', '예스24', 'YES24', '교보문고', '알라딘', '서점', '티켓', '공연', '전시', '박물관', '미술관', '볼링', '노래', '코인', 'PC방', '골프', '영풍문고', '보드게임', '방탈출', 'MIDJOURNEY', '게임', '스팀', 'STEAM', '닌텐도', '플레이스테이션']],
  ['데이트·여행', ['놀유니버스', '소노', '제주', '야놀자', '여기어때', '에어비앤비', 'AIRBNB', '아고다', 'AGODA', '호텔', '모텔', '펜션', '리조트', '항공', '대한항공', '아시아나', '제주항공', '진에어', '티웨이', '트립닷컴', '익스피디아', '스카이스캐너', '마이리얼트립', '클룩', '면세']],
  ['경조사·선물', ['꽃', '플라워', '선물하기', '축의', '부의', '조의', '케이크']],
  ['생활용품', ['워시', '빨래', '코인세탁', '다이소', '쿠팡', 'COUPANG', '오늘의집', '이케아', 'IKEA', '세탁', '철물', '생활', '11번가', 'G마켓', '지마켓', '옥션', '위메프', '티몬', '네이버페이', '스마트스토어', '알리', 'ALI', '테무', 'TEMU']],
];

// 가게 이름을 비교하기 쉽게 다듬기 (지점명·공백·괄호 제거)
export function normMerchant(s) {
  return String(s || '')
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/(주식회사|㈜|\(주\))/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*\S+점$/, (m) => (m.trim().length > 2 ? '' : m)) // "스타벅스 망원점" → "스타벅스"
    .trim()
    .toUpperCase();
}

/**
 * 분류 추측.
 * learned: { "스타벅스": "카페·간식", ... } — 사용자가 고친 기록이 먼저
 * members: [{ name: '범규', match: ['최범규','범규'] }, ...]
 */
export function guessCategory(type, text, learned = {}, members = []) {
  const raw = String(text || '');
  const key = normMerchant(raw);
  if (key && learned[key]) {
    const c = learned[key];
    if ((type === 'in' && IN_CATS.includes(c)) || (type === 'out' && OUT_CATS.includes(c))) return c;
  }
  const up = raw.toUpperCase();
  if (type === 'in') {
    for (const m of members) {
      if ((m.match || [m.name]).some((w) => w && up.includes(String(w).toUpperCase()))) return `${m.name} 입금`;
    }
    if (/급여|월급|상여|수당|용역|인건비|출연료|강사료/.test(raw)) return '월급·수입';
    if (/이자|환급|캐시백|환불|취소|결산/.test(raw)) return '이자·환급';
    return '기타 입금';
  }
  for (const [cat, words] of KEYWORDS) {
    if (words.some((w) => up.includes(w.toUpperCase()))) return cat;
  }
  return '기타 지출';
}

// ───────── 숫자·날짜 도우미 ─────────
const toNum = (s) => {
  if (typeof s === 'number') return s;
  const n = Number(String(s ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// 월/일만 있을 때 연도 정하기 (미래 달이면 작년으로)
function yearFor(month, now) {
  const y = now.getFullYear();
  return month > now.getMonth() + 2 ? y - 1 : y;
}

// ───────── 결제 알림 문자 읽기 ─────────
const SMS_NOISE = /\[?Web발신\]?|\[국외발신\]|\[해외발신\]|광고/gi;
const ISSUERS = /(신한|KB국민|국민|KB|우리|하나|농협|NH|기업|IBK|SC제일|씨티|카카오뱅크|카카오|토스뱅크|토스|케이뱅크|삼성|현대|롯데|비씨|BC|새마을|우체국|수협|부산|경남|대구|광주|전북|제주|신협)(은행|카드|체크|뱅크|페이)?/g;

export function parseSms(text, now = new Date()) {
  let t = String(text || '').replace(SMS_NOISE, ' ').replace(/\r/g, '');
  if (!/\d/.test(t)) return null;

  // 입금/지출 판단
  const isCancel = /취소/.test(t);
  const isIn = /입금|받으신|급여|이자/.test(t) && !/출금|승인|결제|이체출금|사용/.test(t);
  const type = isIn || isCancel ? 'in' : 'out';

  // 금액: "원" 붙은 숫자 중 잔액·누적·한도 뒤가 아닌 것
  let amount = 0;
  const re = /([\d]{1,3}(?:,\d{3})+|\d+)\s*원/g;
  let m;
  while ((m = re.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 6), m.index);
    if (/잔액|누적|한도|잔고|남은/.test(before)) continue;
    amount = toNum(m[1]);
    break;
  }
  if (!amount) {
    // KB처럼 "원" 없이 금액만 한 줄에 있는 형식
    const lines = t.split('\n').map((s) => s.trim());
    for (let i = 0; i < lines.length; i++) {
      if (/^[\d,]+$/.test(lines[i]) && lines[i].includes(',') && !/잔액|누적/.test(lines[i - 1] || '')) {
        amount = toNum(lines[i]);
        break;
      }
    }
  }
  if (!amount) return null;

  // 날짜: 12/02, 12.02, 12-02 (+ 시간)
  let date = ymd(now);
  const dm = t.match(/(?:^|[^\d])(\d{1,2})[\/.\-](\d{1,2})(?:\s*(\d{1,2}):(\d{2}))?/);
  if (dm) {
    const mo = +dm[1], da = +dm[2];
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) date = `${yearFor(mo, now)}-${pad(mo)}-${pad(da)}`;
  }

  // 가게/보낸 사람: 알려진 잡음을 지우고 남는 글자
  let rest = t
    .replace(/(잔액|누적|한도|잔고)\s*[:]?\s*[\d,]+\s*원?/g, ' ')
    .replace(/([\d]{1,3}(?:,\d{3})+|\d+)\s*원/g, ' ')
    .replace(/\(?\s*(일시불|\d+\s*개월|할부)\s*\)?/g, ' ')
    .replace(/\d{1,2}[\/.\-]\d{1,2}(\s*\d{1,2}:\d{2}(:\d{2})?)?/g, ' ')
    .replace(/\d{1,2}:\d{2}/g, ' ')
    .replace(/[\w*]*\*[\w*가-힣]*/g, ' ') // 최*규, 123***45
    .replace(/\(\d{3,4}\)/g, ' ')
    .replace(ISSUERS, ' ')
    .replace(/체크카드|신용카드|카드|승인|결제|출금|입금|이체|사용|일시불|취소|해외|국내|체크|님|고객|ATM|CD|스마트폰|모바일|인터넷|타행|자동/g, ' ')
    .replace(/[\[\]():|,]/g, ' ')
    .replace(/\b[\d,]+\b/g, ' ');
  const chunks = rest.split(/\n|\s{2,}/).map((s) => s.trim()).filter((s) => s && /[가-힣A-Za-z]/.test(s));
  let merchant = chunks.sort((a, b) => b.length - a.length)[0] || '';
  merchant = merchant.replace(/\s+/g, ' ').trim().slice(0, 40);

  merchant = merchant || (type === 'in' ? '입금' : '결제');
  if (isCancel) merchant += ' (취소)';
  return { date, type, amount, memo: merchant, cancel: isCancel };
}

// 여러 개 붙여넣었을 때 나누기: 빈 줄 또는 [Web발신] 기준
export function splitSmsBlock(block) {
  const s = String(block || '').replace(/\r/g, '');
  let parts = s.split(/\n\s*\n|(?=\[Web발신\])/).map((x) => x.trim()).filter(Boolean);
  if (parts.length === 1) {
    // 한 줄에 하나씩 붙여넣은 경우: 줄마다 금액이 있으면 줄 단위로
    const lines = s.split('\n').map((x) => x.trim()).filter(Boolean);
    const withWon = lines.filter((l) => /\d\s*원/.test(l));
    if (lines.length > 1 && withWon.length === lines.length) parts = lines;
  }
  return parts;
}

// ───────── 은행·카드 엑셀 읽기 ─────────
// rows: 2차원 배열 (SheetJS sheet_to_json(header:1, raw:true))
const H = {
  date: /거래일시|거래일자|거래일|이용일시|이용일자|이용일|승인일시|승인일자|승인일|사용일|매출일|날짜|일자|일시/,
  signed: /^거래금액$|^거래금액\(원\)$/,
  out: /출금|찾으신|지급|이용금액|승인금액|결제금액|사용금액|매출금액|청구금액|^금액$|금액\(원\)|거래금액/,
  in: /입금|맡기신|받은금액/,
  kind: /^구분$|거래구분|거래유형|입출금구분|입출구분/,
};
const DESC_RANK = [/가맹점|이용처|사용처|상호/, /기재내용|거래내용|받는분|보낸분|통장표시|상대/, /^내용$|거래처/, /적요/, /메모/];

function excelDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date && !isNaN(v)) return ymd(v);
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const s = String(v).trim();
  let m = s.match(/(\d{4})[.\-\/년\s]+(\d{1,2})[.\-\/월\s]+(\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{2})[.\-\/](\d{1,2})[.\-\/](\d{1,2})/);
  if (m) return `20${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  return null;
}

/**
 * 은행·카드 엑셀 읽기. KB국민은행(출금액/입금액), 토스뱅크(거래금액 +/-),
 * 카드사 명세서(이용금액) 모양을 알아봅니다.
 */
export function parseStatementRows(rows) {
  let hi = -1, cols = null;
  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    const row = (rows[r] || []).map((c) => String(c ?? '').replace(/\s+/g, ''));
    const find = (re, skip = []) => row.findIndex((c, i) => c && re.test(c) && !skip.includes(i) && !H.kind.test(c) && !/잔액|잔고/.test(c));
    const date = find(H.date);
    if (date < 0) continue;
    const inC = find(H.in);
    const outC = find(H.out, [inC]);
    if (outC < 0 && inC < 0) continue;
    const descs = [];
    for (const re of DESC_RANK) {
      row.forEach((c, i) => { if (c && re.test(c) && ![date, inC, outC].includes(i) && !descs.includes(i)) descs.push(i); });
    }
    const kind = row.findIndex((c) => c && H.kind.test(c));
    const cancel = row.findIndex((c) => /취소/.test(c) && !/금액/.test(c));
    const signed = inC < 0 && outC >= 0 && H.signed.test(row[outC]);
    const bal = row.findIndex((c) => /잔액|잔고/.test(c) && !/거래전|이전/.test(c));
    hi = r;
    cols = { date, in: inC, out: outC, descs, kind, cancel, signed, bal };
    break;
  }
  if (hi < 0) return { items: [], error: '거래일·금액 칸을 찾지 못했어요. 은행 앱에서 받은 원본 엑셀인지 확인해 주세요.' };

  const items = [];
  for (let r = hi + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const date = excelDate(row[cols.date]);
    if (!date) continue;
    if (cols.cancel >= 0 && /취소|^Y$/i.test(String(row[cols.cancel] ?? '').trim())) continue;
    const inAmt = cols.in >= 0 ? toNum(row[cols.in]) : 0;
    const outAmt = cols.out >= 0 ? toNum(row[cols.out]) : 0;
    let type, amount;
    if (cols.in >= 0 && cols.out >= 0) {
      if (inAmt > 0) { type = 'in'; amount = inAmt; } else if (outAmt > 0) { type = 'out'; amount = outAmt; } else continue;
    } else if (cols.signed) {
      // 토스뱅크처럼 +는 들어온 돈, -는 나간 돈
      if (!outAmt) continue;
      type = outAmt > 0 ? 'in' : 'out';
      amount = Math.abs(outAmt);
    } else {
      const v = cols.out >= 0 ? outAmt : inAmt;
      amount = Math.abs(v);
      if (!amount) continue;
      type = cols.out >= 0 ? 'out' : 'in';
      if (cols.kind >= 0) {
        const k = String(row[cols.kind] ?? '');
        if (/입금|맡기신/.test(k)) type = 'in';
        else if (/출금|지급|찾으신|승인|결제/.test(k)) type = 'out';
      }
      if (v < 0) type = type === 'out' ? 'in' : 'out'; // 카드 명세서의 음수 = 취소·환불
    }
    let memo = '';
    for (const i of cols.descs) {
      const v = String(row[i] ?? '').replace(/\s+/g, ' ').trim();
      if (v && !/^(체크카드|전자금융|타행이체|인터넷|모바일|스마트폰|펌뱅킹|CMS|FBS|자동이체|이체|입금|출금)$/i.test(v)) { memo = v; break; }
      if (v && !memo) memo = v;
    }
    const tm = String(row[cols.date] ?? '').match(/(\d{1,2}):(\d{2})/);
    const time = tm ? `${pad(+tm[1])}:${tm[2]}` : '';
    const it = { date, time, type, amount, memo: memo.slice(0, 40) || (type === 'in' ? '입금' : '출금') };
    if (cols.bal >= 0 && String(row[cols.bal] ?? '').trim() !== '') it.balance = toNum(row[cols.bal]);
    items.push(it);
  }
  return { items, error: items.length ? null : '읽을 수 있는 거래가 없었어요.' };
}

// 중복 확인용 열쇠
export const txKey = (t) => `${t.date}|${t.type}|${Math.round(t.amount)}|${normMerchant(t.memo).slice(0, 12)}`;

export const MOVE_CAT = '내 통장끼리';

/**
 * 한 건의 분류 정하기. opts.own: 우리 통장 이름에 들어가는 말 (예: ['빙구네','저축용'])
 * 우리 통장끼리 옮긴 돈은 type 'move'로 두어 수입·지출 합계에서 뺍니다.
 * 적금·저축 통장으로 보낸 돈은 '저축·적금'으로 따로 봅니다.
 */
export function classify(t, opts = {}) {
  const { learned = {}, members = [], own = [] } = opts;
  const memo = String(t.memo || '');
  const key = normMerchant(memo);
  if (key && learned[key] === MOVE_CAT) return { type: 'move', cat: MOVE_CAT };
  const isOwn = own.some((w) => w && memo.includes(w));
  if (/가승인|선승인/.test(memo)) return { type: 'move', cat: MOVE_CAT }; // 택시 가승인·취소는 서로 지워지니 합계에서 빼요
  if (isOwn) {
    if (t.type === 'out' && /적금|저축|청약/.test(memo)) return { type: 'out', cat: '저축·적금' };
    return { type: 'move', cat: MOVE_CAT };
  }
  let cat = guessCategory(t.type, memo, learned, members);
  if (t.type === 'in' && cat === '기타 입금' && guessCategory('out', memo, {}, []) !== '기타 지출') cat = '이자·환급'; // 가게에서 들어온 돈 = 환불
  if (t.type === 'out' && cat === '기타 지출') {
    // 우리 둘 중 한 사람 개인 통장으로 보낸 돈 = 허브 통장으로 옮긴 돈 (합계에서 빼고 따로 보여줌)
    const m = members.find((x) => (x.match || [x.name]).some((w) => w && memo.includes(w)));
    if (m) return { type: 'move', cat: `${m.name} 통장으로` };
    if (/^[가-힣]{3}$/.test(memo.trim()) || /^[가-힣]{2,4}\(/.test(memo.trim())) cat = '송금·이체';
  }
  return { type: t.type, cat };
}
