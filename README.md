# Sky Lounge feedback form

The guest feedback form for Hotel Sky Lounge, Nanded, and the small Google Apps Script endpoint behind it.

## What is here

- `index.html` - the whole guest-facing page: one file, no build step, no dependencies. Ratings, an optional suggestion, name, optional contact number, optional date of birth, and an optional photo. Served at https://sky-lounge-feedback.pages.dev/
- `apps-script/Code.gs` - the endpoint the page posts to. It appends a row to the "Form responses 1" tab of the responses sheet, saves any photo to a Drive folder called "Sky Lounge Feedback Photos", and returns the row number it wrote.
- `apps-script/Cleanup.gs` - photo retention. Anything in the photo folder older than 180 days is moved to the Drive trash. It runs from the photo upload path, so it needs no separate trigger.
- `apps-script/appsscript.json` - the Apps Script project manifest (Asia/Kolkata, web app open to anyone).

## How a submission works

Two phases, so a guest never waits on a photo:

1. On submit the page posts the ratings, suggestion, name, contact number and date of birth only. The row is appended and the page shows the thank-you screen as soon as the endpoint confirms, returning the row number it wrote.
2. The photo then uploads on its own, in the background, and its Drive link is written into the Photo cell of that same row. It never appends a row, so a late photo cannot duplicate one. If the guest closes the phone or the upload fails, the row is already saved and only the photo is lost.

## Deploying

- Page: upload `index.html` to the Cloudflare Pages project `sky-lounge-feedback`.
- Endpoint: push `apps-script/` to the Apps Script project and publish a new version of the existing web app deployment.
