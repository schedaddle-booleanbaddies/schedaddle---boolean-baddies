import type { Metadata } from "next";
import AnnouncementsScreen from "@/components/announcements/AnnouncementsScreen";

export const metadata: Metadata = { title: "New Announcement" };

/** The feed with New Announcement open over it (Figma "Compose Announcement"). PB-17 AC 1 and AC 4. */
export default function NewAnnouncementPage() {
  return <AnnouncementsScreen composing />;
}
