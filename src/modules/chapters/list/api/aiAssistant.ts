export async function callAiAssistant(body: any) {
  const res = await fetch("/api/aiAssistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  return res.json();
}
