import { existsSync, realpathSync, statSync } from "fs";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

export const DEFAULT_ATTENDANCE_TIMEZONE = "Asia/Jakarta";
// 0.45 is intentionally conservative for face-api style Euclidean descriptors,
// reducing false accepts for attendance even if it may reject unclear captures.
export const FACE_MATCH_THRESHOLD = 0.45;

export const FACE_ATTENDANCE_PHOTO_DIR = path.join(process.cwd(), ".attendance-photos");
export const OPENCLAW_ATTENDANCE_MEDIA_DIR = "/home/Jaki/.openclaw/media/inbound";

const minDescriptorLength = 16;
const maxDescriptorLength = 2048;
const maxPhotoBytes = 4 * 1024 * 1024;
const allowedPhotoExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const dataUrlMimeToExtension: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};

export const faceMessages = {
  noFace: "Wajah tidak terdeteksi. Pastikan wajah terlihat jelas.",
  multipleFaces: "Terdeteksi lebih dari satu wajah. Pastikan hanya satu wajah di kamera.",
  mismatch: "Wajah tidak cocok dengan data staff terdaftar.",
  missingStaffFace: "Data wajah staff belum terdaftar. Hubungi owner/manager.",
  checkInSuccess: "Absensi masuk berhasil.",
  checkOutSuccess: "Absensi pulang berhasil.",
  checkOutMismatch: "Absensi pulang gagal. Wajah tidak cocok.",
  photoForbidden: "Anda tidak punya akses untuk melihat foto absensi.",
  noActiveCheckIn: "Belum ada absensi masuk aktif.",
  alreadyCompleted: "Absensi hari ini sudah selesai.",
  alreadyCheckedIn: "Sudah absen masuk hari ini."
} as const;

export type FaceCaptureValidation =
  | { ok: true; descriptor: number[] }
  | { ok: false; message: string };

export function normalizeFaceDescriptor(value: unknown) {
  if (!Array.isArray(value)) return null;
  if (value.length < minDescriptorLength || value.length > maxDescriptorLength) return null;

  const descriptor = value.map((entry) => (typeof entry === "number" ? entry : Number(entry)));
  if (descriptor.some((entry) => !Number.isFinite(entry))) return null;

  return descriptor;
}

export function validateFaceCapture(input: { descriptor: unknown; faceCount?: unknown }): FaceCaptureValidation {
  const descriptor = normalizeFaceDescriptor(input.descriptor);
  const faceCount = normalizeFaceCount(input.faceCount, descriptor ? 1 : 0);

  if (faceCount < 1 || !descriptor) {
    return { ok: false, message: faceMessages.noFace };
  }

  if (faceCount > 1) {
    return { ok: false, message: faceMessages.multipleFaces };
  }

  return { ok: true, descriptor };
}

export function verifyFaceDescriptor(staffDescriptorValue: unknown, capturedDescriptor: number[]) {
  const staffDescriptor = normalizeFaceDescriptor(staffDescriptorValue);
  if (!staffDescriptor) {
    return { ok: false as const, reason: "missing" as const, distance: null };
  }

  if (staffDescriptor.length !== capturedDescriptor.length) {
    return { ok: false as const, reason: "mismatch" as const, distance: Number.POSITIVE_INFINITY };
  }

  const distance = calculateEuclideanDistance(staffDescriptor, capturedDescriptor);
  return {
    ok: distance <= FACE_MATCH_THRESHOLD,
    reason: distance <= FACE_MATCH_THRESHOLD ? ("matched" as const) : ("mismatch" as const),
    distance
  };
}

export function calculateEuclideanDistance(first: number[], second: number[]) {
  let sum = 0;
  for (let index = 0; index < first.length; index += 1) {
    const delta = first[index] - second[index];
    sum += delta * delta;
  }

  return Math.sqrt(sum);
}

export function parseAttendancePhotoDataUrl(value: unknown) {
  if (typeof value !== "string") return null;

  const match = value.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;

  const mimeType = match[1];
  const extension = dataUrlMimeToExtension[mimeType];
  if (!extension) return null;

  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length || buffer.length > maxPhotoBytes) return null;

  return { buffer, mimeType, extension };
}

export async function saveFaceAttendancePhoto({
  photoDataUrl,
  outletId,
  attendanceId,
  type,
  timestamp,
  timezone
}: {
  photoDataUrl: unknown;
  outletId: string;
  attendanceId: string;
  type: "CHECK_IN" | "CHECK_OUT";
  timestamp: Date;
  timezone: string;
}) {
  const parsed = parseAttendancePhotoDataUrl(photoDataUrl);
  if (!parsed) return null;

  const dateKey = getLocalDateKey(timestamp, timezone);
  const directory = path.join(FACE_ATTENDANCE_PHOTO_DIR, safePathSegment(outletId), dateKey);
  await mkdir(directory, { recursive: true });

  const fileName = `${type.toLowerCase()}-${safePathSegment(attendanceId)}.${parsed.extension}`;
  const photoPath = path.join(directory, fileName);
  await writeFile(photoPath, parsed.buffer, { flag: "wx" });

  return photoPath;
}

export async function readAllowedAttendancePhoto(photoPath: string | null | undefined) {
  const resolved = resolveAllowedAttendancePhotoPath(photoPath);
  if (!resolved) return null;

  const bytes = await readFile(resolved);
  return {
    bytes,
    mimeType: getMimeTypeForPath(resolved)
  };
}

export function resolveAllowedAttendancePhotoPath(photoPath: string | null | undefined) {
  if (!photoPath) return null;
  const requestedPath = path.resolve(photoPath);
  if (!existsSync(requestedPath)) return null;

  const realPhoto = realpathSync.native(requestedPath);
  const extension = path.extname(realPhoto).toLowerCase();
  const stats = statSync(realPhoto);
  if (!stats.isFile() || stats.size <= 0 || stats.size > maxPhotoBytes || !allowedPhotoExtensions.has(extension)) return null;

  const allowedRoots = [FACE_ATTENDANCE_PHOTO_DIR, OPENCLAW_ATTENDANCE_MEDIA_DIR];
  const isAllowed = allowedRoots.some((root) => {
    if (!existsSync(root)) return false;
    const realRoot = realpathSync.native(root);
    return realPhoto.startsWith(`${realRoot}${path.sep}`);
  });

  return isAllowed ? realPhoto : null;
}

export function getLocalDayRange(date: Date, timezone: string) {
  const dateKey = getLocalDateKey(date, timezone);
  const nextDateKey = addDaysToDateKey(dateKey, 1);

  return {
    start: localDateKeyToUtcStart(dateKey, timezone),
    end: localDateKeyToUtcStart(nextDateKey, timezone)
  };
}

export function normalizeTimezone(timezone?: string | null) {
  const value = timezone || DEFAULT_ATTENDANCE_TIMEZONE;

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return value;
  } catch {
    return DEFAULT_ATTENDANCE_TIMEZONE;
  }
}

export function formatFaceDistance(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(3) : null;
}

function normalizeFaceCount(value: unknown, fallback: number) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(0, Math.trunc(numeric));
}

function getLocalDateKey(date: Date, timezone: string) {
  const parts = getLocalDateTimeParts(date, timezone);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function localDateKeyToUtcStart(dateKey: string, timezone: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return zonedDateTimeToUtc(year, month, day, 0, 0, 0, timezone);
}

function zonedDateTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, second: number, timezone: string) {
  const targetUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  let result = new Date(targetUtcMs);

  for (let index = 0; index < 3; index += 1) {
    const parts = getLocalDateTimeParts(result, timezone);
    const asUtcMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const diff = asUtcMs - targetUtcMs;
    if (diff === 0) break;
    result = new Date(result.getTime() - diff);
  }

  return result;
}

function getLocalDateTimeParts(date: Date, timezone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: normalizeTimezone(timezone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second)
  };
}

function addDaysToDateKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day));
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function safePathSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function getMimeTypeForPath(filePath: string) {
  const extension = path.extname(filePath).toLowerCase();
  if (extension === ".png") return "image/png";
  if (extension === ".webp") return "image/webp";
  return "image/jpeg";
}
