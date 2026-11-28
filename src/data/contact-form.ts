import { env } from "cloudflare:workers";

const settings = env as typeof env & {
  RESEND_API_KEY?: string;
  CONTACT_FROM_EMAIL?: string;
  CONTACT_TO_EMAIL?: string;
  CONTACT_RATE_LIMIT: { limit(input: { key: string }): Promise<{ success: boolean }> };
};

export const limits = { name: 100, email: 254, message: 3000 };
export const emptyFields = { name: "", email: "", message: "" };
export type ContactError = "invalid" | "rateLimited" | "unavailable";
const emailPattern = /^[^\s<>(),;:"\\@]+@[^\s<>(),;:"\\@]+\.[^\s<>(),;:"\\@]+$/u;

async function readForm(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/x-www-form-urlencoded" || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 48_000) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return new URLSearchParams(text + decoder.decode());
}

export async function submitContact(request: Request, origin: string): Promise<{ error?: ContactError; fields: typeof emptyFields; status: number }> {
  let fields = emptyFields;
  let stage = "read form";
  if (request.headers.get("origin") !== origin) return { error: "invalid", fields, status: 403 };
  try {
    const form = await readForm(request);
    if (!form) return { error: "invalid", fields, status: 400 };
    if (form.get("website")) return { fields, status: 200 };

    const values = { name: form.get("name")?.trim() ?? "", email: form.get("email")?.trim() ?? "", message: form.get("message")?.trim() ?? "" };
    fields = { name: values.name.slice(0, limits.name), email: values.email.slice(0, limits.email), message: values.message.slice(0, limits.message) };
    if (Object.keys(limits).some((key) => {
      const field = key as keyof typeof limits;
      return !values[field] || values[field].length > limits[field];
    }) || /[\r\n]/.test(values.name) || !emailPattern.test(values.email)) {
      return { error: "invalid", fields, status: 400 };
    }

    const { RESEND_API_KEY, CONTACT_FROM_EMAIL, CONTACT_TO_EMAIL, CONTACT_RATE_LIMIT } = settings;
    if (!RESEND_API_KEY || !CONTACT_FROM_EMAIL || !CONTACT_TO_EMAIL) return { error: "unavailable", fields, status: 503 };
    stage = "rate limit";
    const { success } = await CONTACT_RATE_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") || "unknown" });
    if (!success) return { error: "rateLimited", fields, status: 429 };

    stage = "send email";
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { authorization: `Bearer ${RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: CONTACT_FROM_EMAIL,
        to: [CONTACT_TO_EMAIL],
        reply_to: values.email,
        subject: "New message from your portfolio",
        text: `Name: ${values.name}\nEmail: ${values.email}\n\n${values.message}`,
      }),
    });
    if (!response.ok) {
      console.error("Contact email provider rejected the request", response.status);
      return { error: "unavailable", fields, status: 502 };
    }
    return { fields: emptyFields, status: 200 };
  } catch (error) {
    console.error("Contact email submission failed", stage, error instanceof Error ? error.name : "unknown error");
    return { error: "unavailable", fields, status: 503 };
  }
}
