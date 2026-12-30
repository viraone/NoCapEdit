// The fixed list of things the page may ask the desktop shell for (docs/DESKTOP_PLAN.md).
// CommonJS on purpose: a sandboxed preload cannot be an ES module.
//
// ffmpeg: the real ffmpeg program, run by the shell inside a private temporary work folder
// (desktop/ffmpegHost.mjs). The page can put bytes into that folder, run a command there and read
// files back out. It cannot name any other place on disk.
const { contextBridge, ipcRenderer } = require("electron");

/** @type {Map<string, (line: string) => void>} */
const logListeners = new Map();
ipcRenderer.on("ffmpeg:log", (_event, id, line) => {
  const fn = logListeners.get(id);
  if (fn) fn(line);
});

// The Android emulator (desktop/phoneHost.mjs). One listener each for the screen's video and for
// the progress of the Instagram steps.
/** @type {((chunk: Uint8Array | null) => void) | null} */
let onPhoneVideo = null;
/** @type {((label: string) => void) | null} */
let onPhoneStep = null;
ipcRenderer.on("phone:video", (_event, chunk) => {
  if (onPhoneVideo) onPhoneVideo(chunk);
});
ipcRenderer.on("phone:step", (_event, label) => {
  if (onPhoneStep) onPhoneStep(label);
});

// Scheduled Stories (desktop/scheduleHost.mjs). One listener each; a "show" that arrives before the
// page listens is kept until it does.
/** @type {((state: unknown) => void) | null} */
let onScheduleChange = null;
/** @type {(() => void) | null} */
let onScheduleShow = null;
let scheduleShowWaiting = false;
ipcRenderer.on("schedule:changed", (_event, state) => {
  if (onScheduleChange) onScheduleChange(state);
});
ipcRenderer.on("schedule:show", () => {
  if (onScheduleShow) onScheduleShow();
  else scheduleShowWaiting = true;
});

/** @type {((progress: unknown) => void) | null} */
let onTiktokProgress = null;
ipcRenderer.on("tiktokVideos:progress", (_event, progress) => {
  if (onTiktokProgress) onTiktokProgress(progress);
});

contextBridge.exposeInMainWorld("nocapDesktop", {
  isDesktop: true,
  // The queue of Stories to post later. The page names no path: files are picked in the Mac's own
  // window, or the page hands over the open project's video in pieces (begin, write, fromUpload).
  schedule: {
    state: () => ipcRenderer.invoke("schedule:state"),
    pick: () => ipcRenderer.invoke("schedule:pick"),
    begin: () => ipcRenderer.invoke("schedule:begin"),
    write: (id, data) => ipcRenderer.invoke("schedule:write", id, data),
    fromUpload: (id, name) => ipcRenderer.invoke("schedule:fromUpload", id, name),
    discard: (draftId) => ipcRenderer.invoke("schedule:discard", draftId),
    add: (draftId, wanted) => ipcRenderer.invoke("schedule:add", draftId, wanted),
    change: (id, wanted) => ipcRenderer.invoke("schedule:change", id, wanted),
    remove: (id) => ipcRenderer.invoke("schedule:remove", id),
    postNow: (id) => ipcRenderer.invoke("schedule:postNow", id),
    postpone: (id) => ipcRenderer.invoke("schedule:postpone", id),
    setPaused: (paused) => ipcRenderer.invoke("schedule:pause", !!paused),
    stop: () => ipcRenderer.invoke("schedule:stop"),
    hold: (id) => ipcRenderer.invoke("schedule:hold", id),
    release: (id) => ipcRenderer.invoke("schedule:release", id),
    rehearse: (id) => ipcRenderer.invoke("schedule:rehearse", id),
    ready: () => ipcRenderer.invoke("schedule:ready"),
    highlights: () => ipcRenderer.invoke("schedule:highlights"),
    checkLink: (url) => ipcRenderer.invoke("schedule:checkLink", url),
    results: (id) => ipcRenderer.invoke("schedule:results", id),
    setNightly: (on) => ipcRenderer.invoke("schedule:setNightly", !!on),
    flyerReady: () => ipcRenderer.invoke("schedule:flyerReady"),
    readFlyer: (id) => ipcRenderer.invoke("schedule:readFlyer", id),
    setMeta: (id, meta) => ipcRenderer.invoke("schedule:setMeta", id, meta),
    duplicate: (id) => ipcRenderer.invoke("schedule:duplicate", id),
    swapVideo: (id, draftId, project) => ipcRenderer.invoke("schedule:swapVideo", id, draftId, project),
    saveTemplate: (template) => ipcRenderer.invoke("schedule:saveTemplate", template),
    removeTemplate: (id) => ipcRenderer.invoke("schedule:removeTemplate", id),
    onChange: (fn) => {
      onScheduleChange = typeof fn === "function" ? fn : null;
    },
    onShow: (fn) => {
      onScheduleShow = typeof fn === "function" ? fn : null;
      if (onScheduleShow && scheduleShowWaiting) {
        scheduleShowWaiting = false;
        onScheduleShow();
      }
    },
  },
  // The Mac Studio model connection (desktop/studioProxy.mjs): only "is it set up, and which model".
  studio: { info: () => ipcRenderer.invoke("studio:info") },
  phone: {
    info: () => ipcRenderer.invoke("phone:info"),
    launch: (avd) => ipcRenderer.invoke("phone:launch", typeof avd === "string" ? avd : null),
    begin: () => ipcRenderer.invoke("phone:begin"),
    write: (id, data) => ipcRenderer.invoke("phone:write", id, data),
    send: (id, name) => ipcRenderer.invoke("phone:send", id, name),
    screen: (on) => ipcRenderer.invoke("phone:screen", !!on),
    onVideo: (fn) => {
      onPhoneVideo = typeof fn === "function" ? fn : null;
    },
    input: (action) => ipcRenderer.invoke("phone:input", action),
    open: (mode, uri) => ipcRenderer.invoke("phone:open", mode, uri),
    instagramHome: () => ipcRenderer.invoke("phone:instagramHome"),
    tiktok: (uri, caption) => ipcRenderer.invoke("phone:tiktok", uri, caption),
    reel: (uri, options) => ipcRenderer.invoke("phone:reel", uri, options),
    story: (uri, options) => ipcRenderer.invoke("phone:story", uri, options),
    shareStory: (audience) => ipcRenderer.invoke("phone:shareStory", audience),
    mentions: (names, sharedAt) => ipcRenderer.invoke("phone:mentions", names, sharedAt),
    highlight: (name, maxAgeMinutes) => ipcRenderer.invoke("phone:highlight", name, maxAgeMinutes),
    highlightCover: (name, jpeg) => ipcRenderer.invoke("phone:highlightCover", name, jpeg),
    onStep: (fn) => {
      onPhoneStep = typeof fn === "function" ? fn : null;
    },
    cancel: () => ipcRenderer.invoke("phone:cancel"),
    share: () => ipcRenderer.invoke("phone:share"),
    // A feed post from a picture: the JPEG's bytes go over, never a file path.
    picture: (data) => ipcRenderer.invoke("phone:picture", data),
    post: (uri, options) => ipcRenderer.invoke("phone:post", uri, options),
    sharePost: () => ipcRenderer.invoke("phone:sharePost"),
  },
  // The sign-up list as a caption (desktop/lineupHost.mjs): the sheet is read in the shell.
  lineup: { caption: () => ipcRenderer.invoke("lineup:caption"), handles: () => ipcRenderer.invoke("lineup:handles") },
  // The rickshaw-ig-post button (desktop/rickshawHost.mjs): the flyer's JPEG bytes go over, never a file path.
  rickshaw: {
    read: (data) => ipcRenderer.invoke("rickshaw:read", data),
    save: (comics) => ipcRenderer.invoke("rickshaw:save", comics),
  },
  // The TikTok playbook page (desktop/playbookHost.mjs): only its exact values come over, never a file path.
  playbook: { read: () => ipcRenderer.invoke("playbook:read") },
  // "AI polish" for a caption (desktop/captionAi.mjs): the key stays in the shell.
  caption: {
    info: () => ipcRenderer.invoke("caption:info"),
    polish: (notes) => ipcRenderer.invoke("caption:polish", notes),
    cover: (frames) => ipcRenderer.invoke("caption:cover", frames),
    style: (look) => ipcRenderer.invoke("caption:style", look),
    // Names for the Recap panel's moments: the Mac Studio, or DeepSeek when it does not answer.
    titles: (texts) => ipcRenderer.invoke("caption:titles", texts),
    // One word per caption to show big (Studio first, DeepSeek as spare); sends the caption text on that click.
    keyWords: (texts) => ipcRenderer.invoke("caption:keywords", texts),
    // The trailer's opening line and first moment, asked of DeepSeek only when the user presses Suggest.
    hook: (moments) => ipcRenderer.invoke("caption:hook", moments),
    // The AI chat about the open video: the Mac Studio, or DeepSeek when it does not answer.
    // With onText, the words written so far are handed over while the reply is still on its way.
    chat: (ask, onText) => {
      if (typeof onText !== "function") return ipcRenderer.invoke("caption:chat", ask);
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const listen = (_event, got) => {
        if (got && got.id === id && typeof got.text === "string") onText(got.text);
      };
      ipcRenderer.on("caption:chatProgress", listen);
      return ipcRenderer.invoke("caption:chat", ask, id).finally(() => ipcRenderer.removeListener("caption:chatProgress", listen));
    },
    // After a long ask: which asked things no step of the plan covers (a list only, it changes nothing).
    missed: (ask) => ipcRenderer.invoke("caption:missed", ask),
    // Keep the parts named in words: which numbered sentences each part is (a list only, it changes nothing).
    parts: (ask) => ipcRenderer.invoke("caption:parts", ask),
    // The hook coach: stills from the opening, sent to the Mac Studio only (never to a cloud service).
    coach: (ask) => ipcRenderer.invoke("caption:coach", ask),
    // The TikTok coach's first look: stills and speech from the whole video. Same route as the coach.
    watch: (ask) => ipcRenderer.invoke("caption:watch", ask),
    product: (ask) => ipcRenderer.invoke("caption:product", ask),
    shotLook: (jpeg) => ipcRenderer.invoke("caption:shotlook", { jpeg }),
    suggest: (ask) => ipcRenderer.invoke("caption:suggest", ask),
    // "Let the AI pick the best part": the spoken lines with their times. Same route as the coach.
    bestPart: (ask) => ipcRenderer.invoke("caption:bestpart", ask),
    // Which lines do each part's job, for a pick saved before the coach judged them.
    partLines: (ask) => ipcRenderer.invoke("caption:partlines", ask),
    // The cover picker: stills from the whole video, again to the Mac Studio only.
    coverPick: (ask) => ipcRenderer.invoke("caption:coverpick", ask),
    // The post package (caption, hashtags, first comment) from text facts: the Studio, then DeepSeek.
    postPackage: (ask) => ipcRenderer.invoke("caption:package", ask),
    // Numbers read off screenshots of Instagram Insights: they go to the Mac Studio only.
    insights: (ask) => ipcRenderer.invoke("caption:insights", ask),
  },
  // Names and Instagram handles for "Tag people" (desktop/handlesHost.mjs). The page never sees the secret.
  handles: {
    list: () => ipcRenderer.invoke("handles:list"),
  },
  // Exports saved straight into a folder the user picked (desktop/exportFolderHost.mjs). The page
  // gives a file name, never a path; the folder comes from the Mac's own folder window.
  exportFolder: {
    info: () => ipcRenderer.invoke("exportFolder:info"),
    choose: () => ipcRenderer.invoke("exportFolder:choose"),
    clear: () => ipcRenderer.invoke("exportFolder:clear"),
    open: (name) => ipcRenderer.invoke("exportFolder:open", name),
    write: (id, data) => ipcRenderer.invoke("exportFolder:write", id, data),
    reset: (id) => ipcRenderer.invoke("exportFolder:reset", id),
    close: (id) => ipcRenderer.invoke("exportFolder:close", id),
    read: (id) => ipcRenderer.invoke("exportFolder:read", id),
    abort: (id) => ipcRenderer.invoke("exportFolder:abort", id),
    reveal: (id) => ipcRenderer.invoke("exportFolder:reveal", id),
  },
  // Public TikTok account videos mirror (desktop/tiktokVideosHost.mjs).
  tiktokVideos: {
    info: () => ipcRenderer.invoke("tiktokVideos:info"),
    list: () => ipcRenderer.invoke("tiktokVideos:list"),
    refresh: () => ipcRenderer.invoke("tiktokVideos:refresh"),
    download: (id) => ipcRenderer.invoke("tiktokVideos:download", id),
    onProgress: (fn) => {
      onTiktokProgress = typeof fn === "function" ? fn : null;
    },
  },
  ffmpeg: {
    info: () => ipcRenderer.invoke("ffmpeg:info"),
    open: () => ipcRenderer.invoke("ffmpeg:open"),
    close: (id) => {
      logListeners.delete(id);
      return ipcRenderer.invoke("ffmpeg:close", id);
    },
    write: (id, name, data, append) => ipcRenderer.invoke("ffmpeg:write", id, name, data, !!append),
    read: (id, name) => ipcRenderer.invoke("ffmpeg:read", id, name),
    mkdir: (id, name) => ipcRenderer.invoke("ffmpeg:mkdir", id, name),
    remove: (id, name) => ipcRenderer.invoke("ffmpeg:remove", id, name),
    exec: (id, args) => ipcRenderer.invoke("ffmpeg:exec", id, args),
    onLog: (id, fn) => {
      if (typeof fn === "function") logListeners.set(id, fn);
      else logListeners.delete(id);
    },
  },
});
