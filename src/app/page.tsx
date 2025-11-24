"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";

export default function HomePage() {
  const router = useRouter();

  const cards = [
    {
      title: "🎓 Manage Courses",
      description: "Add or edit courses and define their hierarchy (Groups, Papers).",
      link: "/courses",
      color: "from-blue-500 to-blue-700",
    },
    {
      title: "🧩 Manage Levels",
      description: "Add levels like Foundation, Intermediate, Final for each course.",
      link: "/levels",
      color: "from-teal-500 to-cyan-600",
    },
    {
      title: "📘 Manage Subjects",
      description: "Add subjects manually or generate them using AI.",
      link: "/subjects",
      color: "from-green-500 to-emerald-600",
    },
    {
      title: "🤖 AI Tools",
      description: "Auto-generate course structures, groups, papers, and subjects using AI.",
      link: "/aitools",
      color: "from-purple-500 to-indigo-600",
    },
  ];

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex flex-col items-center py-10">
      <h1 className="text-4xl font-extrabold text-gray-800 mb-10 tracking-tight">
        Curriculum Admin Dashboard
      </h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-8 w-full max-w-5xl px-6">
        {cards.map((card, i) => (
          <motion.div
            key={i}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.98 }}
            className={`cursor-pointer p-6 rounded-2xl shadow-md text-white bg-gradient-to-br ${card.color}`}
            onClick={() => router.push(card.link)}
          >
            <h2 className="text-2xl font-semibold mb-2">{card.title}</h2>
            <p className="text-sm opacity-90 leading-relaxed">{card.description}</p>
          </motion.div>
        ))}
      </div>

      <footer className="mt-12 text-gray-400 text-sm">
        Built with ❤️ by Admin App · {new Date().getFullYear()}
      </footer>
    </main>
  );
}
