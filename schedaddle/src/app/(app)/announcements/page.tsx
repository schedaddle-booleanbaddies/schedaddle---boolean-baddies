import type { Metadata } from "next";
import AnnouncementsScreen from "@/components/announcements/AnnouncementsScreen";

export const metadata: Metadata = { title: "Announcements" };

/** Announcements (Figma "Announcements"). PB-17 AC 2 and AC 3. */
export default function AnnouncementsPage() {
  return <AnnouncementsScreen composing={false} />;
}
