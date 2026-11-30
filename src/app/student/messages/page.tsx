import { InboxView } from "@/components/templates/InboxView";
import { CommunicationService } from "@/services/school.service";

export const dynamic = "force-dynamic";

export default async function StudentMessagesPage() {
  const threads = await CommunicationService.listMessages();

  return (
    <InboxView
      role="student"
      title="Messages with Teachers"
      subtitle="Subject doubt resolution and assignment feedback with faculty"
      initialThreads={threads}
    />
  );
}
