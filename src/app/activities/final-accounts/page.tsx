"use client";

import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import FinalAccountsActivity from "@/modules/activities/final-accounts";

export default function Page() {
  return (
    <DndProvider backend={HTML5Backend}>
      <FinalAccountsActivity />
    </DndProvider>
  );
}
