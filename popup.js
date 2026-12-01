"use strict";

if (typeof browser === "undefined") {
  // `browser` is not defined in Chrome, but Manifest V3 extensions in Chrome
  // also support promises in the `chrome` namespace, like Firefox.
  globalThis.browser = chrome;
}

const HOST_PERMISSION = {
  origins: ["<all_urls>"],
};
const MAIN_RULESET_ID = "ruleset";
const WILDCARD_RULESET_ID = "wildcard-ai";

const checkboxBlockAi = document.getElementById("checkbox_block_ai");
const checkboxWildcardAi = document.getElementById("checkbox_wildcard_ai");
const permissionBanner = document.getElementById("permission_banner");
const grantPermissionBtn = document.getElementById("grant_permission_btn");
const statusMessage = document.getElementById("status_message");

let hasHostPermission = null;
let isBusy = false;

function setStatus(message, isError = false) {
  if (!message) {
    statusMessage.textContent = "";
    statusMessage.hidden = true;
    statusMessage.classList.remove("is-error");
    return;
  }
  statusMessage.textContent = message;
  statusMessage.hidden = false;
  statusMessage.classList.toggle("is-error", isError);
}

function setRowDisabled(checkbox, disabled, visuallyDisabled) {
  checkbox.disabled = disabled;
  const row = checkbox.closest(".setting-row");
  if (row) {
    row.classList.toggle("is-disabled", visuallyDisabled);
  }
}

function syncUI() {
  const permissionGranted = hasHostPermission === true;
  const mainEnabled = checkboxBlockAi.checked;
  const wildcardLocked = !permissionGranted || (!mainEnabled && !checkboxWildcardAi.checked);

  permissionBanner.hidden = hasHostPermission !== false;
  grantPermissionBtn.disabled = isBusy;

  setRowDisabled(checkboxBlockAi, isBusy || !permissionGranted, !permissionGranted);
  setRowDisabled(checkboxWildcardAi, isBusy || wildcardLocked, wildcardLocked);
}

async function loadState() {
  isBusy = true;
  syncUI();

  try {
    const [granted, enabledIds] = await Promise.all([
      browser.permissions.contains(HOST_PERMISSION),
      browser.declarativeNetRequest.getEnabledRulesets(),
    ]);

    hasHostPermission = Boolean(granted);
    checkboxBlockAi.checked = enabledIds.includes(MAIN_RULESET_ID);
    checkboxWildcardAi.checked = enabledIds.includes(WILDCARD_RULESET_ID);
  } catch (error) {
    console.error(error);
    setStatus("Could not load current extension settings.", true);
  } finally {
    isBusy = false;
    syncUI();
  }
}

grantPermissionBtn.addEventListener("click", async () => {
  if (isBusy) return;
  isBusy = true;
  setStatus("");
  syncUI();

  try {
    const granted = await browser.permissions.request(HOST_PERMISSION);
    hasHostPermission = Boolean(granted);
    if (!hasHostPermission) {
      setStatus("Site access was not granted. Blocking will stay inactive until allowed.", true);
    }
  } catch (error) {
    console.error(error);
    setStatus("Could not request site access permission.", true);
  } finally {
    isBusy = false;
    syncUI();
  }
});

checkboxBlockAi.addEventListener("change", async () => {
  if (isBusy) return;

  const enableMain = checkboxBlockAi.checked;
  const prevWildcard = checkboxWildcardAi.checked;

  isBusy = true;
  setStatus("");
  syncUI();

  try {
    if (enableMain) {
      await browser.declarativeNetRequest.updateEnabledRulesets({
        enableRulesetIds: [MAIN_RULESET_ID],
      });
    } else {
      await browser.declarativeNetRequest.updateEnabledRulesets({
        disableRulesetIds: [MAIN_RULESET_ID, WILDCARD_RULESET_ID],
      });
      checkboxWildcardAi.checked = false;
    }
  } catch (error) {
    console.error(error);
    checkboxBlockAi.checked = !enableMain;
    checkboxWildcardAi.checked = prevWildcard;
    setStatus("Could not update blocking settings. Please try again.", true);
  } finally {
    isBusy = false;
    syncUI();
  }
});

checkboxWildcardAi.addEventListener("change", async () => {
  if (isBusy) return;

  const enableWildcard = checkboxWildcardAi.checked;
  isBusy = true;
  setStatus("");
  syncUI();

  try {
    await browser.declarativeNetRequest.updateEnabledRulesets(
      enableWildcard
        ? { enableRulesetIds: [WILDCARD_RULESET_ID] }
        : { disableRulesetIds: [WILDCARD_RULESET_ID] }
    );
  } catch (error) {
    console.error(error);
    checkboxWildcardAi.checked = !enableWildcard;
    setStatus("Could not update the .ai wildcard setting. Please try again.", true);
  } finally {
    isBusy = false;
    syncUI();
  }
});

loadState();