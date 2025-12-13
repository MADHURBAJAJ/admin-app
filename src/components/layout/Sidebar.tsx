"use client";

import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  LibraryBig,
  FolderTree,
  FileText,
  Brain,
  FileArchive,
  Settings,
} from "lucide-react";

const menuItems = [
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    href: "/",
  },
  {
    title: "Courses",
    icon: LibraryBig,
    href: "/courses",
  },
  {
    title: "Chapters",
    icon: FolderTree,
    href: "/chapters",
  },
  {
    title: "Content",
    icon: FileText,
    href: "/content",
  },
  {
    title: "AI Outputs",
    icon: Brain,
    href: "/ai",
  },
  {
    title: "Past Papers (PYP)",
    icon: FileArchive,
    href: "/pyp",
  },
  {
    title: "Exam Analytics",
    icon: BarChart3,
    href: "/exam-analytics",
  },
  {
    title: "Settings",
    icon: Settings,
    href: "/settings",
  },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed left-0 top-0 h-full w-60 border-r bg-white p-4 shadow-sm">
      <h1 className="text-xl font-bold px-2 mb-6">Admin Panel</h1>

      <nav className="space-y-1">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-all
                ${
                  isActive
                    ? "bg-blue-100 text-blue-700"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
            >
              <Icon size={18} />
              {item.title}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
