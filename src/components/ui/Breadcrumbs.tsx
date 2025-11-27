"use client";

import Link from "next/link";

interface Crumb {
  label: string;
  href?: string; // undefined = current page (no link)
}

export default function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav className="flex items-center space-x-2 mb-4 flex-wrap">
      {crumbs.map((crumb, index) => (
        <span
          key={index}
          className={`px-2 py-1 text-xs rounded-full ${
            crumb.href
              ? "bg-gray-100 hover:bg-gray-200 cursor-pointer"
              : "bg-blue-100 text-blue-700 font-semibold"
          }`}
        >
          {crumb.href ? (
            <Link href={crumb.href}>{crumb.label}</Link>
          ) : (
            crumb.label
          )}
        </span>
      ))}
    </nav>
  );
}
