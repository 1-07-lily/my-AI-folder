/**
 * 마음 쉼표 · 학생 상담 신청 — Google Apps Script
 *
 * 연결된 스프레드시트: 학생상담
 * https://docs.google.com/spreadsheets/d/144Ic2uVCs1WJg0hG5sRrztvREa4knPu0AhqzqMQUjJc/edit
 *
 * 기능
 *  - doPost : 웹앱(index.html)에서 보낸 상담 신청을 시트에 저장
 *  - doGet  : ?action=booked&date=YYYY-MM-DD → 그 날 이미 신청된 교시 목록 반환
 *  - 같은 날짜·같은 교시 중복 신청 방지 (처리상태가 '취소'인 행은 제외)
 */

const SPREADSHEET_ID = '144Ic2uVCs1WJg0hG5sRrztvREa4knPu0AhqzqMQUjJc';
const SHEET_NAME = '상담신청';
const HEADERS = ['제출일시', '학년', '반', '번호', '이름', '희망날짜', '희망시간', '상담내용', '처리상태'];
const PERIODS = ['1교시', '2교시', '3교시', '4교시', '5교시', '6교시', '7교시', '8교시', '9교시'];

/** 시트를 가져오고, 없으면 만들어 머리글을 꾸밉니다. */
function getSheet_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    // 처음 만든 첫 번째 시트를 재사용
    sheet = ss.getSheets()[0];
    sheet.setName(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0 || sheet.getRange(1, 1).getValue() !== HEADERS[0]) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
  const header = sheet.getRange(1, 1, 1, HEADERS.length);
  header.setFontWeight('bold').setBackground('#f4b393').setFontColor('#5b4033').setHorizontalAlignment('center');
  sheet.setFrozenRows(1);
  return sheet;
}

/** 처음 한 번 편집기에서 실행하면 시트 모양(열 너비, 상태 드롭다운)을 정리합니다. */
function setup() {
  const sheet = getSheet_();
  sheet.setColumnWidth(1, 150);
  sheet.setColumnWidths(2, 3, 50);
  sheet.setColumnWidth(5, 90);
  sheet.setColumnWidth(6, 100);
  sheet.setColumnWidth(7, 80);
  sheet.setColumnWidth(8, 380);
  sheet.setColumnWidth(9, 90);
  sheet.getRange('F2:F').setNumberFormat('@'); // 희망날짜를 텍스트로 보관
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['접수', '확정', '완료', '취소'], true)
    .build();
  sheet.getRange('I2:I').setDataValidation(rule);
  sheet.getRange('H2:H').setWrap(true);
}

/** 예약 현황 조회 */
function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.action === 'booked' && params.date) {
    return json_({ result: 'success', booked: getBookedPeriods_(params.date) });
  }
  return json_({ result: 'success', message: '학생 상담 신청 API가 동작 중입니다.' });
}

/** 상담 신청 저장 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const data = JSON.parse(e.postData.contents);
    const error = validate_(data);
    if (error) return json_({ result: 'error', message: error });

    if (getBookedPeriods_(data.date).indexOf(data.period) !== -1) {
      return json_({ result: 'error', message: '이미 다른 친구가 신청한 시간이에요. 다른 시간을 골라주세요.' });
    }

    const sheet = getSheet_();
    const row = sheet.getLastRow() + 1;
    const range = sheet.getRange(row, 1, 1, HEADERS.length);
    range.setNumberFormats([['yyyy-mm-dd hh:mm:ss', '0', '0', '0', '@', '@', '@', '@', '@']]);
    range.setValues([[
      new Date(),
      Number(data.grade),
      Number(data.classNo),
      Number(data.number),
      clean_(data.name),
      data.date,
      data.period,
      clean_(data.content),
      '접수'
    ]]);
    sheet.getRange(row, 8).setWrap(true);

    return json_({ result: 'success', row: row });
  } catch (err) {
    return json_({ result: 'error', message: '저장 중 문제가 생겼어요: ' + err.message });
  } finally {
    lock.releaseLock();
  }
}

/** 해당 날짜에 이미 신청된 교시 (취소 제외) */
function getBookedPeriods_(date) {
  const sheet = getSheet_();
  const last = sheet.getLastRow();
  if (last < 2) return [];
  const rows = sheet.getRange(2, 6, last - 1, 4).getDisplayValues(); // F:희망날짜, G:희망시간, H, I:처리상태
  return rows
    .filter(function (r) { return normalizeDate_(r[0]) === date && r[3] !== '취소'; })
    .map(function (r) { return r[1]; });
}

/** 입력값 검사 */
function validate_(d) {
  if (!d) return '데이터가 비어 있어요.';
  const inRange = function (v, min, max) { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max; };
  if (!inRange(d.grade, 1, 3)) return '학년은 1~3 중에서 골라주세요.';
  if (!inRange(d.classNo, 1, 7)) return '반은 1~7 중에서 골라주세요.';
  if (!inRange(d.number, 1, 32)) return '번호는 1~32 중에서 골라주세요.';
  if (!d.name || String(d.name).trim().length < 2) return '이름을 적어주세요.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return '희망 날짜를 골라주세요.';
  const today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  if (d.date < today) return '오늘 이후 날짜를 골라주세요.';
  const day = new Date(d.date + 'T00:00:00').getDay();
  if (day === 0 || day === 6) return '주말은 상담이 어려워요. 평일을 골라주세요.';
  if (PERIODS.indexOf(d.period) === -1) return '희망 시간을 1~9교시 중에서 골라주세요.';
  if (!d.content || String(d.content).trim().length < 2) return '상담 내용을 적어주세요.';
  return null;
}

/** 수식 주입 방지 + 길이 제한 */
function clean_(v) {
  let s = String(v || '').trim().slice(0, 1000);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

/** 시트에 날짜가 날짜형으로 들어가 있어도 YYYY-MM-DD로 맞춤 */
function normalizeDate_(v) {
  const m = String(v).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  if (!m) return String(v);
  return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
