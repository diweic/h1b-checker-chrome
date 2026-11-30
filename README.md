# H1B Checker for Chrome

H1B Checker reads the LinkedIn job you select and researches its employer's US H-1B sponsorship using your ChatGPT plan. The Chrome side panel shows a Yes, No, or Unsure result, filing counts when available, and links to the evidence.

## Run on your computer

1. Install Node.js 22 or newer. In this project folder, run `npm start` and leave the terminal open.
2. In desktop Chrome, open `chrome://extensions`. Turn on **Developer mode**, select **Load unpacked**, and pick this project's `extension` folder. Pin **H1B Checker** from Chrome's Extensions menu if you want it on the toolbar.
3. Open a LinkedIn job and click the blue **H‑1B** button on the right edge of the page or the H1B Checker toolbar icon. In the side panel, choose **Continue with ChatGPT**, grant plan usage with an eligible ChatGPT account, and return to the panel.
4. Confirm the company and title, then click **Research sponsorship**. Open the evidence links and check that the result describes the right employer.

Click **Reload** on the extension card after changing files, then refresh the LinkedIn tab to load the page button. If you close the helper, restart it with `npm start` and sign in again. The helper keeps OpenAI tokens in memory and saves only the host and registration identifiers in the ignored `.local/` folder. Recent research results are cached in Chrome for 24 hours.

Live research uses the documented local [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source/sign-in) flow and depends on the selected account's model and web-search availability. The helper listens only on this computer. Chrome and the helper send the company, job title, and location to OpenAI for research. The project uses no API key.

## Choose how to set up

| Where you're starting | What to do |
| --- | --- |
| **A chatbot** such as ChatGPT, Claude, or Gemini | Paste the prompt below. It can guide you through setup on your own computer. |
| **A coding agent on your computer** such as Codex or an assistant in your editor or terminal | Paste the same prompt. It can do the steps it has access to and guide you through the rest. |
| **An agent working in the cloud** | Paste the same prompt. It can inspect the project remotely and guide you through installing it on your computer. |
| **GitHub or a copy you already downloaded** | Follow [Run on your computer](#run-on-your-computer), or paste the prompt below into any assistant for help. |

### Copy-paste setup prompt

```text
Help me install H1B Checker on my computer: https://github.com/diweic/h1b-checker-chrome

Assume I'm new to terminals and Chrome extensions. Use this project's README. If you can't open the link or read my local copy, ask me to paste the “Run on your computer” section.

Figure out what you can do in this session. If you can work on my computer, use my existing project folder if I have one. Otherwise get a fresh copy. Do the local steps you can with my permission. If you're a chatbot, have limited tools, or are working in the cloud, guide me through any steps I need to do on my own computer. Ask what operating system I use and what I've already done if you don't know. Pick up from there.

For any step I need to do myself, give me one instruction at a time. Name the app, say exactly where to click or paste, describe what I should see, and wait for my confirmation. If I need to run a command, give me the exact command and say where to paste it.

Here's where I want to end up:
1. I have the project on my computer and Node.js 22 or newer. If I don't have the project yet, show me how to get it, including the Download ZIP option. If I need Node.js, help me get it from its official website.
2. The helper is running on my computer with npm start. Explain that this small program lets the extension do research, tell me how to recognize that it's ready, and tell me which terminal window to leave open.
3. H1B Checker appears in desktop Chrome. Guide me through chrome://extensions → Developer mode → Load unpacked. Help me find and select the extension folder inside my copy of the project.
4. I can open a LinkedIn job, click Check for H‑1B, and choose Continue with ChatGPT to sign in myself. Have me confirm the company and job title, click Research sponsorship, and open one evidence link from the result.

Use my existing ChatGPT subscription. Keep the setup on my own computer. Don't ask me for an API key, deploy anything, or change the project files. If something gets stuck, help me fix that step before moving on.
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
