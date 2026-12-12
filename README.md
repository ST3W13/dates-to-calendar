# Dates to Calendar

Convert dates from a spreadsheet into all-day calendar events. Preview errors and exact duplicates before exporting, without uploading the file.

## Use it

Open a UTF-8 CSV file (up to 1 MB) or paste its text. The required headers are `title` and `date`; `description` is optional and may contain quoted commas or line breaks. Column order does not matter. Select comma or semicolon, then **Preview dates**. You can try it without a file using **Load example**.

```csv
title,date,description
Volunteer orientation,2027-01-18,Bring your welcome pack
Calendar review,2027-01-25,"Budget, room and volunteers"
```

The app exports only valid, distinct rows (up to 1,000 input records). It accepts only actual calendar dates in `YYYY-MM-DD` format. Exact duplicates compare the trimmed title, date and description. Events are all-day dates without time zones. Optionally add the same reminder to all valid rows; your calendar can ignore, alter or duplicate reminders and repeat imports. Try a separate calendar first.

## Run locally

Serve the repository over HTTPS or localhost (needed for the standard browser hashing API). For example:

```sh
python3 -m http.server 8080
```

Visit `http://localhost:8080`. Run model tests using Node 22+:

```sh
npm test
```

Good contributions include small synthetic CSV fixtures from different spreadsheet applications and notes about imports into specific calendar clients. Do not post real events or personal information. MIT licensed.
