import { extractLinkedInJob, jobIDFromURL } from "./linkedin.js";
import { renderResult, researchStage } from "./result.js";

const $ = id => document.getElementById(id);
const helperUrl = "http://127.0.0.1:47621";
const status = $("status");
const accountStatus = $("account");
const answer = $("answer");
const research = $("research");
const cancel = $("cancel");
const retry = $("retry");
const signIn = $("sign-in");
const signOut = $("sign-out");

let job;
let selectionKey;
let jobRead;
let latestTabRead = 0;
let readingJob = false;
let run;
let accountTimer;
let accountAction = false;
let accountRevision = 0;
let connected = false;

function setStatus(message, { busy = false, retryable = false } = {}) {
  status.textContent = message;
  status.classList.toggle("researching", busy);
  status.hidden = !message;
  retry.hidden = !retryable;
}

async function request(path, body = {}, signal) {
  let response;
  try {
    response = await fetch(helperUrl + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Start the H1B Checker helper with npm start, then try again.");
  }
  if (response.status === 403) throw new Error("Reload H1B Checker from the project’s extension folder in Chrome.");
  const data = await response.json();
  if (!response.ok) {
    throw Object.assign(new Error(data.error ?? "The H1B Checker helper could not finish this request."), { code: data.code });
  }
  return data;
}

async function refreshAccount() {
  clearTimeout(accountTimer);
  const revision = ++accountRevision;
  let account;
  try {
    account = await request("/account");
  } catch (error) {
    if (revision !== accountRevision) return;
    connected = false;
    accountStatus.textContent = error.message;
    signIn.hidden = signOut.hidden = $("usage").hidden = true;
    accountTimer = setTimeout(refreshAccount, 3000);
    return;
  }
  if (revision !== accountRevision) return;
  connected = account.connected;
  accountStatus.textContent = account.pending
    ? "Finish signing in in the ChatGPT tab."
    : account.error ?? (connected
      ? "Using ChatGPT plan" + (account.email ? " · " + account.email : "")
      : "Connect your ChatGPT plan to research sponsorship.");
  signIn.hidden = connected && !account.pending;
  signIn.disabled = accountAction;
  signIn.textContent = account.pending ? "Restart ChatGPT sign-in" : "Continue with ChatGPT";
  signOut.hidden = $("usage").hidden = !connected;
  signOut.disabled = accountAction;
  accountTimer = setTimeout(refreshAccount, account.pending ? 1000 : 5000);
}

signIn.addEventListener("click", async () => {
  accountAction = true;
  signIn.disabled = true;
  try {
    const { url } = await request("/sign-in");
    if (new URL(url).origin !== "https://auth.openai.com") throw new Error("Unexpected ChatGPT sign-in address.");
    await chrome.tabs.create({ url });
  } catch (error) {
    setStatus(error.message);
  } finally {
    accountAction = false;
    void refreshAccount();
  }
});

signOut.addEventListener("click", async () => {
  accountAction = true;
  signOut.disabled = true;
  stopResearch();
  setStatus("");
  try {
    await request("/sign-out");
  } catch (error) {
    setStatus(error.message);
  } finally {
    accountAction = false;
    void refreshAccount();
  }
});

function stopResearch() {
  run?.abort();
  run = undefined;
  cancel.hidden = true;
  research.disabled = false;
}

function cacheKey(posting) {
  return "h1b-result:" + posting.id;
}

function showCached(posting) {
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey(posting)));
    if (cached && cached.company === posting.company && cached.title === posting.title &&
        Date.now() - cached.at < 24 * 60 * 60 * 1000) {
      renderResult(cached.result);
    }
  } catch { /* Missing or unreadable results can be researched again. */ }
}

async function refreshJob(retryUnreadable = false) {
  const revision = ++latestTabRead;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (revision !== latestTabRead) return;

  const id = jobIDFromURL(tab?.url ?? "");
  const key = id ? tab.id + ":" + tab.url : null;
  if (key === selectionKey && (!retryUnreadable || job || readingJob)) return;
  selectionKey = key;
  const read = Symbol();
  jobRead = read;

  stopResearch();
  job = undefined;
  readingJob = Boolean(id);
  $("job").hidden = research.hidden = answer.hidden = true;
  if (!id) {
    setStatus("Open or select a job on LinkedIn.");
    return;
  }

  setStatus("Reading the LinkedIn job…", { busy: true });
  let candidate;
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractLinkedInJob,
      args: [id],
    });
    candidate = injection?.result;
  } catch {
    if (jobRead !== read) return;
    readingJob = false;
    setStatus("Allow H1B Checker to access LinkedIn, then reload the job page.");
    return;
  }

  if (jobRead !== read) return;
  readingJob = false;
  if (candidate?.id !== id || !candidate.company || !candidate.title || candidate.conflictingMetadata) {
    setStatus("The selected job could not be verified. Open it on its own LinkedIn page and try again.");
    return;
  }

  job = candidate;
  $("company").textContent = job.company;
  $("title").textContent = [job.title, job.location].filter(Boolean).join(" · ");
  $("job").hidden = research.hidden = false;
  setStatus("");
  showCached(job);
}

async function startResearch() {
  if (!job || run) return;
  if (!connected) {
    setStatus("Continue with ChatGPT before starting research.", { retryable: true });
    void refreshAccount();
    return;
  }

  const posting = job;
  const controller = new AbortController();
  const startedAt = Date.now();
  run = controller;
  answer.hidden = true;
  research.disabled = true;
  cancel.hidden = false;
  setStatus(researchStage(0), { busy: true });
  const progress = setInterval(() => {
    if (run === controller) setStatus(researchStage(Date.now() - startedAt), { busy: true });
  }, 1000);

  try {
    const { result } = await request("/research", { job: posting }, controller.signal);
    if (run !== controller) return;
    const normalized = renderResult(result);
    setStatus("");
    try {
      localStorage.setItem(cacheKey(posting), JSON.stringify({
        at: Date.now(), company: posting.company, title: posting.title, result: normalized,
      }));
    } catch { /* The live result is still available if storage is full. */ }
  } catch (error) {
    if (run !== controller) return;
    setStatus(error.message, { retryable: true });
    if (error.code === "signInRequired") void refreshAccount();
  } finally {
    clearInterval(progress);
    if (run === controller) stopResearch();
  }
}

function readActiveJob(retryUnreadable) {
  void refreshJob(retryUnreadable).catch(() => setStatus("Could not read the active Chrome tab."));
}

research.addEventListener("click", startResearch);
retry.addEventListener("click", startResearch);
cancel.addEventListener("click", () => {
  stopResearch();
  setStatus("Research cancelled.");
});
chrome.tabs.onActivated.addListener(() => readActiveJob());
chrome.tabs.onUpdated.addListener((_id, change, tab) => {
  if (tab.active && (change.url || change.status === "complete")) readActiveJob(change.status === "complete");
});

readActiveJob();
void refreshAccount();
