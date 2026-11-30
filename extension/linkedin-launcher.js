(() => {
  const launcher = document.createElement("div");
  const shadow = launcher.attachShadow({ mode: "closed" });
  const styles = new CSSStyleSheet();
  styles.replaceSync(`
    :host {
      all: initial;
      display: block;
      position: fixed;
      right: 0;
      top: clamp(84px, 24vh, 220px);
      z-index: 1000;
    }

    button {
      display: grid;
      place-items: center;
      box-sizing: border-box;
      min-width: 48px;
      min-height: 44px;
      padding: 0 8px;
      border: 1px solid #17498e;
      border-right: 0;
      border-radius: 10px 0 0 10px;
      background: #143b70;
      color: #fff;
      box-shadow: 0 2px 8px #10294b40;
      font: 700 13px system-ui, sans-serif;
      cursor: pointer;
    }

    button:hover { background: #1b5199; }
    button:focus-visible { outline: 2px solid #fff; outline-offset: -5px; }
  `);
  shadow.adoptedStyleSheets = [styles];

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Check for H‑1B";
  button.setAttribute("aria-label", "Open H1B Checker");
  button.title = "Open H1B Checker";
  button.addEventListener("click", event => {
    if (!event.isTrusted) return;
    chrome.runtime.sendMessage({ type: "open-h1b-checker" }).then(result => {
      if (result?.opened) return;
      button.title = "Use the H1B Checker toolbar icon if the panel does not open";
    }).catch(() => {
      button.title = "Refresh this LinkedIn tab to reconnect H1B Checker";
    });
  });
  shadow.append(button);

  function updateLauncher() {
    const onJobsPage = location.pathname === "/jobs" || location.pathname.startsWith("/jobs/");
    if (onJobsPage && !launcher.isConnected) document.documentElement.append(launcher);
    if (!onJobsPage && launcher.isConnected) launcher.remove();
  }

  // LinkedIn can enter or leave Jobs without reloading the page.
  navigation.addEventListener("currententrychange", updateLauncher);
  updateLauncher();
})();
