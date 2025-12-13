import fs from "fs";
import path from "path";
import { openai } from "@/lib/openai";

export async function uploadTextChunk(
  text: string,
  resourceId: string,
  index: number
): Promise<string> {
  const tmp = path.join(
    "/tmp",
    `tree_${resourceId}_chunk_${index}_${Date.now()}.txt`
  );

  fs.writeFileSync(tmp, text, "utf8");

  const uploaded = await openai.files.create({
    file: fs.createReadStream(tmp),
    purpose: "assistants",
  });

  return uploaded.id;
}
