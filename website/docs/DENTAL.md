# Dental Records Page

`/dental`: Tyler's dental records, for him and for dentists he shares them with. The page
holds nothing private itself. Everything comes from the backend once the visitor's let in.
Where the records come from, the manifest's format and share links:
`pi/docs/services/dental-records.md`.

`noindex`, `no-referrer`, not in the sitemap, not linked from anywhere.

## Who gets in

`useDentalAccess` decides, once the page has mounted:

1. A share token in the url hash (`/dental#share=<token>`): a dentist with a link. Sent as
   `X-Dental-Share`. A dead link shows "expired or turned off, ask Tyler for a new one".
2. Otherwise the admin login (`ADMIN_TOKEN_STORAGE_KEY`, the same as `/admin`), so signed in
   to one is signed in to both. An expired login logs out and shows the login form.
3. Neither: the admin login form.

## What's on it

- **Header**: name, date of birth, counts, when the summary was updated. View x-rays (shown
  when there are any) opens `XrayGallery`, a near full-screen popup of every dated x-ray and
  photo, newest first, each tappable to open in the viewer and with its own Download. Download everything
  (a zip of every file plus a `README.txt` summary with the timeline and clinical notes, newest first), Print
  summary, and Log out for the admin. A share link sees who it's for and when it runs out.
- **Snapshot** (`DentalSnapshot`), written for a dentist taking Tyler on (or an office
  deciding which dentist to book him with), so the most useful things come first: "Why he's
  coming in" (the overview's `reason`), "Before treating" (the alerts), "Still open / to watch"
  next to "Key dates" (last cleaning, last x-rays...), "Current teeth" (each tooth status,
  flagged "Watch" where needed; tapping one opens it in By tooth) next to "Start with these
  files" (the overview's `key_records`), "Good to know", "Care team" with "Not in these
  records", and "History in brief". A share link also gets a line saying how to use the page.
- Records marked `private` (registration, insurance, billing paperwork) are kept out of
  everything below and out of the header's counts (`withoutPrivate`). A share link never gets
  them from the backend; the admin sees them in a fifth tab, **Private**, shown only when
  there are some. The admin's zip has them, a share link's doesn't.
- Under "History and records", five views, picked by the sticky tab bar. Everything is
  newest first, since the latest state matters most to a dentist:
  - **Timeline**: every visit, newest first. Filter chips by kind (only the kinds there are),
    "X-rays and photos" (off to start) mixes each dated image in on its own date (under that
    day's visit), "Oldest first". Each visit card opens up to its clinical notes and that day's files.
  - **By tooth** (`DentalTeeth`): a chart of all 32 teeth (upper #1-16, lower #32-17, the
    patient's right on the left), amber for teeth to watch, teal for any history. Picking one
    shows its status, its x-rays and photos newest first, the visits that touched it (the same
    cards), and any other file tagged with it.
  - **X-rays and photos**: every dated image, newest first, with a chip per tooth to
    see only the images that show it.
  - **By dentist**: each provider's contact details, their visits newest first (the same cards), and their
    files that aren't from a visit.
  - **All files**: search (title, file name, notes, `#31`-style teeth) and category chips,
    grouped by category, newest first.
- **Share links** (admin only): make a link (copied to the clipboard and shown once), see when
  each was last opened, turn one off.

## Files

The record files are private, so an `<img src>` or `<a href>` can't load them. `DentalFiles`
fetches each with the access header, keeps it as a blob url for the visit (revoked when the
access changes), and shows it in a full-screen viewer: images inline, PDFs in a frame, with
Download and Close (Esc closes too, and only the viewer when it's open over the x-ray gallery). `RecordThumb` is the tap-to-open preview the timeline and
imaging views use.

Printing renders the open view with the filter controls hidden and every visit's notes
expanded.

## Code

| File | Purpose |
|------|---------|
| `app/dental/page.tsx`, `layout.tsx` | Route, metadata |
| `app/dental/dentalApi.ts` | Types and calls (`fetchDentalRecords`, `fetchRecordFile`, `fetchAllRecordsZip`, share links) |
| `app/dental/dentalFormat.ts` | Pure logic: dates (read by hand so they don't shift a day), `buildTimeline`, `imagingRecords`, `imagingTeeth`, `newestVisitsFirst`, `keyRecords`, `groupRecords`, `withoutPrivate`, the tooth chart (`UPPER_TEETH`, `LOWER_TEETH`, `toothHistory`, `toothMarks`), `telHref`, share link building and reading. Tested in `dentalFormat.test.ts` |
| `components/dental/DentalRecordsPage.tsx` | Access gate, loading, header, tabs, opening a tooth from the snapshot |
| `components/dental/DentalSnapshot.tsx` | The snapshot at the top |
| `components/dental/DentalTeeth.tsx` | By tooth: the chart and one tooth's history |
| `components/dental/useDentalAccess.ts` | Share token or admin login |
| `components/dental/DentalFiles.tsx` | Blob cache, viewer, `RecordThumb`, `saveBlobUrl` |
| `components/dental/DentalTimeline.tsx` | Timeline and `VisitCard` |
| `components/dental/DentalImaging.tsx` | Imaging by tooth, and `XrayGallery` (the header's x-ray popup) |
| `components/dental/DentalProviders.tsx` | By dentist |
| `components/dental/DentalFileList.tsx` | All files |
| `components/dental/DentalShares.tsx` | Share link panel |
| `components/dental/DentalUi.tsx` | `Chip`, `ToothBadges`, `Section`, `RecordRow` |
