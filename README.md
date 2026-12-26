# Launchbase

Paste a link to your app, plugin or tool. Launchbase reads the real product, designs a website around it with AI, makes a short how-it-works video, publishes the site and shows who visits and what they click.

It is free and runs on your own computer with your own accounts. There are no API keys: the AI is your own paid Claude or ChatGPT plan.

## Start

You need [Node.js](https://nodejs.org) 22 or newer, Google Chrome, and [Claude Code](https://code.claude.com/docs) or [Codex](https://github.com/openai/codex) signed in with your own plan. Videos also need `ffmpeg`.

```bash
git clone https://github.com/suryanshuverma0/launchbase.git
cd launchbase
npm install
npm start
```

Open http://127.0.0.1:4173. On Linux, `./launchbase.sh` opens it in its own window. Launchbase has been tested on Linux only. On Windows, use WSL.

## Make a website

1. Select **New website** and enter a Google Play link, GitHub link, website address or product folder such as `~/Code/my-plugin`.
2. Select **Read this product**. It collects the description, facts, icon and pictures. From a folder it reads only README.md, package.json, plugin.json and pictures.
3. Select **Generate website**, then keep chatting to change it. **Undo** goes back.
4. Select **Make a how-it-works video** for a silent, captioned demo.
5. Select **Publish**. The first time, sign in to your free Cloudflare account with `npx wrangler login`. Each website gets its own new address, and an existing website is never replaced.

Contact, newsletter and sign-in sections work on your computer only. Hide them before you publish.

## See your visitors

Building and publishing work without this step. For visitor reports, create your own online dashboard with a free [Supabase](https://supabase.com) project and your Cloudflare account:

```bash
npm run setup
```

It asks for the Supabase project URL and publishable key, gives you one SQL file to run in Supabase, and puts a password-protected dashboard online. Restart Launchbase afterwards. Websites you publish from then on are tracked automatically.

To track a website you made elsewhere, add it in the online dashboard and put the line from **Settings** in its pages. You can only track websites you control.

- **Overview** shows visits and clicks on your main button: Google Play, App Store, GitHub, a browser or editor store, npm, PyPI or a download. For any other link, add `data-cta`.
- **Journeys** shows each visit step by step.
- Add `data-goal="Start trial"` to count another action, or send a `launchbase:goal` event with a short text.

Visitors are asked first. Only people who select **Allow** are recorded, with an anonymous browser ID and never a name. A click is not an install, and counts come from the browser, so they can be faked.

## Your data

Drafts and videos stay in `.data` on your computer. Product details and pictures go to the AI you choose. Visits go to your own Supabase project. Keep `.data`, `.env.launchbase` and the `.worker-secrets*` files private. Git ignores them.

Google Analytics, Search Console and Play Console reports are optional. Set `GOOGLE_SERVICE_ACCOUNT` and `PLAY_REPORT_BUCKET` as Worker secrets. Password reset emails need the address you give during setup, and your dashboard address as the Site URL in Supabase Auth.

## Limits

- One owner per installation. There are no shared accounts.
- Gemini has not been tested with a real account.
- Reports load every event for the chosen period, so very busy websites will be slow.

## Develop

`npm test` runs the checks and `node editor-test.mjs` clicks through the editor after `npm run build`. Update a dashboard that is already online with `npx wrangler deploy --keep-vars`.

[MIT license](LICENSE)
