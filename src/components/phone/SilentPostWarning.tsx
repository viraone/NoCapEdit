"use client";

import { useEditor } from "@/store/editorStore";
import { projectMusicName } from "@/lib/phone/projectSong";

export function SilentPostWarning({ song, artist }: { song: string; artist: string }) {
  const music = useEditor((s) => projectMusicName(s.project));
  if (!music || song.trim() || artist.trim()) return null;
  return (
    <p className="rf-read-note rf-warn" data-silent-post>
      This project has music, but a picture post is silent. Fill in Song and Artist, or it goes out without music.
    </p>
  );
}
