"use client";

import Sidebar from "./Sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex overflow-visible">
      {/* Sidebar */}
      <Sidebar />

      {/* Main content area */}
      <main className="ml-60 flex-1 p-6 bg-gray-50 min-h-screen z-10 overflow-visible">
        {children}
      </main>
    </div>
  );
}
