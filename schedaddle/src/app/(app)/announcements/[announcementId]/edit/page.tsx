import type { Metadata } from "next";
import AnnouncementsScreen from "@/components/announcements/AnnouncementsScreen";

export const metadata: Metadata = { title: "Edit Announcement" };

type EditAnnouncementPageProps = {
  params: Promise<{ announcementId: string }>;
};

/** The feed with the member's own post open for editing. PB-17. */
export default async function EditAnnouncementPage({ params }: EditAnnouncementPageProps) {
  const { announcementId } = await params;
  return <AnnouncementsScreen composing={false} editingId={announcementId} />;
}
