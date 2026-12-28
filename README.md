# Little Lantern

A small, mobile-friendly Mandarin reader for complete beginners. Read an original
short story, tap a word for inline meaning, sentence translation and character
details without leaving the story, and optionally show pinyin in both the
story and sentence notes. Use the page controls to move through the story;
your saved line determines which page opens when you return.

## Run locally

Serve this directory with any static web server, for example:

```sh
python -m http.server 8000
```

Open `http://localhost:8000/`. A server is required because the reader uses
JavaScript modules. Run the content and persistence checks with `node --test`.

## Deploy

The GitHub Actions workflow deploys the repository's static files to GitHub
Pages on pushes to `main`. In the repository's **Settings → Pages**, select
**GitHub Actions** as the build and deployment source. Asset paths are relative,
so the site also works under a repository path such as `/lan-e-reader/`.

## Content and storage

`content/mandarin.js` contains the original story and its curated English
translations, word boundaries, contextual pinyin and character explanations.
No external dictionary data is included. The content model identifies the
language and keeps per-word annotations separate from the reader UI so other
languages can be added later; the current interface supports Mandarin only.

Reading position and the pinyin preference are stored in the browser's
`localStorage` on the current device and browser. Private browsing or blocked
storage may prevent them from persisting. The site needs a network connection;
it does not provide offline support or cross-device sync.
