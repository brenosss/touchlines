const DATA_DIR = new URL("../../Data", import.meta.url).pathname;
const LOG_PATH = `${DATA_DIR}/email-log.json`;

interface LoggedEmail {
  timestamp: string;
  email:     string;
  code:      string;
  subject:   string;
  body:      string;
}

export async function logLoginCodeEmail(email: string, code: string): Promise<void> {
  const entry: LoggedEmail = {
    timestamp: new Date().toISOString(),
    email,
    code,
    subject:   "Your TouchLines login code",
    body:      `Your login code is ${code}. It expires in 10 minutes.`,
  };

  console.log(`[email] ${email} → code ${code}`);

  let existing: LoggedEmail[] = [];
  const file = Bun.file(LOG_PATH);
  if (await file.exists()) {
    try {
      existing = (await file.json()) as LoggedEmail[];
      if (!Array.isArray(existing)) existing = [];
    } catch {
      existing = [];
    }
  }
  existing.push(entry);
  await Bun.write(LOG_PATH, JSON.stringify(existing, null, 2));
}
