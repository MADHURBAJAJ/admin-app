export async function tryParseJsonWithRetries(
  raw: string,
  key = "result",
  client: any,
  model = "gpt-4.1",
  attempts = 3,
  baseDelayMs = 500,
  jitterFactor = 0.5 // fraction of delay to add as random jitter
) {
  // quick parse helpers
  const tryParse = (txt: string) => {
    try {
      return JSON.parse(txt);
    } catch (e) {
      return null;
    }
  };

  // direct parse
  let parsed = tryParse(raw);
  if (parsed) return parsed;

  // try extracting JSON-like substring
  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first !== -1 && last !== -1 && last > first) {
    const sub = raw.slice(first, last + 1);
    parsed = tryParse(sub);
    if (parsed) return parsed;
  }

  // multi-retry with exponential backoff asking the model to return only JSON
  for (let attempt = 1; attempt <= Math.max(1, attempts - 1); attempt++) {
    try {
      console.info(`[jsonRetry] attempt ${attempt} for key=${key}`);
      const retryPrompt = `The assistant produced the following text which is not valid JSON:\n\n${raw}\n\nPlease extract and return valid JSON only containing the key \"${key}\" and its value. Return only JSON, nothing else.`;
      const resp = await client.responses.create({ model, input: retryPrompt } as any);
      const txt = (resp as any).output_text ?? "";
      const f = txt.indexOf("{");
      const l = txt.lastIndexOf("}");
      if (f !== -1 && l !== -1 && l > f) {
        const sub = txt.slice(f, l + 1);
        parsed = tryParse(sub);
        if (parsed) {
          console.info(`[jsonRetry] parse success on attempt ${attempt} for key=${key}`);
          return parsed;
        } else {
          console.warn(`[jsonRetry] parse failed on attempt ${attempt} after extracting JSON-like substring`);
        }
      } else {
        console.warn(`[jsonRetry] no JSON-like substring found in model output on attempt ${attempt}`);
      }
    } catch (err: any) {
      console.warn(`[jsonRetry] model retry attempt ${attempt} failed: ${err?.message ?? err}`);
      // continue to backoff
    }

    // backoff with jitter
    const base = baseDelayMs * Math.pow(2, attempt - 1);
    const jitter = Math.floor(Math.random() * base * jitterFactor);
    const delay = base + jitter;
    console.info(`[jsonRetry] waiting ${delay}ms before next attempt (base=${base}ms, jitter=${jitter}ms)`);
    await new Promise((res) => setTimeout(res, delay));
  }

  return null;
}
