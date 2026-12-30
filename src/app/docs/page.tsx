import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { withBase } from "@/lib/basePath";

export const metadata: Metadata = {
  title: "NoCap Edit · How to",
  description: "How to turn a YouTube link or a recording into captioned reels with NoCap Edit, and how to get the free Google key the Reels panel uses.",
};

/** A step list with a screenshot under it; the docs are plain HTML so they ship static like the rest of the site. */
function Shot({ src, alt, width, height, className }: { src: string; alt: string; width: number; height: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={withBase(`/docs/${src}`)} alt={alt} width={width} height={height} loading="lazy" className={`mt-5 w-full rounded-2xl border border-sys-gray4 bg-sys-gray6 ${className ?? ""}`} />
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-6 rounded-3xl p-7">
      <h2 className="text-2xl font-semibold tracking-tight">
        <a href={`#${id}`} className="hover:text-sys-blue">
          {title}
        </a>
      </h2>
      <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-label-2">{children}</div>
    </section>
  );
}

const steps = "list-decimal space-y-2 pl-6 marker:text-label-3";

export default function DocsPage() {
  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-6 py-10 text-[15px] sm:px-8">
      <header>
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-label-2 hover:text-white">
          <ArrowLeft size={16} /> Projects
        </Link>
        <h1 className="mt-6 text-4xl font-semibold leading-tight tracking-tight">How to use NoCap Edit</h1>
        <p className="mt-3 text-lg text-label-2">From a YouTube link, an Instagram Reel or a recording to captioned vertical reels, in your browser. Nothing is installed. Editing, captions and export run on your device, and your video files are never uploaded. What the optional AI features send is explained below.</p>
        <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-2 text-sm">
          {[
            ["#your-video", "1. Your own video"],
            ["#start", "2. A YouTube or Instagram link"],
            ["#edit", "3. Open and edit"],
            ["#reels", "4. Reels"],
            ["#api-key", "5. Free Google key"],
            ["#cost", "6. What it costs"],
            ["#export", "7. Export"],
            ["#ai-coach", "8. AI chat and coach"],
          ].map(([href, label]) => (
            <a key={href} href={href} className="rounded-full border border-sys-gray4 bg-sys-gray5 px-3 py-1 text-label-2 hover:border-sys-gray2 hover:text-white">
              {label}
            </a>
          ))}
        </nav>
      </header>

      <main className="mt-10 space-y-6">
        <Section id="your-video" title="1. Start with a video from your computer">
          <p>Most reels start with something you already have: a phone recording, a Zoom call, a screen capture, a clip from a show. On the start page:</p>
          <ol className={steps}>
            <li>
              <b className="text-white">Drag the file onto the big box</b> that says &ldquo;Drop a recording or a flyer&rdquo;, or click the box and pick the file. MP4, MOV and WebM all work, so videos straight off an iPhone or Android phone are fine. You can drop several at once and they line up one after another.
            </li>
            <li>
              The box shows &ldquo;Reading&rdquo; and then &ldquo;Analysing audio and frames&rdquo; for a few seconds (longer for a big file). The editor then opens on its own. The file is copied into your browser&apos;s storage, not uploaded anywhere.
            </li>
            <li>
              <b className="text-white">A flyer or poster instead of a video?</b> Drop the image. It becomes a 12-second Instagram post (4:5 frame) that you can put music and text on. Add a song and the picture stays on screen for the whole song, however long it is.
            </li>
          </ol>
          <Shot src="drop-zone.png" alt="The drop box on the start page: Drop a recording or a flyer to start a new reel, MP4, MOV, WebM or an image" width={1200} height={520} />
          <p>
            <b className="text-white">No file yet? Record one.</b> Click <b className="text-white">Record</b> next to New project and choose <b className="text-white">Screen</b>, <b className="text-white">Camera</b> or <b className="text-white">Screen + mic</b>. Allow the browser&apos;s permission prompt, press the red button, press Stop, and the recording lands in the editor as a new project.
          </p>
          <Shot src="record-modal.png" alt="The Record dialog with Screen, Camera and Screen + mic choices and the record button" width={900} height={600} className="max-w-md" />
          <p>
            <b className="text-white">Adding more clips later.</b> Inside the editor, click <b className="text-white">Import clips</b> at the top right, or open the <b className="text-white">Clips</b> tool and use &ldquo;Add video or image files&rdquo;. New clips go on the end of the timeline; drag them to reorder.
          </p>
          <p className="text-sm text-label-3">
            Storage: the start page&apos;s &ldquo;Local storage&rdquo; line shows how much room your browser has. A 20-minute 1080p phone video is roughly 1 to 3 GB. Clearing the browser&apos;s site data deletes projects, so use <b>Backup</b> on a project card (a .nocap file) before you do that or when you move to another computer.
          </p>
        </Section>

        <Section id="start" title="2. Or start from a YouTube or Instagram link">
          <p>
            Copy the video&apos;s address from YouTube (<b className="text-white">Share</b>, then <b className="text-white">Copy</b>), or a Reel&apos;s link from Instagram (the paper-plane <b className="text-white">Share</b> button, then <b className="text-white">Copy link</b>). Paste it into the box at the top of the start page, or tap <b className="text-white">Paste</b> inside the box, and press <b className="text-white">Download</b>. A green line under the box confirms what was recognised. For a YouTube video you can pick a quality next to the MP4 toggle (1080p is the default); a Reel comes at its full size. While it downloads, a blue progress block takes the box&apos;s place, and when it lands the MP4 is saved to your Downloads folder and a green <b className="text-white">Done</b> line points you to the new project under <b className="text-white">Your projects</b>, named after the video. The first paste after a quiet spell can take about a minute while the helper wakes up. Only want the sound from a YouTube video? Switch the small <b className="text-white">MP4 | MP3</b> toggle under the box to <b className="text-white">MP3</b> before pressing Download: the audio is saved to your Downloads folder and also becomes a project under <b className="text-white">Your projects</b>: open it, add a picture in <b className="text-white">Clips</b>, and the picture is held on screen for the whole song. Instagram Reels always come out as MP4; MP3 is for YouTube links only. If your browser asks where to save every file, click <b className="text-white">Choose a folder once</b> under the box (desktop Chrome and Edge) and pick a folder, for example a new one inside Downloads called NoCap Edit: from then on finished files go straight into it with no dialog. <b className="text-white">Use Downloads</b> switches back.
          </p>
          <Shot src="start-paste-link.png" alt="The link card on the start page: a YouTube link in the box, the green line saying it is ready to download, the MP4 | MP3 toggle, the 1080p quality pick and the Download button" width={1976} height={276} />
          <p className="text-sm text-label-3">Only download videos you have the right to use: your own, or for private editing practice.</p>
        </Section>

        <Section id="edit" title="3. Open and edit">
          <p>Click the project&apos;s card (the picture or the title) to open the editor. The tools run down the left side: Clips, Trim, Subtitles, Style, Text, Picture, Music, Reels, Export. Everything autosaves to this browser, so you can close the tab and come back later. To keep a version you may want back, open <b className="text-white">Project</b> then <b className="text-white">Saved versions</b>, give it a name and save; going back to it later keeps what you had too.</p>
          <Shot src="project-card.png" alt="A project card under Your projects, showing the thumbnail, length, name and clip count" width={1200} height={700} />
          <p>
            A good order for a long landscape video: <b className="text-white">Reels</b> to cut out the best moments, then <b className="text-white">Subtitles</b> and <b className="text-white">Style</b> on each reel, then <b className="text-white">Export</b>.
          </p>
        </Section>

        <Section id="reels" title="4. Reels: let the AI pick the best moments">
          <p>
            The Reels panel reads the transcript of your video, picks the moments that stand on their own, and cuts each one into its own 9:16 reel with captions. Each reel becomes a separate project under Your projects.
          </p>
          <ol className={steps}>
            <li>Click the <b className="text-white">Reels</b> tool (the pink clapperboard).</li>
            <li>
              The first time, click <b className="text-white">Add your AI key</b>. (The other choice, Ollama, runs a model on your own computer: free and private, but slower and it needs installing.)
            </li>
            <li>
              In the <b className="text-white">Your AI key</b> window choose <b className="text-white">Google Gemini</b> under Company, paste your key (how to get one is the next section), press <b className="text-white">Load models</b> and pick a Flash model, then <b className="text-white">Save</b>. You only do this once: the same key is used by Reels, the Highlight reel and Instagram coach. <b className="text-white">Change or remove</b> in any of them opens this window again.
            </li>
            <li>
              Under <b className="text-white">Model</b>, Reels has its own model choice. <b className="text-white">Check key</b> lists what your key can use; pick the newest Flash model, for example <code className="rounded bg-sys-gray5 px-1.5 py-0.5 text-[13px] text-white">gemini-3.8-flash</code>. Flash is fast, cheap and good at judging which bits work alone. The Pro models are slower and not better at this.
            </li>
            <li>
              Click <b className="text-white">Make reels</b>. If the video has no subtitles yet, the panel makes them first and then cuts the reels, all from that one click (Whisper runs on your device; the first run downloads the model and takes a few minutes).
            </li>
            <li>Each reel shows up in the list with a score out of 10 and a title. Open one, tweak it, export it.</li>
          </ol>
          <div className="mt-5 max-w-sm">
            <p className="text-sm text-label-3">First visit: pick how the model runs.</p>
            <Shot src="reels-choose.png" alt="The Reels panel's first-time choice: Ollama on this computer, or your own API key" width={700} height={1000} />
          </div>
          <p>Your key stays in this browser. Only the transcript, not the video, is sent to Google. If the picks look off, run Make reels again; each run can differ a little.</p>
        </Section>

        <Section id="api-key" title="5. Get a free Google AI Studio key">
          <p>Google AI Studio hands out API keys for Gemini with a free tier that is enough for this. It takes about a minute.</p>
          <ol className={steps}>
            <li>
              Go to{" "}
              <a href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer" className="text-sys-blue hover:underline">
                aistudio.google.com/api-keys
              </a>{" "}
              and sign in with any Google account.
            </li>
            <li>
              Click <b className="text-white">Create API key</b> at the top right. If it asks for a project, accept the default one it offers.
            </li>
            <li>Copy the key it shows (a long string of letters and numbers). You can come back to this page any time to copy it again.</li>
            <li>
              Back in NoCap Edit, press <b className="text-white">Add your AI key</b> in Reels or the Highlight reel (or the robot button), choose <b className="text-white">Google Gemini</b>, paste the key, press <b className="text-white">Load models</b>, pick one and <b className="text-white">Save</b>.
            </li>
          </ol>
          <Shot src="aistudio-create-key.png" alt="The API Keys page in Google AI Studio with the Create API key button at the top right" width={1200} height={61} />
          <p>
            The key&apos;s row on that page says <b className="text-white">Free tier</b>. Leave it like that. You don&apos;t need to click &ldquo;Set up billing&rdquo; for this.
          </p>
          <Shot src="aistudio-model.png" alt="Google AI Studio describing Gemini 3.8 Flash, its most capable Flash model" width={700} height={360} className="max-w-sm" />
          <p className="text-sm text-label-3">The model names in AI Studio match what the Reels panel lists after you click Check key, so pick the newest Flash you see there.</p>
        </Section>

        <Section id="cost" title="6. What it costs">
          <ul className="list-disc space-y-2 pl-6 marker:text-label-3">
            <li>
              <b className="text-white">NoCap Edit: free.</b> No account, no plan. Captions, editing and export run on your own computer.
            </li>
            <li>
              <b className="text-white">The Google key: free tier, $0.</b> Picking reels sends a few thousand words of transcript per run, which is tiny. On the free tier Google limits how many requests you can make per minute; if Make reels says you hit a limit, wait a minute and try again.
            </li>
            <li>
              <b className="text-white">You do not need any Google subscription.</b> Google One storage plans (the $2.99 a month kind) and Gemini app plans are separate products and don&apos;t affect the API key either way.
            </li>
            <li>
              <b className="text-white">AI chat and coach: your AI company&apos;s price.</b> Only if you add your own key for it (<a href="#ai-coach" className="text-sys-blue hover:underline">section 8</a>).
            </li>
            <li>
              <b className="text-white">Prefer nothing leaving your computer?</b> Choose <b className="text-white">Ollama on this computer</b> as the provider instead. It&apos;s slower and needs Ollama installed, but no key and no cloud.
            </li>
          </ul>
        </Section>

        <Section id="export" title="7. Export">
          <p>
            Open the <b className="text-white">Export</b> tool, keep the defaults (1080p, 30 fps, H.264) unless the platform asks for something else, and click <b className="text-white">Export video</b>. The MP4 lands in your Downloads folder, ready to post to Reels, TikTok or Shorts. Long videos render in segments, so memory stays flat even for a 20-minute source.
          </p>
          <p>
            Above the settings, <b className="text-white">Check before export</b> reads the project and says what would go wrong: a file the browser lost (the export cannot run until you add it again), text or captions that run past the edge of the picture, fonts that did not load, or things that start after the video ends. <b className="text-white">Show me</b> takes you to each one.
          </p>
          <p>
            Under <b className="text-white">More ways to export</b>: a <b className="text-white">GIF</b> (up to 30 seconds), a <b className="text-white">transparent video</b> of just the captions, text and stickers (WebM or ProRes MOV) to lay over footage, and an <b className="text-white">editor timeline</b>, a zip with your cuts, music and captions for Final Cut Pro, Premiere Pro or DaVinci Resolve plus your original media. Unzip it, open the .fcpxml (Final Cut Pro, DaVinci Resolve) or the .xml (Premiere Pro), and use Relink if the editor asks where the media is.
          </p>
          <p className="text-sm text-label-3">
            Something not working? The start page lists what your browser supports. Chrome or Edge on a laptop gives the fastest captions (WebGPU) and exports (multi-threaded).
          </p>
        </Section>

        <Section id="ai-coach" title="8. AI chat and coach (optional)">
          <p>
            On this website, the robot button at the top right of the editor opens a chat about your video, with a coach for the opening, the cover and the post words. It is for a computer; the phone editor does not have it. It uses an API key from your own account with OpenAI, Anthropic, Google Gemini, OpenRouter, DeepSeek or Qwen (a Qwen key must come from Alibaba Cloud’s Singapore region), and sends nothing to them unless you enter one. You enter the key once: Reels and the Highlight reel use the same one.
          </p>
          <ul className="list-disc space-y-2 pl-6 marker:text-label-3">
            <li>
              <b className="text-white">Words.</b> The company you pick gets your chat messages and a description of the video: the project, clip and music names, lengths and times, the captions and the text on screen. Reels sends the transcript when you press Make reels. The Highlight reel sends the words of your moments when you press <b className="text-white">Name the moments</b> or <b className="text-white">Suggest</b>.
            </li>
            <li>
              <b className="text-white">Pictures, only after you say yes.</b> The opening check and the cover picker send still frames from your video, and reading results sends the Insights screenshots you pick. The video file itself is not sent, and DeepSeek gets no pictures. Once you have allowed pictures, opening the chat can start the opening check without another click.
            </li>
            <li>
              <b className="text-white">Your key.</b> It is kept in this browser and sent only to that company. It is not saved in projects or exports. <b className="text-white">Remove key</b> deletes it; use that on a shared computer.
            </li>
            <li>
              <b className="text-white">Cost.</b> The company bills you for what you use, so use a key with a spending limit. What it does with what you send is covered by its own terms.
            </li>
          </ul>
        </Section>
      </main>

      <footer className="mt-auto pt-14 text-sm text-label-3">
        Projects, clips and keys are stored in this browser only. Clearing site data removes them.
      </footer>
    </div>
  );
}
