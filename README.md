# Patreon Theater

Watch a video and follow the discussion beside it. Theater widens the player and puts comments in a resizable column. Cinema hides the column. Standard puts everything back.

[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/patreon-theater/jikfekglhehljnhbblccebbefkcnkcck)

![Theater mode on a fictional post](docs/theater.png)

Press **Alt + Shift + T** to switch layouts. Drag the divider or focus it and use the arrow keys. **Escape** returns to Standard when you’re outside the editor.

## Why keep the original player?

Replacing a video element risks interrupting playback. Rebuilding a comment editor can lose a half-written reply. The extension changes the layout around the existing elements. The [adapter](src/adapter.js) identifies the player and comment thread, and the [tests](tests/extension.test.mjs) check that the same video and draft survive a round trip.

## Local development

Use Node 22 or newer and the `zip` command.

```sh
npm ci
npm run check
npm run preview
```

Open [the fixture](http://127.0.0.1:4317/posts/demo-1) to try the built extension on a fictional post. To test on the site, open Chrome’s extensions page, enable developer mode and load `dist/` as an unpacked extension. Disable the store copy first.

The only stored preferences are layout and panel width. [Privacy details](PRIVACY.md)

Independent project with no affiliation to Patreon.
