"use client";

import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { ScrollArea } from "@/components/ui/scroll-area";

type Props = {
  open: boolean;
  topic: string | null;
  questions: any[];
  onCloseAction: () => void;
};

export default function QuestionDrawer({ open, topic, questions, onCloseAction }: Props) {
  return (
    <Drawer open={open} onOpenChange={onCloseAction} direction="right">
      <DrawerContent className="w-[420px] border-l p-4">
        <DrawerHeader>
          <DrawerTitle>{topic || "Topic"}</DrawerTitle>
        </DrawerHeader>

        <ScrollArea className="h-[80vh] pr-3">
          {questions.length === 0 && (
            <p className="text-sm text-muted-foreground">No questions found.</p>
          )}

          {questions.map((q, index) => (
            <div key={index} className="border rounded-md p-3 mb-3 bg-white shadow-sm">
              <div className="font-semibold text-sm">Question {index + 1}</div>
              <p className="text-xs text-muted-foreground whitespace-pre-line mt-1">
                {q.analysis_text}
              </p>

              <a
                href={`/pyp?q=${q.question_id}`}
                className="text-blue-600 text-xs mt-2 inline-block hover:underline"
              >
                Open in PYP Editor →
              </a>
            </div>
          ))}
        </ScrollArea>
      </DrawerContent>
    </Drawer>
  );
}
