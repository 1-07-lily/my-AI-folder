/**
 * 오늘의 마음 – 구글 Apps Script
 *
 * 처음 실행하면 선생님 구글 드라이브에 '마음챙김' 스프레드시트를 만들고,
 * 학생이 보낸 기분을 한 줄씩 저장합니다.
 *
 * 설정 방법은 README.md를 참고하세요.
 */

var SPREADSHEET_NAME = '마음챙김';
var SHEET_NAME = '응답';
var HEADERS = ['보낸 시각', '날짜', '학년', '반', '번호', '이름', '기분', '이유'];
var MOODS = {
  happy: '😄 행복해요',
  calm: '😌 편안해요',
  soso: '😐 그저 그래요',
  tired: '😪 피곤해요',
  anxious: '😟 불안해요',
  sad: '😢 슬퍼요'
};

/** 편집기에서 한 번 실행하세요. 스프레드시트를 만들고 주소를 로그에 보여 줍니다. */
function setup() {
  var ss = getSpreadsheet_();
  Logger.log('마음챙김 스프레드시트: ' + ss.getUrl());
}

function getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (err) {
      // 파일이 지워졌으면 새로 만듭니다.
    }
  }
  var ss = SpreadsheetApp.create(SPREADSHEET_NAME);
  var sheet = ss.getSheets()[0];
  sheet.setName(SHEET_NAME);
  sheet.appendRow(HEADERS);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, HEADERS.length)
    .setFontWeight('bold')
    .setBackground('#E8F1FB');
  sheet.setColumnWidth(1, 150);
  sheet.setColumnWidth(6, 90);
  sheet.setColumnWidth(7, 120);
  sheet.setColumnWidth(8, 420);
  props.setProperty('SPREADSHEET_ID', ss.getId());
  return ss;
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    var grade = toInt_(data.grade, 1, 3);
    var classNo = toInt_(data.classNo, 1, 7);
    var number = toInt_(data.number, 1, 32);
    var name = clean_(data.name, 20);
    var mood = MOODS[data.mood];
    var reason = clean_(data.reason, 300);

    if (!grade || !classNo || !number || !name || !mood || !reason) {
      return json_({ ok: false, error: '빠진 항목이 있어요.' });
    }

    var sheet = getSpreadsheet_().getSheetByName(SHEET_NAME);
    var now = new Date();
    var tz = Session.getScriptTimeZone() || 'Asia/Seoul';
    sheet.appendRow([
      now,
      Utilities.formatDate(now, tz, 'yyyy-MM-dd'),
      grade,
      classNo,
      number,
      name,
      mood,
      reason
    ]);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/** 배포 주소를 브라우저로 열었을 때 연결 확인용 */
function doGet() {
  return json_({ ok: true, message: '오늘의 마음 서버가 켜져 있어요.' });
}

function toInt_(v, min, max) {
  var n = parseInt(v, 10);
  return n >= min && n <= max ? n : null;
}

/** 공백 정리, 길이 제한, 수식으로 해석되지 않도록 처리 */
function clean_(v, max) {
  var s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
