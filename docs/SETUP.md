# Adding the Debate Timer to your website

The timer is a small set of static files. It needs no database, login, API key or server code, and your website can be built with anything.

**See it first:** <https://debate-timer-dialogic.alternativeley.workers.dev> shows the timer in Dialogic Kid Mode.

## Which option should I use?

| Your situation | Use |
|---|---|
| You can add files or folders to the website | Option 1: copy a folder (recommended) |
| You want the timer inside an existing page, with your own header and footer | Option 1, then Option 2 |
| Your website builder doesn't accept file uploads | Option 3: host it separately, then link to it or embed it |

## Option 1: copy a folder

1. [Download the timer as a ZIP file](https://github.com/ewonglh/debate-timer/archive/refs/heads/main.zip) and unzip it. You don't need a GitHub account.
2. Open the `dist` folder and pick one of these:
   - `dist/dialogic`: opens in Dialogic Kid Mode.
   - `dist/public`: opens in the plain theme and follows the visitor's light or dark setting.
3. Copy the whole folder into your website's public files and rename it `debate-timer`. Keep the files inside it together.
4. Publish the website and open `https://your-website/debate-timer/`.

Where the public files live depends on the website:

- **Vite, React, Vue, Next.js or Astro:** the project's `public` folder.
- **WordPress or cPanel hosting:** `public_html`, using the file manager or SFTP.
- **Nginx or Apache:** the site's web root.

Any folder name or depth works, such as `/tools/timer/`, because the files refer to each other with relative links.

**If your home page or a "not found" page appears instead,** link to `https://your-website/debate-timer/index.html`. Single-page websites sometimes send unknown addresses to their own home page.

## Option 2: show it inside an existing page

Do Option 1 first, then paste this where the timer should appear:

```html
<iframe
  src="/debate-timer/index.html"
  title="Debate Timer"
  allow="fullscreen; clipboard-write; screen-wake-lock"
  style="width: 100%; height: 720px; border: 0;"
></iframe>
```

- Keep the `allow` line. The full-screen button, share links and keeping the screen awake depend on it.
- iPhones don't allow full screen for this kind of page, so add an "Open the timer" link beside it.

## Option 3: host it separately

Upload `dist/dialogic` to any static host, such as Cloudflare Pages, Netlify or GitHub Pages, and link to it. You can point a subdomain such as `timer.your-website` at it.

To run it on Cloudflare Workers instead, which also adds security headers and a `/download` address (Node.js 20 or later):

```bash
npm run build
npx wrangler deploy --env dialogic
```

The Worker blocks other websites from embedding the timer unless they are listed. Edit `FRAME_ANCESTORS` in `wrangler.toml` to list the sites you allow, separated by spaces.

Please host your own copy rather than embedding the preview above. The preview may change or go offline.

## Choosing the theme

The themes are `system`, `light`, `dark` and `dialogic-kid`.

- **For everyone:** open `index.html` in the folder you copied and change the `content` value:

  ```html
  <meta name="debate-timer-theme" content="dialogic-kid">
  ```

  Make the same change in `debate-timer.html`, the copy visitors download for offline use.
- **For one link:** add the theme to the address, such as `/debate-timer/?theme=dialogic-kid`. This takes priority over the visitor's saved choice.
- **For themselves:** visitors can pick a theme in **Settings**, under **Appearance & Data**.

## Check it works

1. Open the page on a computer and a phone.
2. Press play, then the bell. You should hear a sound.
3. Try the full-screen button.
4. Open **Settings** and confirm the theme is the one you expect.
5. Refresh the page and check that a changed setting is remembered.

## Good to know

- **Privacy:** the timer has no analytics, cookies or accounts, and doesn't send data anywhere. Settings are saved in the visitor's own browser.
- **Updating:** replace the whole folder with the new version, then repeat any theme change you made.
- **Strict security settings:** if your website sends a Content Security Policy, allow scripts, styles and fonts from your own site (`'self'`), plus inline styles.
- **Fonts:** Montserrat and Roboto are included under the SIL Open Font License. Keep the licence files in the `fonts` folder.
- **Logo:** the timer doesn't include the Dialogic logo. Your page can show it around the timer.
