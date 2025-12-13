import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";
import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// 1️⃣ Fetch hierarchy
async function getHierarchy(conceptId: string) {
  const chain = [];
  let currentId = conceptId;

  while (currentId) {
    const { data: node } = await supabase
      .from("chapter_tree")
      .select("id, title, node_type, parent_id")
      .eq("id", currentId)
      .single();

    if (!node) break;

    chain.push(node);
    currentId = node.parent_id;
  }

  return chain.reverse();
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { conceptId } = body;

    // Load concept
    const { data: concept } = await supabase
      .from("chapter_tree")
      .select("title, summary, short_explanation, node_type")
      .eq("id", conceptId)
      .single();

    if (!concept) {
      return NextResponse.json({ error: "Concept not found" }, { status: 404 });
    }

    // Load hierarchy
    const hierarchy = await getHierarchy(conceptId);

    const hierarchyText = hierarchy
      .map((n) => `${n.node_type.toUpperCase()}: ${n.title}`)
      .join("\n");

    // Build prompt
    const prompt = `
You are an expert CA teacher. Create a clean ICAI-style explanation.

Concept Hierarchy:
${hierarchyText}

Concept Title: ${concept.title}

Short Explanation: ${concept.short_explanation || "none"}
Summary: ${concept.summary || "none"}

Write a detailed explanation that covers:
- concept meaning
- definition
- examples
- intuitive understanding
- application in CA context
- exam relevance
- connect with Topic/Subtopic context

Output ONLY the explanation text.
`;

    // Call OpenAI
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are an expert CA faculty." },
        { role: "user", content: prompt },
      ],
      temperature: 0.4,
    });

    const explanation = completion.choices?.[0]?.message?.content || "";

    return NextResponse.json({ explanation });
  } catch (err) {
    console.error("AI Explanation Error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
