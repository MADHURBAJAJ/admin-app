"use client";

import { ArrowRight } from "lucide-react";

type Props = {
  stats: { chapter: string; topic: string }[];
  onSelectTopicAction: (topic: string) => void;
};

export default function TopicFrequencyTable({ stats, onSelectTopicAction }: Props) {
  const freqMap = new Map<string, number>();

  stats.forEach((s) => {
    freqMap.set(s.topic, (freqMap.get(s.topic) || 0) + 1);
  });

  const rows = Array.from(freqMap.entries()).sort((a, b) => b[1] - a[1]);

  return (
    <div className="border rounded-md overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-muted/40">
          <tr>
            <th className="border p-2 text-left">Topic</th>
            <th className="border p-2 text-center">Frequency</th>
            <th className="border p-2 text-center">Action</th>
          </tr>
        </thead>

        <tbody>
          {rows.map(([topic, freq]) => (
            <tr key={topic} className="hover:bg-muted/20 transition">
              <td className="border p-2">{topic}</td>
              <td className="border p-2 text-center">{freq}</td>
              <td className="border p-2 text-center">
                <button
                  onClick={() => onSelectTopicAction(topic)}
                  className="text-blue-600 flex items-center justify-center gap-1 hover:underline"
                >
                  View <ArrowRight size={14} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
