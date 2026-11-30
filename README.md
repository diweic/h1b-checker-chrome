# H1B Checker for Chrome

H1B Checker reads the LinkedIn job you select and researches its employer's US H-1B sponsorship using your ChatGPT plan. The Chrome side panel shows a Yes, No, or Unsure result, filing counts when available, and links to the evidence.

## Run on your computer

1. Install Node.js 22 or newer. In this project folder, run `npm start` and leave the terminal open.
2. In desktop Chrome, open `chrome://extensions`. Turn on **Developer mode**, select **Load unpacked**, and pick this project's `extension` folder. Pin **H1B Checker** from Chrome's Extensions menu if you want it on the toolbar.
3. Open a LinkedIn job and click the blue **H‑1B** button on the right edge of the page or the H1B Checker toolbar icon. In the side panel, choose **Continue with ChatGPT**, grant plan usage with an eligible ChatGPT account, and return to the panel.
4. Confirm the company and title, then click **Research sponsorship**. Open the evidence links and check that the result describes the right employer.

Click **Reload** on the extension card after changing files, then refresh the LinkedIn tab to load the page button. If you close the helper, restart it with `npm start` and sign in again. The helper keeps OpenAI tokens in memory and saves only the host and registration identifiers in the ignored `.local/` folder. Recent research results are cached in Chrome for 24 hours.

Live research uses the documented local [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source/sign-in) flow and depends on the selected account's model and web-search availability. The helper listens only on this computer. Chrome and the helper send the company, job title, and location to OpenAI for research. The project uses no API key.

## Set up with ChatGPT

Open a regular ChatGPT chat. Paste the repository link and ask, “Can you walk me through installing this from scratch?” Or copy the full prompt below for more detailed guidance.

```text
Help me install H1B Checker from https://github.com/diweic/h1b-checker-chrome. I've never installed a Chrome extension from a folder or used a terminal.

Read the README at that link. If you can't open it, ask me to paste the “Run on your computer” section. First ask whether I'm on Mac, Windows, or Linux. Then guide me through one step at a time. Tell me exactly what app to open, what to click or paste, and what I should see. Wait for me to confirm each step. I'll do the steps on my computer.

1. Show me how to download the project from GitHub using Code → Download ZIP and unzip it. Help me check for Node.js 22 or newer and install it from the official Node.js website if needed.
2. Show me how to open a terminal in the unzipped project folder. Help me find its actual location if needed. Tell me where to paste npm start, what message confirms it worked, and which window to leave open.
3. Walk me through opening chrome://extensions in desktop Chrome, turning on Developer mode, and clicking Load unpacked. Help me select the extension folder inside the unzipped project. Wait for me to confirm H1B Checker appears.
4. Help me open a LinkedIn job, find Check for H‑1B, and choose Continue with ChatGPT. I'll sign in myself. Have me confirm the job details, click Research sponsorship, and open an evidence link to check that it works.

I want to use my existing ChatGPT subscription. I won't use an API key or set up a cloud account. If something goes wrong, help me fix that step before moving on.
```

## Manual check

- Open two different LinkedIn listings with the panel open. Confirm the panel follows the selected job.
- Complete one real search and open its evidence links. Check that filing counts, when available, identify the year and what was counted.
- Start another check, cancel it, and click **Research sponsorship** to run it again. Reopen the panel to check that a recent result is restored.

Run automated checks with `npm test`.

## Hosted release

The Worker lives in `worker/`. With Wrangler installed, run `npm run worker:dev` and visit `http://127.0.0.1:8787/health` to check it locally. The preview needs no Cloudflare account, database, or secrets. The extension still uses `npm start` for live research.

Hosted research requires [OpenAI approval for hosted ChatGPT plan usage](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt#usage-policy-and-terms). The Worker reports this as pending and does not accept sign-ins or run research yet. OpenAI’s hosted guidance links to an interest form labeled for commercial partners. As an independent developer, ask [OpenAI Support](https://help.openai.com/en/articles/6614161-how-can-i-contact-support) whether that form is also the right route for a free, open-source extension with a hosted backend.

The maintainer handles Cloudflare sign-in, resource creation, secrets, and deployment in their own account once hosted access is available.
