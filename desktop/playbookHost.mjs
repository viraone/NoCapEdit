// The user's TikTok playbook page, for the page. The page gets only the exact values (hook length, extra banned
// words, spelling); the page's own text for the AI stays in this process (desktop/captionAi.mjs asks
// `readPlaybook` from lib/playbookFile.mjs for it).
import { ipcMain } from "electron";
import { isAppUrl } from "./lib/appUrl.mjs";
import { readPlaybook } from "./lib/playbookFile.mjs";

export function registerPlaybook() {
  ipcMain.handle("playbook:read", async (event) => {
    const ours = !!event.senderFrame && event.senderFrame === event.sender.mainFrame && isAppUrl(event.senderFrame.url);
    if (!ours) throw new Error("Not allowed.");
    const forPage = { ...(await readPlaybook()) };
    delete forPage.prose;
    delete forPage.privateNames;
    return forPage;
  });
}
