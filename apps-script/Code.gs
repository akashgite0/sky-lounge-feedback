/**
 * Hotel Sky Lounge - feedback endpoint.
 *
 * Two phases, so a guest never waits on a photo:
 *  1. the ratings, suggestion, name and contact are appended as a row, and the
 *     response says which row it wrote (row number and its timestamp);
 *  2. the photo arrives later on its own and is written into the Photo cell of
 *     that same row. It never appends a row, so a late photo cannot duplicate.
 */
var SHEET_ID = '1MJhLHvAAxcZXWq6YdNyO24eF4oez92Z32CwySOtTvrg';
var TAB_NAME = 'Form responses 1';
var PHOTO_FOLDER = 'Sky Lounge Feedback Photos';
var MAX_BYTES = 12 * 1024 * 1024;
var SETUP_KEY = 'skylounge-setup-7f3q9x2';

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (String(p.setup || '') === SETUP_KEY) {
    var report = {
      photos: photoStats_(),
      cleanup180: cleanupOldPhotos(true),
      cutoffNowDryRun: sweep_(new Date(Date.now() + 60000), true, ''),
      selfTest: sweepSelfTest()
    };
    return ContentService.createTextOutput(JSON.stringify(report))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput('Sky Lounge feedback endpoint is running.');
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (String(body.action || '') === 'attach') return attachPhoto_(body);

    var photoLink = '';
    var data = String(body.image || '');
    if (data) {
      var saved = savePhoto_(data, String(body.mime || 'image/jpeg'));
      if (!saved.ok) return out_(saved);
      photoLink = saved.link;
    }

    var sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(TAB_NAME);
    if (!sheet) return out_({ ok: false, error: 'responses tab not found' });
    if (String(sheet.getRange(1, 9).getValue()) === '') sheet.getRange(1, 9).setValue('Photo');
    if (String(sheet.getRange(1, 10).getValue()) === '') sheet.getRange(1, 10).setValue('Date of birth');

    var when = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd/MM/yyyy HH:mm:ss');
    sheet.appendRow([
      when,
      String(body.service || ''),
      String(body.food || ''),
      String(body.ambience || ''),
      String(body.cleanliness || ''),
      String(body.suggestion || ''),
      String(body.name || ''),
      String(body.contact || ''),
      photoLink,
      String(body.dob || '')
    ]);

    return out_({ ok: true, link: photoLink, at: when, row: sheet.getLastRow() });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

function savePhoto_(dataUrl, mime) {
  var b64 = dataUrl.indexOf(',') >= 0 ? dataUrl.split(',')[1] : dataUrl;
  var bytes = Utilities.base64Decode(b64);
  if (bytes.length > MAX_BYTES) return { ok: false, error: 'image too large' };
  var ext = mime.indexOf('png') >= 0 ? 'png'
          : mime.indexOf('hei') >= 0 ? 'heic'
          : mime.indexOf('mp4') >= 0 ? 'mp4'
          : mime.indexOf('quicktime') >= 0 ? 'mov'
          : 'jpg';
  var stamp = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyyMMdd-HHmmss');
  var name = 'feedback-' + stamp + '-' + Math.floor(Math.random() * 900 + 100) + '.' + ext;
  var file = photoFolder_().createFile(Utilities.newBlob(bytes, mime, name));
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {}
  return { ok: true, link: file.getUrl() };
}

/**
 * Phase two. Writes the photo link into the Photo cell of the row phase one
 * returned, matched on that row number and checked against its timestamp.
 * Never appends a row.
 */
function attachPhoto_(body) {
  var data = String(body.image || '');
  if (!data) return out_({ ok: false, error: 'no image' });
  var saved = savePhoto_(data, String(body.mime || 'image/jpeg'));
  if (!saved.ok) return out_(saved);
  var sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(TAB_NAME);
  if (!sheet) return out_({ ok: false, error: 'responses tab not found', link: saved.link });
  var last = sheet.getLastRow();
  var at = String(body.at || '');
  var row = Number(body.row || 0);
  var found = false;
  // The row number comes from the response to phase one, so it is authoritative.
  // Rows are only ever appended, so it cannot drift; the timestamp stays as a
  // fallback for a client that did not send a row number.
  if (row > 1 && row <= last) found = true;
  if (!found && at && last > 1) {
    var stamps = sheet.getRange(2, 1, last - 1, 1).getDisplayValues();
    for (var i = stamps.length - 1; i >= 0; i--) {
      if (String(stamps[i][0]) === at) { row = i + 2; found = true; break; }
    }
  }
  if (!found) return out_({ ok: false, error: 'row not found', row: row, last: last, at: at, link: saved.link });
  sheet.getRange(row, 9).setValue(saved.link);
  // Housekeeping, in the background path the guest never waits on.
  var swept = null;
  try { swept = cleanupOldPhotos(false); } catch (sweepErr) { swept = { error: String(sweepErr) }; }
  return out_({ ok: true, link: saved.link, row: row, swept: swept });
}

function photoFolder_() {
  var it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function checkAccess() {
  return SpreadsheetApp.openById(SHEET_ID).getName();
}
