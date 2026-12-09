/**
 * 마음 상담 신청 (App-3) — Google Apps Script
 *
 * 두 가지 방식 모두 지원합니다.
 *  A) GitHub Pages 의 index.html → fetch POST → doPost 가 시트에 저장
 *  B) Apps Script 웹앱 주소로 바로 접속 → doGet 이 Index.html 화면을 보여줌
 *     (이때는 편집기에 'Index' 라는 HTML 파일이 있어야 해요)
 *
 * 시트 열: 제출일시 | 학년 | 반 | 번호 | 이름 | 희망날짜 | 희망요일 | 희망시간 | 상담내용 | 처리상태 | 메모
 */

// 스프레드시트에서 확장 프로그램 → Apps Script 로 만들었다면 비워 두세요.
// 별도 스크립트라면 스프레드시트 주소의 /d/ 와 /edit 사이 ID 를 넣으세요.
const SPREADSHEET_ID = '';

const SHEET_NAME = '상담신청';
const HEADERS = ['제출일시', '학년', '반', '번호', '이름', '희망날짜', '희망요일', '희망시간', '상담내용', '처리상태', '메모'];
const WEEKDAYS = ['월', '화', '수', '목', '금'];
const TIME_SLOTS = ['점심시간', '방과후'];
const STATUS = ['접수', '일정 안내함', '상담 완료', '보류'];

// ===== 화면 / 상태 확인 =====
function doGet(e) {
  try {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('마음 상담 신청')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    // Index 파일이 없으면(= GitHub Pages 방식) 동작 확인용 응답
    return json_({ result: 'success', message: '마음 상담 신청 API가 동작 중이에요.' });
  }
}

// ===== A) GitHub Pages 에서 보낸 신청 =====
function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    save_(data);
    return json_({ result: 'success' });
  } catch (err) {
    return json_({ result: 'error', message: err.message });
  }
}

// ===== B) Apps Script 화면에서 google.script.run 으로 보낸 신청 =====
function submitCounselRequest(data) {
  save_(data);
  return { result: 'success' };
}

// ===== 저장 =====
function save_(d) {
  const error = validate_(d);
  if (error) throw new Error(error);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet_();
    const row = sheet.getLastRow() + 1;
    const range = sheet.getRange(row, 1, 1, HEADERS.length);
    range.setNumberFormats([['yyyy-mm-dd hh:mm', '0', '0', '0', '@', '@', '@', '@', '@', '@', '@']]);
    range.setValues([[
      new Date(),
      Number(d.grade), Number(d.klass), Number(d.number),
      clean_(d.name, 20),
      d.date,
      d.weekday + '요일',
      d.timeSlot,
      clean_(d.content, 2000),
      '접수',
      ''
    ]]);
    sheet.getRange(row, 9).setWrap(true);
  } finally {
    lock.releaseLock();
  }
}

// ===== 입력값 검사 =====
function validate_(d) {
  if (!d) return '신청 내용이 비어 있어요.';
  const inRange = function (v, min, max) { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max; };
  if (!inRange(d.grade, 1, 3)) return '학년은 1~3 중에서 골라 주세요.';
  if (!inRange(d.klass, 1, 7)) return '반은 1~7 중에서 골라 주세요.';
  if (!inRange(d.number, 1, 32)) return '번호는 1~32 중에서 골라 주세요.';
  if (!d.name || !String(d.name).trim()) return '이름을 적어 주세요.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return '희망 날짜를 골라 주세요.';
  const today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  if (d.date < today) return '오늘 이후 날짜를 골라 주세요.';
  const p = d.date.split('-');
  const day = new Date(+p[0], +p[1] - 1, +p[2]).getDay();
  if (day === 0 || day === 6) return '주말은 상담이 어려워요. 평일로 골라 주세요.';
  if (WEEKDAYS.indexOf(d.weekday) === -1) return '희망 요일을 골라 주세요.';
  if (TIME_SLOTS.indexOf(d.timeSlot) === -1) return '희망 시간(점심시간/방과후)을 골라 주세요.';
  if (!d.content || String(d.content).trim().length < 10) return '상담 희망 내용을 10자 이상 적어 주세요.';
  return null;
}

// ===== 시트 준비 =====
function getSheet_() {
  const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
      .setFontWeight('bold').setBackground('#F6D9C4').setFontColor('#4A3426').setHorizontalAlignment('center');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** 처음 한 번 편집기에서 실행: 열 너비 · 처리상태 드롭다운 · 권한 승인 */
function setup() {
  const sheet = getSheet_();
  sheet.setColumnWidth(1, 140);
  sheet.setColumnWidths(2, 3, 50);
  sheet.setColumnWidth(5, 90);
  sheet.setColumnWidth(6, 100);
  sheet.setColumnWidths(7, 2, 80);
  sheet.setColumnWidth(9, 420);
  sheet.setColumnWidth(10, 100);
  sheet.setColumnWidth(11, 200);
  sheet.getRange('I2:I').setWrap(true);
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).build();
  sheet.getRange('J2:J').setDataValidation(rule);
}

// ===== 도구 =====
// 수식 주입 방지(=, +, -, @ 로 시작하면 앞에 ' 추가) + 길이 제한
function clean_(v, maxLen) {
  let s = String(v == null ? '' : v).trim().slice(0, maxLen);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
