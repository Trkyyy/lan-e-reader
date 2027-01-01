# 中阅 / Middle reader

A small, mobile-friendly Mandarin and Irish reader for complete beginners.
Choose a language, browse its story shelf and open a book, tapping words for
meanings and sentence translations in a bottom sheet. Mandarin also offers character details
and optional pinyin in the story and sentence notes. Use the page controls to
move through a story. A book's details offer a choice to resume its saved
position or start again; close the reader to return to those details and then
back to the shelf.
Save a word from its Word tab or a Chinese character from its Characters tab.
Open **Saved** in the top bar to review the saved
meaning, sentence and draft status, remove an item, or return to its source line. The selected
language filters the list; the top-bar count covers all languages. Saving the same word or character again keeps its
original context until it is removed.

## Run locally

Serve this directory with any static web server, for example:

```sh
python -m http.server 8000
```

Open `http://localhost:8000/`. A server is required to load the catalog and
books. Run `npm run validate` to validate all book versions and `npm test` for
the reader and library checks.

The unlinked `/storydetails/` page exports catalog stories as plain text in
the target language, English, or both. It is publicly accessible and provides
no authentication or privacy; on GitHub Pages use
`/lan-e-reader/storydetails/`.

## Deploy

GitHub Pages can publish the repository's static files from a branch root.
Select the publishing branch in **Settings → Pages** and run `npm run validate`
and `npm test` before publishing updates. Asset and book URLs are relative, so
the site also works under `/lan-e-reader/`.
When a reader update depends on changed core behavior, advance the version
queries on the `app.js` script in `index.html` and its `core.js` import so
returning browsers load the updated modules.

## Content and storage

`content/catalog.v1.json` is the versioned public catalog. Each entry points to
one active file under `content/books/<book-id>/v<version>.json`. The browser
loads and validates the catalog, then fetches only the selected book; network,
JSON and validation errors are shown in the reader.

Each book stores its language, title, source and linguistic review
status alongside lines with stable IDs, translations and word annotations.
Reader lines represent one sentence each; chapter titles are marked as
headings, and ending sentences appear as ordinary story lines. The first
sentence from each source passage keeps that passage's
stable ID so saved reading positions continue to resolve.
The Mandarin books also contain contextual pinyin and character explanations.
Irish words have explicit spacing and no pronunciation guide. The Chinese
stories were supplied by the user. Their English translations,
word segmentation, word meanings, pinyin
and character notes are labeled unreviewed drafts; requested A1 levels are not
validated. No external dictionary data is included.

To publish a revision, add a new versioned book file and update its catalog
entry. Preserve existing book and line IDs so saved positions continue to work;
when removing a line, map its old ID to an existing line in the new book's
`lineIdAliases` so saved positions can migrate. Keep historical versions as
separate files. The `content/books/raw` directory is for unmodified
input files and is not included in the published-book validation.
`npm run validate` checks the catalog and every versioned book file, including
historical versions, but cannot establish linguistic accuracy.

### Import a book

Put a reader-format `book.json` and its single-entry `catalog.json` in a source
directory, then run:

```powershell
node scripts\import-book.js path\to\source
```

For an invalid or unwanted source ID, explicitly choose an ASCII slug:

```powershell
node scripts\import-book.js path\to\source --id my-story
```

Run `node scripts\import-book.js --help` for usage. The importer supports `ga`
and `zh-Hans`, checks metadata, annotations and collisions, and adds a new
book and catalog entry without modifying the source. It does not repair
spacing, punctuation or annotations: correct invalid input before retrying.
Existing books and IDs cannot be replaced by this command. Review and level
labels are retained as supplied; structural validation does not establish
linguistic accuracy or proficiency.

Do not edit the catalog while an import is running. An interrupted process can
leave a `content/.import-book.lock` or temporary files; inspect the catalog and
book directory before removing them or retrying.

### Cover artwork

Covers are 600×900 JPEGs in `assets/covers/`, mapped by `englishTitle` in
`src/covers.js` so language editions share them. To add one, save the image
there and add its title to the map. Stories without artwork, or whose image
fails to load, show a coloured title placeholder.

The last-read story, each story's reading position, saved words and characters,
and the Mandarin pinyin preference are stored in the browser's `localStorage` on the current device
and browser. Private browsing or blocked storage may prevent them from
persisting. The site needs a network connection; it does not provide offline
support or cross-device sync.

## To do

- Add pronunciation playback to word notes.
