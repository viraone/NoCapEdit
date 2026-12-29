import type { Metadata } from "next";
import { TiktokVideosView } from "@/components/tiktok/TiktokVideosView";

export const metadata: Metadata = {
  title: "NoCap Edit · TikTok videos",
  description: "View and play saved public TikTok videos in the NoCap Edit desktop app.",
};

export default function TiktokPage() {
  return <TiktokVideosView />;
}
