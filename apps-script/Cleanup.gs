/**
 * Hotel Sky Lounge - photo retention.
 *
 * Feedback photos live in the "Sky Lounge Feedback Photos" folder. Anything
 * older than PHOTO_RETENTION_DAYS is moved to the Drive trash, so the free
 * storage does not fill up. The sheet keeps its Drive link, and a trashed file
 * stays recoverable for 30 days.
 *
 * Age is the file's last update, which is when the guest's photo was uploaded.
 * Drive does not expose a settable created date, so upload time is the honest
 * clock here.
 *
 * There is no separate trigger: the sweep runs from the photo upload path
 * (phase two), which the guest never waits on. DriveApp is already authorised
 * for the web app, so this needs no new permission and no action from the owner.
 */
var PHOTO_RETENTION_DAYS = 180;

function cleanupOldPhotos(dryRun) {
  var cutoff = new Date(Date.now() - PHOTO_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  var report = sweep_(cutoff, dryRun === true, '');
  report.retentionDays = PHOTO_RETENTION_DAYS;
  report.dryRun = dryRun === true;
  return report;
}

/**
 * Moves files in the photo folder last updated before cutoff to the trash.
 * dryRun counts without deleting. A name prefix limits the sweep to test files.
 */
function sweep_(cutoff, dryRun, namePrefix) {
  var folder = photoFolder_();
  var files = folder.getFiles();
  var hit = 0;
  var kept = 0;
  var names = [];
  while (files.hasNext()) {
    var f = files.next();
    if (namePrefix && String(f.getName()).indexOf(namePrefix) !== 0) continue;
    if (f.getLastUpdated() < cutoff) {
      if (!dryRun) f.setTrashed(true);
      hit++;
      if (names.length < 5) names.push(f.getName());
    } else {
      kept++;
    }
  }
  return { cutoff: cutoff.toISOString(), matched: hit, kept: kept, dryRun: dryRun === true, sample: names, folder: folder.getName() };
}

/** Counts what is in the folder, so a run can be checked without deleting. */
function photoStats_() {
  var folder = photoFolder_();
  var files = folder.getFiles();
  var total = 0;
  var oldest = null;
  while (files.hasNext()) {
    var f = files.next();
    total++;
    var u = f.getLastUpdated();
    if (!oldest || u < oldest) oldest = u;
  }
  return { total: total, oldest: oldest ? oldest.toISOString() : null };
}

/**
 * End-to-end proof of the delete path on a file this function creates itself:
 * a real sweep with a future cutoff, limited to the test prefix, so no guest
 * photo can be touched.
 */
function sweepSelfTest() {
  var folder = photoFolder_();
  var name = 'cleanup-test-' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyyMMdd-HHmmss') + '.txt';
  var test = folder.createFile(Utilities.newBlob('retention test', 'text/plain', name));
  var real = sweep_(new Date(Date.now() + 60000), false, 'cleanup-test-');
  var left = 0;
  var it = folder.getFilesByName(name);
  while (it.hasNext()) { it.next(); left++; }
  return { created: name, sweep: real, stillInFolder: left };
}
