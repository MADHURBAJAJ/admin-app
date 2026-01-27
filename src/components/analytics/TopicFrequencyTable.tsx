"use client";

import { ArrowRight } from "lucide-react";

type Props = {
  stats: { chapter: string; topic: string; attempt?: string }[];
  totalAttempts?: number;
  onSelectTopicAction: (topic: string) => void;
};

export default function TopicFrequencyTable({ stats, totalAttempts, onSelectTopicAction }: Props) {
  // Map: topic -> Set of attempts (PYPs)
  const topicAttemptMap = new Map<string, Set<string>>();
  stats.forEach((s) => {
    if (!topicAttemptMap.has(s.topic)) topicAttemptMap.set(s.topic, new Set());
    if (s.attempt) topicAttemptMap.get(s.topic)!.add(s.attempt);
  });
  const rows = Array.from(topicAttemptMap.entries())
    .map(([topic, attempts]) => ({ topic, freq: attempts.size }))
    .sort((a, b) => b.freq - a.freq);

  return (
    <div className="border rounded-md overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-muted/40">
          <tr>
            <th className="border p-2 text-left">Topic</th>
            <th className="border p-2 text-center">Frequency (PYPs)</th>
            {typeof totalAttempts === 'number' && <th className="border p-2 text-center">Out of</th>}
            <th className="border p-2 text-center">Action</th>
          </tr>
        </thead>

        <tbody>
          {rows.map(({ topic, freq }) => (
            <tr key={topic} className="hover:bg-muted/20 transition">
              <td className="border p-2">{topic}</td>
              <td className="border p-2 text-center">{freq}</td>
              {typeof totalAttempts === 'number' && <td className="border p-2 text-center">{totalAttempts}</td>}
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
