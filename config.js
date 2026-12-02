// ─────────────────────────────────────────────
//  빙구네 가계부 설정 — 이 파일만 고치면 돼요
// ─────────────────────────────────────────────
export const CONFIG = {
  appName: '빙구네 가계부',

  // 파이어베이스 콘솔 > 프로젝트 설정 > 내 앱(웹) 에서 복사해 넣으세요.
  // 비워 두면 '미리보기 모드'로 열려요 (이 기기에만 저장).
  firebase: {
    apiKey: 'AIzaSyAR5MuH9tvk6DA3mkr_exM_fQde0V0zKJY',
    authDomain: 'bingye-gagyebu.firebaseapp.com',
    projectId: 'bingye-gagyebu',
    appId: '1:628391818968:web:fa75073d766bbe4ef609ad',
  },

  // 같이 쓰는 사람. email은 구글 로그인에 쓰는 주소 (firestore.rules에도 똑같이 넣어야 해요)
  // match: 은행 내역에 이 글자가 있으면 그 사람 돈으로 봐요
  members: [
    { name: '범규', email: 'bumgyu0108@gmail.com', match: ['최범규', '범규'] },
    { name: '정빈', email: '', match: ['안정빈', '정빈'] },
  ],

  // 통장 목록. owner: '공동' 또는 사람 이름.
  // 공동 통장의 지출은 처음부터 예산에 들어가고, 개인 통장의 지출은 예산 밖으로 들어가요.
  // (기록마다 '예산에 넣기'를 켜고 끌 수 있어요)
  accounts: [
    { name: '빙구네 생활비 통장', owner: '공동' },
    { name: '빙구네 수입통장', owner: '공동' },
    { name: '빙구네 적금', owner: '공동' },
    { name: '저축용', owner: '공동' },
    { name: '안꼬 적금', owner: '공동' },
    { name: '범규 국민 통장', owner: '범규' },
    { name: '정빈 통장', owner: '정빈' },
  ],

  // 우리 통장 이름에 들어가는 말 — 이 통장들끼리 옮긴 돈은 수입·지출에서 빼요
  ownAccountWords: ['빙구네', '저축용', '안꼬'],

  // 개인 통장에서 나갔어도 생활비로 보고 처음부터 예산에 넣을 분류
  // (예: 범규 통장에서 내는 전세대출 이자)
  sharedCats: ['주거·관리비', '공과금·보험', '통신·구독'],
};
