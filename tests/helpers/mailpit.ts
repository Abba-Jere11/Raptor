const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

export type MailpitMessage = {
  ID: string;
  Subject: string;
  To: Array<{ Address: string }>;
  Snippet: string;
};

export async function mailpitMessages(): Promise<{ messages: MailpitMessage[] }> {
  const response = await fetch(`${MAILPIT}/api/v1/messages`);
  if (!response.ok) throw new Error(`Mailpit answered ${response.status}`);
  return (await response.json()) as { messages: MailpitMessage[] };
}

export async function waitForMail(predicate: (message: MailpitMessage) => boolean, timeoutMs = 30_000): Promise<MailpitMessage> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const { messages } = await mailpitMessages();
    const hit = messages.find(predicate);
    if (hit) return hit;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Mailpit never received the expected message");
}
