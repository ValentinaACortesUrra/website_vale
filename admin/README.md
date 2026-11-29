# Website admin (`/admin`)

A browser-only tool for updating parts of the website without touching code. It runs on GitHub Pages
like the rest of the site and saves changes straight to this repository through the GitHub API.

## Files

| File | What it is |
|---|---|
| `admin-core.js` | Shared core used by every admin page: lock screen and access key, English/Spanish interface, reading and saving `index.html` (one commit per change), the lists between markers, add / edit / delete / undo, previews, "where it goes", the result box and live check, drafts. |
| `admin.css` | Shared admin styles (loaded after the site's own `../style.css`, so previews look exactly like the site). |
| `index.html` | **News & Media** section (with image upload). |
| `publications.html` | **Publications & presentations**: journal articles, books, chapters, conference papers, presentations. A conference paper and its presentation are linked (`data-pair`) and saved together. DOI auto-fill via Crossref. |
| `teaching.html` | **Teaching**: courses, guest lectures, supervision. TU/e quarter helper, automatic "upcoming" labels. |
| `awards.html` | **Awards & grants**: one list (Grants & Fellowships). Each item can have several logo lines ("Awarded by …", "Used at …", or own text); a logo is picked from the ones already on the site or uploaded (resized to max. 192 px, saved as PNG in `assets/logos/`). Logos are never deleted automatically, because they are shared. |
| `leadership.html` | **Education & leadership** (the site's whole Education & Leadership page): education (degrees and positions; a thesis title is shown in quotes and italics, an optional link on its own line), editorial roles, peer-review journals, and academic leadership & knowledge exchange. Journals have no date: new ones go at the bottom, edits keep their place. |
| `cv.html` | **CV** (admin only; the public `../cv.html` is left as is): builds a printable A4 CV from the lists in `index.html` (the same markers). Sections can be switched off and reordered, single items left out, and any text corrected right in the CV; these choices and text changes are kept in the browser (`localStorage`) and never change the website. "Download PDF" uses the browser's print dialog (Save as PDF), so the text in the PDF stays selectable and links keep working. Uses `Admin.startTool` (lock screen + section switch, without the add/edit/delete parts). |

## How it works

- **Markers.** Every managed list in `../index.html` sits between two comments, for example
  `<!-- MEDIA-CARDS:START … -->` and `<!-- MEDIA-CARDS:END -->`. The tool only ever changes what's
  between markers. Current markers: `MEDIA-CARDS`, `PUB-ARTICLES`, `PUB-BOOKS`, `PUB-PAPERS`,
  `PRESENTATIONS`, `TEACH-COURSES`, `TEACH-GUEST`, `TEACH-SUPERVISION`, `AWARDS`, `EDUCATION`, `JOURNAL-EDITORIAL`, `JOURNAL-REVIEWER`, `LEADERSHIP`. Don't remove or rename them.
- **Order.** Newest first, by a sort key per list: News & Media uses `datePublished`, Publications the
  year in `.card-year`, Teaching the hidden `data-start="YYYY-MM-DD"` on each card, Awards the `content` of `.award-year` (`YYYY` or `YYYY-MM`, the year it was awarded or started), Education and Leadership the hidden `data-start` (approximate, 1 January, where only the year is known). The two journal lists have no sort key: new items go at the bottom. A new item goes
  above the first item with the same or an older key; an edited item keeps its place unless its key changes.
- **One change = one commit.** Index.html and any image are saved together. The branch is only moved
  at the very last step, so a failed save never leaves the site half-changed. If someone else pushed in
  the meantime, the tool retries on top of their change (it never overwrites it).
- **Undo** puts back exactly what was there (byte for byte), including images. Older changes can be
  undone with git (`git revert <commit>`), or from GitHub's history.
- **Date labels on the site** (script at the bottom of `../index.html`):
  - `<span class="upcoming-label" data-upcoming-until="YYYY-MM-DD">…</span>` is removed from that date on.
  - `<el data-switch-on="YYYY-MM-DD" data-switch-text="Presented at:">To be presented at:</el>` switches text on that date.
  - News & Media cards dated today or later get "Upcoming · " automatically.

## The access key

A fine-grained GitHub personal access token on the `ValentinaACortesUrra` account:
Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.

- Repository access: **Only select repositories → `website_vale`**
- Permissions: **Repository permissions → Contents: Read and write** (nothing else)
- Expiration: max. 1 year. Put a reminder in your calendar a week before it expires.

The key is never stored in the code. It's kept in the browser only (for the session, or permanently if
"Remember the key on this computer" is ticked), and it's only ever sent to `api.github.com`.

## Adding a new section

1. In `../index.html`, put `<!-- NAME:START … -->` / `<!-- NAME:END -->` around the list, and make sure every
   item has a sort key (add `data-start="YYYY-MM-DD"` if the visible date isn't machine-readable).
2. Copy `teaching.html` (the simplest section) and adapt:
   - the `<form id="itemForm">`: a `.type-choice` with radio `name="type"`, and fields with `data-types="…"`;
   - `lists` (marker, label, sortKey), `fields`, and the English/Spanish texts in `i18n`;
   - `buildItems(d)` (form data → card HTML, exactly like the existing cards) and a parser for `loadForEdit` / `itemInfo`;
   - `validate(d)`, `makeAddOp`, `makeEditOp`.
3. Add the page to `SECTIONS` at the top of `admin-core.js` (that's the section switch).
4. Test before going live: every existing item should open in the form **without** the "formatting would
   be lost" warning, and saving it unchanged should not be possible ("No unsaved changes").

## Yearly maintenance

- **TU/e quarters** (Teaching): add next year's quarter start dates to `TUE_QUARTERS` in `teaching.html`
  once the TU/e academic calendar is published.
- **Access key**: renew before it expires (see above).
