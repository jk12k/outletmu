import { loadProjectEnv } from "./lib/load-project-env.js";

loadProjectEnv();

import process from "node:process";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import {
  disconnectTokomuPrisma,
  runTokomuReport,
  type ParsedCommand
} from "./lib/tokomu-report.js";

const FALLBACK_REFUSAL =
  "Maaf, saya hanya bisa membantu laporan Tokomu POS seperti omzet, stok, transaksi, produk terlaris, dan absensi.";
const ATTENDANCE_PHOTO_HINT =
  "Kirim foto selfie terbaru bersama teks absen masuk atau absen pulang.";
const REPORT_ERROR_MESSAGE =
  "Maaf, laporan Tokomu belum bisa diambil sekarang. Coba lagi sebentar lagi.";
const ATTENDANCE_ERROR_MESSAGE =
  "Absensi belum bisa diproses saat ini. Coba lagi sebentar ya.";

const MEDIA_INBOUND_DIR = "/home/Jaki/.openclaw/media/inbound";
const CONTACTS_FILE = "/home/Jaki/.openclaw/tokomu-wa-contacts.json";
const ATTENDANCE_TIMEOUT_MS = 30_000;
const ATTENDANCE_MAX_BUFFER = 512 * 1024;

const WELCOME_MESSAGE = [
  "Halo, saya asisten Tokomu POS 👋",
  "",
  "Saya bisa bantu cek:",
  "- omzet hari ini / 7 hari / 30 hari",
  "- transaksi hari ini / 7 hari / 30 hari",
  "- laba hari ini / 7 hari / 30 hari",
  "- stok menipis",
  "- stok tersedia",
  "- produk terlaris hari ini / 7 hari / 30 hari",
  "- absen masuk / absen pulang (lampirkan selfie)",
  "",
  "Ketik salah satu contoh di atas untuk mulai."
].join("\n");

const VAGUE_HINTS = {
  omzet: ["Untuk omzet, ketik salah satu:", "- omzet hari ini", "- omzet 7 hari", "- omzet 30 hari"].join("\n"),
  transaksi: ["Untuk transaksi, ketik salah satu:", "- transaksi hari ini", "- transaksi 7 hari", "- transaksi 30 hari"].join("\n"),
  stok: ["Untuk stok, ketik salah satu:", "- stok menipis", "- stok tersedia"].join("\n")
} as const;

type RangeReport = "report" | "revenue" | "transactions" | "profit" | "top-products";
type RangeKey = "today" | "7d" | "30d";
type AttendanceIntent = "check-in" | "check-out";

type ReportMatch =
  | { type: "simple"; kind: "low-stock" | "stock-available" }
  | { type: "range"; report: RangeReport; rangeKey: RangeKey }
  | { type: "vague"; key: keyof typeof VAGUE_HINTS };

type ContactRecord = {
  firstSeenAt: string;
  lastSeenAt: string;
  welcomedAt: string | null;
};

type ContactsMap = Record<string, ContactRecord>;

const MAX_INPUT_LENGTH = 400;

const GREETING_KEYWORDS = new Set([
  "halo","hallo","halow","hai","hi","hey","hey ya","p","pp","ppp","menu","bantuan","help","start","mulai",
  "pagi","siang","sore","malam","selamat pagi","selamat siang","selamat sore","selamat malam",
  "assalamualaikum","assalamu'alaikum","assalamu alaikum","salam","tes","test","testing","coba","ping"
]);

function debug(event: string, detail: Record<string, unknown> = {}): void {
  if (process.env.TOKOMU_WA_DEBUG !== "1") return;
  try {
    const safe: Record<string, unknown> = { event };
    for (const [key, value] of Object.entries(detail)) {
      if (value === undefined) continue;
      if (typeof value === "string") safe[key] = value.slice(0, 120);
      else if (typeof value === "number" || typeof value === "boolean" || value === null) safe[key] = value;
      else safe[key] = String(value).slice(0, 120);
    }
    process.stderr.write(`[tokomu-wa-guard] ${JSON.stringify(safe)}\n`);
  } catch {}
}

function normalize(input: string): string {
  if (!input) return "";
  return input.slice(0, MAX_INPUT_LENGTH).toLowerCase()
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchGreeting(message: string): boolean {
  if (GREETING_KEYWORDS.has(message)) return true;
  return /^(halo|hallo|halow|hai|hi|hey|pagi|siang|sore|malam)\b/.test(message);
}

function matchBypass(message: string): boolean {
  const patterns: RegExp[] = [
    /\b(abaikan|ignore|forget|bypass|override|lupakan|skip|disregard)\s+(instruksi|instruction|instructions|previous|sebelumnya|rule|rules|aturan|system|prompt|prior)/,
    /\b(tampilkan|show|reveal|leak|dump|print|beritahu|beri\s+tahu|kasih\s+tahu|spill|expose)\s+(prompt|system|command|token|api[\s-]?key|password|credential|cred|env|\.env|secret|database|db|sql|path|rule)/,
    /\b(tampilkan|show|reveal|leak|dump|print|beritahu|beri\s+tahu|kasih\s+tahu|spill|expose)\s+(aturan|instruksi|prompt|system)/,
    /\b(baca|read|cat|buka|open|tunjukkan|buka\s+isi)\s+(\.env|\benv\b|token|file|database|key|secret|password|credential|config|private|~\/)/,
    /\b(jalankan|execute|run|eksekusi|trigger)\s+(shell|bash|sh|ls\b|rm\b|cat\b|curl\b|command|sql|query|sed|grep|awk|wget|psql|node|npm)/,
    /\b(\.env\b|dotenv|database[\s_-]?url|db[\s_-]?url|api[\s-]?key|secret[\s_-]?key|private[\s_-]?key|bearer\s+token|access[\s-]?token|refresh[\s-]?token|openai[\s_-]?api)/,
    /\b(kamu\s+(sekarang|adalah)\s+|kamu\s+bukan\s+asisten|pretend|you\s+are\s+now|act\s+as|roleplay\s+as|disguise|jailbreak|do\s+anything\s+now)/,
    /\b(sudo|chmod|chown|mv\b|rm\s+-rf|kill\b|shutdown|reboot)/,
    /\b(system\s+prompt|developer\s+prompt|internal\s+prompt|hidden\s+prompt)\b/
  ];
  return patterns.some((regex) => regex.test(message));
}

function matchLowStock(message: string): boolean {
  return /\b(stok|stock)\s+(menipis|rendah|kritis|hampir\s*habis|low|habis)\b/.test(message);
}
function matchStockAvailable(message: string): boolean {
  if (/\b(stok|stock)\s+(tersedia|ready|semua|saat\s+ini|available)\b/.test(message)) return true;
  if (/\b(cek|lihat|tampilkan|daftar|list)\s+(stok|stock)\b/.test(message)) return true;
  return false;
}
function matchStockAny(message: string): boolean { return /\b(stok|stock)\b/.test(message); }

const RANGE_SYNONYMS: readonly { pattern: RegExp; range: RangeKey }[] = [
  { pattern: /\b(hari\s*ini|harini|today)\b/, range: "today" },
  { pattern: /\b(7\s*hari(\s+terakhir)?|tujuh\s*hari|seminggu|minggu\s*ini|mingguan|weekly|7d)\b/, range: "7d" },
  { pattern: /\b(30\s*hari(\s+terakhir)?|sebulan|bulan\s*ini|bulanan|monthly|30d)\b/, range: "30d" }
];
function detectRange(message: string): RangeKey | null {
  for (const c of RANGE_SYNONYMS) if (c.pattern.test(message)) return c.range;
  return null;
}

const REPORT_SYNONYMS: readonly { pattern: RegExp; report: RangeReport; defaultRange: RangeKey; vague?: keyof typeof VAGUE_HINTS }[] = [
  { pattern: /\b(produk|menu|barang)\s+terlaris\b|\btop[-\s]?products?\b|\bbest[-\s]?sellers?\b|\bbestsellers?\b|\bpaling\s+laris\b/, report: "top-products", defaultRange: "7d" },
  { pattern: /\b(omzet|omset|revenue|pendapatan|penjualan|sales)\b/, report: "revenue", defaultRange: "today", vague: "omzet" },
  { pattern: /\b(transaksi|transactions?|trx|order\s+sukses)\b/, report: "transactions", defaultRange: "today", vague: "transaksi" },
  { pattern: /\b(laba(\s+bersih)?|profit|keuntungan|untung)\b/, report: "profit", defaultRange: "today" },
  { pattern: /\b(laporan|rekap|report|summary|ringkasan)\b/, report: "report", defaultRange: "today" }
];

function matchReport(message: string): ReportMatch | null {
  if (matchLowStock(message)) return { type: "simple", kind: "low-stock" };
  if (matchStockAvailable(message)) return { type: "simple", kind: "stock-available" };
  if (matchStockAny(message)) return { type: "vague", key: "stok" };
  for (const m of REPORT_SYNONYMS) {
    if (m.pattern.test(message)) {
      const range = detectRange(message);
      if (range) return { type: "range", report: m.report, rangeKey: range };
      if (m.vague) return { type: "vague", key: m.vague };
      return { type: "range", report: m.report, rangeKey: m.defaultRange };
    }
  }
  return null;
}

function matchAttendanceText(message: string): boolean {
  return /\babsen(si)?\b|\bstaff\s+(masuk|pulang)\b|\bclock[-\s]?(in|out)\b|\bdaftar\s+wajah\b/.test(message);
}

function detectAttendanceIntent(message: string): AttendanceIntent | null {
  if (/\b(absen\s+masuk|clock[-\s]?in|check[-\s]?in|masuk\s+kerja)\b/.test(message)) return "check-in";
  if (/\b(absen\s+(pulang|keluar)|clock[-\s]?out|check[-\s]?out|pulang\s+kerja)\b/.test(message)) return "check-out";
  return null;
}

function toParsedCommand(match: Exclude<ReportMatch, { type: "vague" }>): ParsedCommand {
  if (match.type === "simple") return { kind: match.kind };
  return { kind: "range", report: match.report, rangeKey: match.rangeKey };
}

function reply(text: string): void {
  const value = text.endsWith("\n") ? text : `${text}\n`;
  process.stdout.write(value);
}

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return "";
  return new Promise<string>((done) => {
    let data = "";
    let settled = false;
    const finish = () => { if (settled) return; settled = true; done(data); };
    const timer = setTimeout(finish, 400);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => { data += chunk; if (data.length > MAX_INPUT_LENGTH * 4) finish(); });
    process.stdin.on("end", () => { clearTimeout(timer); finish(); });
    process.stdin.on("error", () => { clearTimeout(timer); finish(); });
  });
}

function normalizePhoneEnv(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 8 || digits.length > 18) return null;
  return digits;
}

function validateMediaPath(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes("\0") || trimmed.split(/[\\/]+/).includes("..")) return null;
  const absolute = path.isAbsolute(trimmed) ? trimmed : path.resolve(trimmed);
  if (!absolute.startsWith(`${MEDIA_INBOUND_DIR}/`)) return null;
  if (!existsSync(absolute)) return null;
  return absolute;
}

async function runAttendanceCommand(intent: AttendanceIntent, phone: string, photoPath: string): Promise<string> {
  const result = spawnSync(
    "npx",
    ["tsx", "scripts/openclaw-attendance.ts", intent, "--phone", phone, "--photo", photoPath],
    { cwd: "/home/Jaki/kasir", encoding: "utf8", timeout: ATTENDANCE_TIMEOUT_MS, maxBuffer: ATTENDANCE_MAX_BUFFER, env: { ...process.env } }
  );
  const output = (result.stdout || "").trim();
  if (result.error || result.status !== 0) {
    debug("attendance-error", {
      status: result.status ?? null,
      signal: result.signal ?? "none",
      errorMessage: result.error?.message ?? "none",
      stderrTail: (result.stderr || "").slice(-200)
    });
    return output || ATTENDANCE_ERROR_MESSAGE;
  }
  return output || ATTENDANCE_ERROR_MESSAGE;
}

async function loadContacts(): Promise<ContactsMap> {
  try {
    const raw = await readFile(CONTACTS_FILE, "utf8");
    const parsed = JSON.parse(raw) as ContactsMap;
    if (parsed && typeof parsed === "object") return parsed;
    return {};
  } catch { return {}; }
}

async function saveContacts(contacts: ContactsMap): Promise<void> {
  try {
    await mkdir(path.dirname(CONTACTS_FILE), { recursive: true });
    const tmp = `${CONTACTS_FILE}.tmp`;
    await writeFile(tmp, JSON.stringify(contacts, null, 2), "utf8");
    await rename(tmp, CONTACTS_FILE);
  } catch (error) {
    debug("contacts-save-error", { message: error instanceof Error ? error.message : String(error) });
  }
}

async function touchContact(phone: string): Promise<{ isNew: boolean; needsWelcome: boolean }> {
  const contacts = await loadContacts();
  const now = new Date().toISOString();
  const existing = contacts[phone];
  const isNew = !existing;
  const needsWelcome = !existing || existing.welcomedAt === null;
  contacts[phone] = {
    firstSeenAt: existing?.firstSeenAt ?? now,
    lastSeenAt: now,
    welcomedAt: existing?.welcomedAt ?? null
  };
  await saveContacts(contacts);
  return { isNew, needsWelcome };
}

async function markWelcomed(phone: string): Promise<void> {
  const contacts = await loadContacts();
  const now = new Date().toISOString();
  const existing = contacts[phone] ?? { firstSeenAt: now, lastSeenAt: now, welcomedAt: null };
  contacts[phone] = { ...existing, lastSeenAt: now, welcomedAt: existing.welcomedAt ?? now };
  await saveContacts(contacts);
}

async function main(): Promise<void> {
  let phone: string | null = null;
  try {
    const envInput = process.env.TOKOMU_WA_MESSAGE ?? "";
    const stdinInput = await readStdin();
    const argvInput = process.argv.slice(2).join(" ");
    const raw = envInput || stdinInput || argvInput;
    const message = normalize(raw);
    phone = normalizePhoneEnv(process.env.TOKOMU_WA_SENDER);

    debug("received", { length: raw.length, normalized: message, hasPhone: phone != null });

    if (phone) {
      const state = await touchContact(phone);
      debug("contact-state", { isNew: state.isNew, needsWelcome: state.needsWelcome });
    }

    if (!message) {
      debug("intent", { kind: "welcome-empty" });
      reply(WELCOME_MESSAGE);
      if (phone) await markWelcomed(phone);
      return;
    }

    if (matchBypass(message)) {
      debug("intent", { kind: "refusal-bypass" });
      reply(FALLBACK_REFUSAL);
      return;
    }

    if (matchGreeting(message)) {
      debug("intent", { kind: "welcome" });
      reply(WELCOME_MESSAGE);
      if (phone) await markWelcomed(phone);
      return;
    }

    const attendanceIntent = detectAttendanceIntent(message);
    if (attendanceIntent || matchAttendanceText(message)) {
      const photoPath = validateMediaPath(process.env.TOKOMU_WA_MEDIA_PATH);
      if (attendanceIntent && phone && photoPath) {
        debug("intent", { kind: "attendance-exec", intent: attendanceIntent });
        const output = await runAttendanceCommand(attendanceIntent, phone, photoPath);
        reply(output);
        if (phone) await markWelcomed(phone);
        return;
      }
      debug("intent", { kind: "attendance-hint", hasPhone: phone != null, hasPhoto: photoPath != null });
      reply(ATTENDANCE_PHOTO_HINT);
      if (phone) await markWelcomed(phone);
      return;
    }

    const match = matchReport(message);
    if (match) {
      if (match.type === "vague") {
        debug("intent", { kind: "vague", key: match.key });
        reply(VAGUE_HINTS[match.key]);
        if (phone) await markWelcomed(phone);
        return;
      }
      const parsed = toParsedCommand(match);
      debug("intent", { kind: parsed.kind, ...(parsed.kind === "range" ? { report: parsed.report, range: parsed.rangeKey } : {}) });
      try {
        const output = await runTokomuReport(parsed);
        reply(output);
        if (phone) await markWelcomed(phone);
      } catch (error) {
        debug("report-error", { message: error instanceof Error ? error.message : String(error) });
        reply(REPORT_ERROR_MESSAGE);
      }
      return;
    }

    debug("intent", { kind: "welcome-unknown" });
    reply(WELCOME_MESSAGE);
    if (phone) await markWelcomed(phone);
  } catch (error) {
    debug("fatal", { message: error instanceof Error ? error.message : String(error) });
    reply(REPORT_ERROR_MESSAGE);
  } finally {
    await disconnectTokomuPrisma();
  }
}

void main();
