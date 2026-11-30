chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "open-h1b-checker" || sender.frameId !== 0 || !Number.isInteger(sender.tab?.windowId)) {
    return;
  }
  if (!/^https:\/\/www\.linkedin\.com\/jobs(?:\/|[?#]|$)/.test(sender.url ?? "")) return;

  // Open immediately so Chrome can associate the request with the button click.
  chrome.sidePanel.open({ windowId: sender.tab.windowId }).then(
    () => sendResponse({ opened: true }),
    () => sendResponse({ opened: false }),
  );
  return true;
});
