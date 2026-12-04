import {
  callbackUrl,
  parseRequest,
  publicSitekey,
  webviewMessage,
} from "./protocol.mjs";

const request = parseRequest(location.search, location.hostname);
const webview = request?.transport === "webview";
const supported =
  !webview || typeof window.ReactNativeWebView?.postMessage === "function";
// Keep the random correlation value out of browser history and referrers.
history.replaceState(null, "", location.pathname);
const status = document.getElementById("status");
const retry = document.getElementById("retry");
const cancel = document.getElementById("cancel");
let widget;
let script;
let complete = false;
let timeout;
let generation = 0;
// Identifies the rendered widget, so callbacks of a removed one stay silent.
let instance = 0;
let stall;
// The app reveals a silent page 12 s after `ready`; this fires just before.
const STALL_MS = 9_000;

function post(type, extra) {
  window.ReactNativeWebView.postMessage(
    JSON.stringify(webviewMessage(request, type, extra)),
  );
}
// Diagnostic only: a failed post must never change the check.
function notify(type) {
  try {
    post(type);
  } catch {
    /* The check goes on without it. */
  }
}
function fail(reason, message) {
  if (complete) return;
  clearTimeout(timeout);
  clearTimeout(stall);
  status.textContent = message;
  retry.hidden = !request;
  retry.disabled = false;
  if (webview) post("error", { reason });
}
function finish(token) {
  if (complete) return;
  let result;
  try {
    result = webview
      ? webviewMessage(
          request,
          token === null ? "cancelled" : "token",
          token === null ? {} : { token },
        )
      : callbackUrl(request, token);
  } catch {
    fail("load", "The check could not be completed. Please try again.");
    return;
  }
  complete = true;
  generation += 1;
  clearTimeout(timeout);
  clearTimeout(stall);
  retry.hidden = true;
  status.textContent =
    token === null
      ? "Returning to Hemû…"
      : "Check complete. Returning to Hemû…";
  if (webview) {
    window.ReactNativeWebView.postMessage(JSON.stringify(result));
    // Dispatch once before removing the widget; removal may invoke callbacks.
    if (widget !== undefined) window.turnstile?.remove(widget);
    widget = undefined;
    cancel.hidden = true;
    return;
  }
  // Disable the widget before redirect so expired/error callbacks cannot send
  // another token. The one-use token lives only in this app callback fragment.
  if (widget !== undefined) window.turnstile?.remove(widget);
  widget = undefined;
  cancel.hidden = false;
  cancel.textContent = "Open Hemû";
  const openApp = () => {
    try {
      location.replace(result);
    } catch {
      status.textContent =
        "Your check is complete. Tap Open Hemû to return to the app.";
    }
  };
  cancel.onclick = openApp;
  openApp();
}
async function start() {
  if (!request || !supported || complete) return;
  const attempt = ++generation;
  const current = () => attempt === generation && !complete;
  retry.disabled = true;
  retry.hidden = true;
  status.textContent = "Preparing your check…";
  if (widget !== undefined) {
    window.turnstile?.remove(widget);
    widget = undefined;
  }
  script?.remove();
  clearTimeout(timeout);
  clearTimeout(stall);
  timeout = setTimeout(() => {
    if (current())
      fail(
        "timeout",
        "The security check is taking too long. Check your connection and try again.",
      );
  }, 30_000);
  let sitekey;
  let configErrorReason = "load";
  try {
    const response = await fetch("/auth/captcha/sitekeys.json", {
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
    });
    if (!current()) return;
    if (!response.ok) throw new Error("Unavailable configuration");
    configErrorReason = "config";
    const config = await response.json();
    if (!current()) return;
    sitekey = publicSitekey(config, request.environment);
    if (!sitekey) {
      if (!webview) {
        clearTimeout(timeout);
        status.textContent =
          "Sign-in verification is temporarily unavailable. Please return to Hemû and try later.";
        return;
      }
      throw new Error("Invalid configuration");
    }
  } catch {
    if (current())
      fail(
        configErrorReason,
        webview
          ? "Sign-in verification is temporarily unavailable. Check your connection and try again."
          : "The security check is unavailable. Check your connection and try again.",
      );
    return;
  }
  const renderWidget = (appearance) => {
    const mine = ++instance;
    const live = () => current() && mine === instance;
    return window.turnstile.render("#challenge", {
      sitekey,
      theme: "light",
      size: "flexible",
      action: "mobile-auth",
      "response-field": false,
      ...(webview
        ? {
            appearance,
            "before-interactive-callback": () => {
              if (live()) {
                clearTimeout(timeout);
                clearTimeout(stall);
                post("interactive");
              }
            },
            "after-interactive-callback": () => {
              if (live()) post("interactive-done");
            },
          }
        : {}),
      callback: (token) => {
        if (!live()) return;
        if (token === null)
          fail("load", "The check could not be completed. Please try again.");
        else finish(token);
      },
      "error-callback": () => {
        if (live())
          fail(
            "load",
            "The check could not load. Check your connection and try again.",
          );
        return true;
      },
      "expired-callback": () => {
        if (live()) fail("expired", "The check expired. Please try again.");
      },
      "timeout-callback": () => {
        if (live()) fail("timeout", "The check timed out. Please try again.");
      },
      "unsupported-callback": () => {
        if (live())
          fail("unsupported", "This browser cannot run the security check.");
      },
    });
  };
  // Once per start: a silent invisible check is drawn again as a visible one.
  // No message is posted, so the app's own silence clock is unaffected.
  const showWidget = () => {
    if (!current()) return;
    try {
      instance += 1;
      if (widget !== undefined) window.turnstile.remove(widget);
      widget = undefined;
      status.textContent =
        "Still checking. If Cloudflare shows a box below, tap it.";
      retry.hidden = false;
      widget = renderWidget("always");
    } catch {
      if (current())
        fail(
          "load",
          "The check could not load. Check your connection and try again.",
        );
    }
  };
  const render = () => {
    if (!current()) return;
    try {
      // A hidden WebView must also time out if the rendered iframe stalls.
      if (!webview) clearTimeout(timeout);
      status.textContent = webview
        ? "Checking… this usually takes a few seconds."
        : "The security check is running. Confirm if Cloudflare asks you to.";
      widget = renderWidget("interaction-only");
      retry.disabled = false;
      // The script has loaded and the widget is rendered; the app uses this to tell a stalled page from a slow one.
      if (webview && current()) {
        stall = setTimeout(showWidget, STALL_MS);
        notify("ready");
      }
    } catch {
      if (current())
        fail(
          "load",
          "The check could not load. Check your connection and try again.",
        );
    }
  };
  if (window.turnstile) render();
  else {
    script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = render;
    script.onerror = () => {
      if (current())
        fail(
          "load",
          "The check could not load. Check your connection and try again.",
        );
    };
    document.head.append(script);
  }
}
retry.addEventListener("click", start);
if (request && supported) {
  cancel.hidden = false;
  cancel.onclick = () => finish(null);
  start();
} else {
  status.textContent =
    "Open this security check from the Hemû app. You can close this page and return to sign-in.";
}
// No analytics, account information, persistent token storage or Auth API call.
