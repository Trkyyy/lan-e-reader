import { initStoryDetails } from '../src/storydetails.js';

initStoryDetails({
  document,
  catalogUrl: new URL('../content/catalog.v1.json', import.meta.url),
  fetcher: fetch,
  clipboard: navigator.clipboard
});
