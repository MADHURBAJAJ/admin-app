"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";

export default function FormattedAIOutput({ content }: { content: string }) {
  if (!content) return <div className="text-gray-700">No content available.</div>;

  return (
    <div className="max-w-none text-black leading-relaxed">

      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw]}
        components={{
          /* ---------------- HEADINGS WITH COLOR ---------------- */

          h1: (props) => (
            <h1
              className="text-3xl font-bold mt-6 mb-4 pt-3 text-[#0A3A98] border-b border-gray-300"
              {...props}
            />
          ),

          h2: (props) => (
            <h2
              className="text-2xl font-semibold mt-5 mb-3 text-[#6B21A8]"
              {...props}
            />
          ),

          h3: (props) => (
            <h3
              className="text-xl font-semibold mt-4 mb-2 text-[#0F766E]"
              {...props}
            />
          ),

          /* ---------------- PARAGRAPHS ---------------- */
          p: (props) => (
            <p className="my-3 text-[15px] text-black leading-7" {...props} />
          ),

          /* ---------------- LISTS ---------------- */
          li: (props) => (
            <li className="my-1 text-[15px] text-black leading-6 ml-2" {...props} />
          ),

          /* ---------------- TABLES (HIGH CONTRAST) ---------------- */
          table: (props) => (
            <div className="overflow-x-auto my-4">
              <table
                className="min-w-full border border-gray-400 text-black rounded-lg"
                {...props}
              />
            </div>
          ),
          th: (props) => (
            <th
              className="px-3 py-2 bg-gray-100 border border-gray-300 font-semibold text-black"
              {...props}
            />
          ),
          td: (props) => (
            <td
              className="px-3 py-2 border border-gray-300 text-black"
              {...props}
            />
          ),

          /* ---------------- CODE BLOCKS (COLORED) ---------------- */

          code: (props) => {
            const children = String(props.children || "");
            const isInline = !children.includes("\n");

            if (isInline) {
              return (
                <code className="px-1 py-0.5 bg-yellow-200 rounded text-yellow-900 font-mono">
                  {children}
                </code>
              );
            }

            return (
              <pre className="p-3 rounded bg-[#1E1E1E] text-green-400 overflow-x-auto my-3 font-mono text-sm shadow-md">
                <code>{children}</code>
              </pre>
            );
          },

          /* ---------------- EXTRA: Horizontal Rules ---------------- */
          hr: (props) => <hr className="my-6 border-gray-300" {...props} />,
        }}
      >
        {content}
      </ReactMarkdown>

    </div>
  );
}
