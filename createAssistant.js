import OpenAI from "openai";
import dotenv from "dotenv";

// Load .env.local manually
dotenv.config({ path: ".env.local" });

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

async function run() {
  if (!process.env.OPENAI_API_KEY) {
    console.error("❌ OPENAI_API_KEY missing in .env.local");
    process.exit(1);
  }

  console.log("🔑 Loaded key:", process.env.OPENAI_API_KEY.slice(0, 8) + "...");

  const assistant = await client.beta.assistants.create({
    name: "Admin App AI Assistant",
    instructions: "You help analyze and process uploaded chapter content files.",
    model: "gpt-4.1",
    tools: [{ type: "file_search" }]
  });

  console.log("✅ Assistant created!");
  console.log("🆔 Assistant ID:", assistant.id);
}

run();
