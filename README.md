# Little Lantern

A small, mobile-friendly Mandarin and Irish reader for complete beginners.
Choose a language and read an original short story, tapping words for inline
meanings and sentence translations. Mandarin also offers character details
and optional pinyin in the story and sentence notes. Use the page controls to
move through a story; your saved line determines which page opens when you return.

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

`content/mandarin.js` and `content/irish.js` contain original stories with
curated English translations and word boundaries. The Mandarin story also
includes contextual pinyin and character explanations. No external dictionary
data or Irish pronunciation guide is included. Independent linguistic review
of the stories and annotations is still needed.

The selected language, each story's reading position and the Mandarin pinyin
preference are stored in the browser's `localStorage` on the current device
and browser. Private browsing or blocked storage may prevent them from
persisting. The site needs a network connection; it does not provide offline
support or cross-device sync.
