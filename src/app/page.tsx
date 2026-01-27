
"use client";

import React from "react";
import MappingDebug from "@/modules/pyp/components/MappingDebug";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import Link from "next/link";

export default function HomePage() {
  const router = useRouter();




  // Fetch orphaned mappings count (pseudo-code, replace with real fetch in production)
  const [orphanedCount, setOrphanedCount] = React.useState<number>(0);
  React.useEffect(() => {
    // TODO: Replace with real API call to fetch count of orphaned mappings
    fetch("/api/pyp/orphaned-mappings/count")
      .then((res) => res.json())
      .then((data) => setOrphanedCount(data.count || 0));
  }, []);


  const pendingTasks = [];
  if (orphanedCount > 0) {
    pendingTasks.push({
      label: `Remap orphaned PYP questions (${orphanedCount})`,
      path: "/pyp/orphaned-mappings"
    });
  }

  return (
    <main className="min-h-screen bg-linear-to-br from-gray-50 to-gray-100 flex flex-col items-center py-10">
      <h1 className="text-4xl font-extrabold text-gray-800 mb-10 tracking-tight">
        Curriculum Admin Dashboard
      </h1>

      {/* Debug: Show first 10 mappings */}
      <div className="w-full max-w-3xl mb-8">
        <MappingDebug />
      </div>

      {/* Pending Tasks UI */}
      <div className="w-full max-w-3xl mb-8">
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
          <h2 className="text-lg font-semibold text-yellow-800 mb-2">
            Pending Tasks
          </h2>
          {pendingTasks.length > 0 ? (
            <ul className="list-disc pl-6">
              {pendingTasks.map((task, idx) => (
                <li key={idx} className="mb-1">
                  <Link
                    href={task.path}
                    className="text-blue-700 underline hover:text-blue-900"
                  >
                    {task.label}
                  </Link>
                  <span className="ml-2 text-xs text-gray-500">
                    ({task.path})
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-gray-600">No pending tasks. (0)</div>
          )}
        </div>
      </div>



      <footer className="mt-12 text-gray-400 text-sm">
        Built with ❤️ by Admin App · {new Date().getFullYear()}
      </footer>
    </main>
  );
}
