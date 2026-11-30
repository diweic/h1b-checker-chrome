# H1B Checker for Chrome

H1B Checker researches whether the employer on a LinkedIn job listing sponsors H-1B workers. It uses your ChatGPT subscription to show a **Yes**, **No**, or **Unsure** result, recent filing counts when available, and links to the evidence. A company's past filings don't guarantee sponsorship for a specific job.

## Choose how to set up

| Where you're starting                                                       | How to proceed                                                                                                                                                                                              |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **On your own**                                                       | Follow [Run on your computer](#run-on-your-computer).                                                                                                                                                        |
| **With a AI chatbot** such as ChatGPT, Claude, or Gemini              | Copy-Paste the [setup prompt](#setup-prompt-for-an-ai-assistant) to your AI                                                                                                                                 |
| **With a coding agent** in an desktop app, code  editor, or terminal | Copy-Paste the [setup prompt](#setup-prompt-for-an-ai-assistant) to your AI. <br />A local agent can handle steps it has access to. <br />A cloud agent can guide you through the steps on your computer. |

## Setup prompt for an AI assistant

Copy this into a chatbot or coding agent:

```text
Help me install H1B Checker on my computer: https://github.com/diweic/h1b-checker-chrome

Read “Run on your computer” in the README and use it as the setup checklist. If you can't see it, ask me to paste that section. Assume I've never used a terminal or installed a Chrome extension. Ask what operating system I use and whether I've already downloaded the project if you don't know.

If you can work on my computer, take the steps you can and guide me through the rest. If you're in a chatbot or working remotely, walk me through the steps on my computer. Give me one instruction at a time. Tell me what app to open, exactly what to click or paste, and what I should see. Wait for me to confirm before moving on, and help me fix any errors as they come up.

I want to finish with H1B Checker open on a LinkedIn job and one real sponsorship result. I'll sign in myself with Continue with ChatGPT. Use my existing ChatGPT subscription and the local helper.
```

## Run on your computer

You'll need desktop Chrome, Node.js 22 or newer, and a ChatGPT account eligible for [ChatGPT plan usage in apps](https://developers.openai.com/siwc/quickstart).

1. **Download H1B Checker.** On GitHub, choose **Code → Download ZIP** and unzip it. If you already have a copy, open that folder.
2. **Start the helper.** Open a terminal in the project folder and run `npm start`. Wait for **H1B Checker helper ready** and leave the terminal open.
3. **Load the extension.** In Chrome, type `chrome://extensions` into the address bar. Turn on **Developer mode**, choose **Load unpacked**, and select the `extension` folder inside H1B Checker.
4. **Research a job.** Open a LinkedIn listing and click **Check for H‑1B** on the right edge of the page. Choose **Continue with ChatGPT**, return to the side panel, and click **Research sponsorship**.

If the button is missing on a tab that was already open, refresh LinkedIn. If you close the helper, run `npm start` and sign in again.

## What is shared

For each research request, H1B Checker sends the company name, job title, and location to OpenAI. Chrome can reuse a recent result for up to 24 hours. The helper runs on your computer and uses your ChatGPT plan without an API key.
