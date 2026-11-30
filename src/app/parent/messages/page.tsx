import { InboxView } from "@/components/templates/InboxView";
import { CommunicationService } from "@/services/school.service";

export const dynamic = "force-dynamic";

export default async function ParentMessagesPage() {
  const threads = await CommunicationService.listMessages();

  return (
    <InboxView
      role="parent"
      title="Message Class & Subject Teachers"
      subtitle="Direct communication channel with your ward's homeroom and subject faculty"
      initialThreads={threads}
    />
  );
}
