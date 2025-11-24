// src/app/prompts/page.tsx
import PromptManager from "./PromptManager";

export const dynamic = "force-dynamic";

export default function PromptsPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-4">AI Prompt Templates</h1>
      <PromptManager />
    </div>
  );
}
