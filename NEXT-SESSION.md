# Kickoff: website admin, next session

Paste this file (and `index.html` + the `/admin` folder) at the start of the next session.

## Context

- **Website:** Dr. Valentina Cortés-Urra's academic profile, https://valentinacortes-urra.org
- **Repo:** `ValentinaACortesUrra/website_vale`, branch `main`, served by GitHub Pages. Plain HTML/CSS/JS,
  all content in one `index.html` (single-page sections switched by JS) plus `style.css`.
- **Goal:** let a non-technical colleague (and me) update the site through a browser-only admin page,
  no code, no installs. Mostly used by the colleague, so: plain language, English + Spanish interface,
  previews, undo, nothing technical in sight.

## What exists now

**Admin (`/admin`)**, see `/admin/README.md` for the technical details:

- **Shared core** (`admin-core.js` + `admin.css`): lock screen (fine-grained GitHub token, checked with
  GitHub before anything is shown), section switch, EN/ES switch, add / edit / delete / undo, previews,
  "where it goes", one commit per change, conflict-safe retries, live check after publishing, drafts.
- **News & Media** (`index.html`): LinkedIn post / news or event / video; image upload (resized,
  metadata stripped); YouTube/Vimeo embeds; old images cleaned up on delete/replace.
- **Publications & presentations** (`publications.html`): journal article, book, chapter, conference paper,
  presentation only. A paper and its presentation are linked (`data-pair`) and edited/deleted together.
  DOI auto-fill (Crossref). Valentina is always bold. "To be presented at" switches to "Presented at" by itself.
- **Teaching** (`teaching.html`): courses, guest lectures, supervision. TU/e quarter helper (2026-2027 only so far),
  automatic "(upcoming)" / "Upcoming ·" labels, supervision status (in progress / graduated).

**On the site (`index.html`)**
- Markers around 8 lists: `MEDIA-CARDS`, `PUB-ARTICLES`, `PUB-BOOKS`, `PUB-PAPERS`, `PRESENTATIONS`,
  `TEACH-COURSES`, `TEACH-GUEST`, `TEACH-SUPERVISION`.
- Script at the bottom for date-based labels (`.upcoming-label[data-upcoming-until]`,
  `[data-switch-on]`, and "Upcoming ·" on future News & Media cards).
- Teaching items have hidden `data-start` dates. For old items where only the year was known, these are
  approximate (1 January, or 1 September for "2025 - present"); they only affect order.

## Decisions already made (keep these)

- The cards on the site stay **in English**; only the admin interface is bilingual. In Spanish mode
  the form reminds her to write card texts in English (titles may stay in their original language).
- **Valentina's name is always bold**, in every list.
- Conference papers appear **both** under Publications and Conference presentations; the presentation
  card may have more detail and even a different title (e.g. Leuven 2026). Existing wording stays as is.
- One image per News & Media card.
- The admin page is hidden behind the key screen. The HTML itself is public (GitHub Pages can't protect
  files), and that's fine: nothing secret is in it.
- Edits keep an item in its place; undo restores the file byte for byte.

## Backlog, in the agreed order

### 1. Change history ("Recent changes") ⭐ next
Undo only covers the last change in a session. Add a tab that lists recent changes made through the admin
(from the git commit history: "Added …", "Edited …", "Deleted …", with date and who), each with
**Restore**. Questions to settle:
- Show only admin-made commits, or all commits (including my own hand edits)?
- Restore = revert that one change (may conflict with later changes) vs. restore the whole file to that
  moment. Probably: revert one change, with the same conflict protection as undo.
- Should it live in the core, so it appears on every section page?

### 2. ORCID "what's missing?" check
List works on Valentina's ORCID (`0000-0002-5587-3867`) whose DOI isn't on the site yet, each with "Add"
(opens the Publications form pre-filled via the DOI lookup). **First verify** that ORCID's public API
(`pub.orcid.org/v3.0/…/works`) allows calls from a browser (CORS) without a key.

### 3. Auto-generated CV
A `/cv` page (replacing today's empty `cv.html`) that reads Education, Publications, Presentations,
Teaching, Awards from `index.html` and lays them out as a printable CV with "Download PDF" (print CSS).
Needs readers for Education & Leadership and Awards (see 4). Decide: which sections, order, and whether
the website's "Download CV" button should point to it.

### 4. Smaller sections (quick on top of the core)
- **Design-studio posters** (Research → NWA → `.poster-grid`): image + caption, lightbox already works.
  Needs image upload like News & Media.
- **Journal activities** (Education & Leadership): editorial roles and peer-review journals (simple lists).
- **Academic leadership & knowledge exchange**: same card structure as Education (`.cv-item`).
- **Awards & grants**: rarely changes; items have a variable number of logos (images).
- **Education**: almost never changes; mainly needed for the CV.

### 5. Behind-the-scenes helpers
- **Key expiry reminder:** store the key's expiry date once; warn in the admin two weeks before.
- **Weekly link check:** a GitHub Action that checks all external links (DOIs, LinkedIn, event pages)
  and opens an issue in the repo when one breaks.
- **TU/e calendar 2027-2028:** add the quarter start dates to `TUE_QUARTERS` in `teaching.html` once published.

## Notes for whoever builds the next part

- Start from `/admin/README.md` → "Adding a new section"; `teaching.html` is the simplest example.
- Every new section should pass the same checks as the current ones:
  1. every existing item opens in the form without the "formatting would be lost" warning, and
     can't be saved unchanged;
  2. edit/delete + undo gives back `index.html` byte for byte;
  3. the full flow works against a simulated GitHub (add, edit, delete, undo, conflict, wrong key).
- Small inconsistencies found in the content so far were fixed only with permission (e.g. "In: In",
  missing authors). Keep asking before changing existing wording.

## Suggested first message for next session

> Here's my website (`index.html`, `style.css`) and the `/admin` folder, plus NEXT-SESSION.md.
> Let's build the change history (backlog item 1). First propose how it should work and answer the open
> questions with me; no code yet.
