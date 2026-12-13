import { DemoDisclosure } from "@/components/demo-disclosure";
import { ChatConnector } from "@/components/chat/chat-connector";

export default function Home() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-6 py-16 font-sans dark:bg-black">
      <main className="flex w-full max-w-5xl flex-col items-center gap-6">
        <DemoDisclosure />
        <ChatConnector />
      </main>
    </div>
  );
}
