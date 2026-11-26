import { constants, existsSync, realpathSync, statSync } from "fs";
import { copyFile, mkdir, readFile } from "fs/promises";
import { createRequire } from "module";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { AttendanceSource, AttendanceStatus, AttendanceType, AttendanceVerificationStatus, Role } from "@prisma/client";
import { calculateAttendanceTiming } from "../src/lib/attendance-schedule";
import {
  FACE_ATTENDANCE_PHOTO_DIR,
  getLocalDayRange,
  normalizeFaceDescriptor,
  normalizeTimezone
} from "../src/lib/attendance-face";
import { normalizeWhatsappPhone } from "../src/lib/phone";
import { prisma } from "../src/lib/prisma";

const require = createRequire(import.meta.url);
const sharp = require("sharp") as typeof import("sharp");

const MEDIA_INBOUND_DIR = "/home/Jaki/.openclaw/media/inbound";
const ALLOWED_PHOTO_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const ALLOWED_SHARP_FORMATS = new Set(["jpeg", "png", "webp"]);
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const FACE_DETECTION_MIN_SCORE = 0.75;
const WHATSAPP_FACE_MATCH_OPTIONS = { order: 2, multiplier: 25, min: 0.2, max: 0.8 };
const WHATSAPP_FACE_MATCH_SIMILARITY_THRESHOLD = 0.75;

const whatsappMessages = {
  missingPhoto: "Kirim foto selfie terbaru bersama teks absen masuk atau absen pulang.",
  unknownPhone: "Nomor WhatsApp belum terdaftar sebagai staff Tokomu.",
  missingFaceTemplate: "Data wajah belum terdaftar. Silakan daftar wajah terlebih dahulu.",
  checkInSubmitted: "Absen masuk terkirim ✅ Menunggu verifikasi admin.",
  checkOutSubmitted: "Absen pulang terkirim ✅ Menunggu verifikasi admin.",
  registerSuccess: "Data wajah berhasil disimpan ✅",
  noFace: "Wajah tidak terdeteksi. Coba ambil foto ulang di tempat yang lebih terang.",
  multipleFaces: "Pastikan hanya satu wajah terlihat di foto.",
  qualityFailed: "Verifikasi wajah gagal. Coba kirim selfie ulang dengan wajah jelas dan pencahayaan cukup.",
  mismatch: "Verifikasi wajah gagal. Pastikan yang absen adalah staff yang terdaftar dan foto wajah terlihat jelas.",
  noActiveCheckIn: "Belum ada absen masuk aktif untuk nomor ini.",
  alreadyCheckedIn: "Absen masuk sudah tercatat. Silakan absen pulang jika jam kerja sudah selesai.",
  alreadyCheckedOut: "Absensi hari ini sudah selesai.",
  unavailable: "Absensi Tokomu belum bisa diproses saat ini. Coba lagi sebentar ya."
} as const;

type AttendanceCommand = "check-in" | "check-out";

type ParsedCommand =
  | {
      kind: AttendanceCommand;
      phone: string;
      timestamp: Date;
      photoPath: string;
    }
  | {
      kind: "register-face";
      phone: string;
      timestamp: Date;
      photoPath: string;
      label: string | null;
    }
  | {
      kind: "debug-compare";
      photoAPath: string;
      photoBPath: string;
    }
  | {
      kind: "debug-template";
      phone: string;
      photoPath: string;
    }
  | {
      kind: "status";
      phone: string;
    }
  | { kind: "help" }
  | { kind: "invalid-photo" }
  | null;

type FaceTemplate = {
  id: string;
  label: string | null;
  descriptor: number[];
};

type FaceTemplateMatch = {
  template: FaceTemplate;
  distance: number;
  similarity: number;
};

type FaceTemplateMatchResult =
  | { ok: true; reason: "matched"; best: FaceTemplateMatch }
  | { ok: false; reason: "mismatch"; best: FaceTemplateMatch }
  | { ok: false; reason: "missing-template" };

type HumanMatchOptions = {
  order?: number;
  multiplier?: number;
  min?: number;
  max?: number;
};

type HumanMatch = {
  distance: (first: number[], second: number[], options?: HumanMatchOptions) => number;
  similarity: (first: number[], second: number[], options?: HumanMatchOptions) => number;
};

type HumanModule = {
  Human: new (config: Record<string, unknown>) => HumanInstance;
};

type HumanInstance = {
  tf: {
    ready: () => Promise<void>;
    tensor3d: (values: Uint8Array, shape: [number, number, number], dtype: "int32") => HumanTensor;
    dispose: (tensor: HumanTensor) => void;
  };
  match: HumanMatch;
  load: () => Promise<void>;
  detect: (tensor: HumanTensor) => Promise<HumanDetectionResult>;
};

type HumanTensor = {
  dispose?: () => void;
};

type HumanDetectionResult = {
  face?: Array<{
    embedding?: number[];
    score?: number;
  }>;
};

let humanInstance: Promise<HumanInstance> | null = null;

main()
  .catch((error) => {
    console.log(whatsappMessages.unavailable);
    if (process.env.TOKOMU_ATTENDANCE_DEBUG === "1") {
      console.error(error);
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

async function main() {
  const command = parseCommand(process.argv.slice(2));

  if (!command || command.kind === "help") {
    console.log(buildHelpMessage());
    process.exitCode = command ? 0 : 1;
    return;
  }

  if (command.kind === "invalid-photo") {
    console.log(whatsappMessages.missingPhoto);
    process.exitCode = 1;
    return;
  }

  if (command.kind === "debug-compare") {
    await runDebugCompare(command.photoAPath, command.photoBPath);
    return;
  }

  if (command.kind === "debug-template") {
    await runDebugTemplateCompare(command.phone, command.photoPath);
    return;
  }

  if (command.kind === "status") {
    await runStatus(command.phone);
    return;
  }

  const staff = await findStaffByPhone(command.phone);
  if (staff.status === "unknown") {
    console.log(whatsappMessages.unknownPhone);
    return;
  }

  if (staff.status === "ambiguous") {
    console.log("Nomor WhatsApp terdaftar di lebih dari satu staff. Minta admin cek data staff Tokomu.");
    return;
  }

  const timezone = normalizeTimezone(staff.member.outlet.timezone);

  if (command.kind === "register-face") {
    const faceCapture = await extractFaceDescriptor(command.photoPath);
    if (!faceCapture.ok) {
      console.log(faceCapture.message);
      process.exitCode = 1;
      return;
    }

    await registerStaffFaceTemplate({
      staff: staff.member,
      descriptor: faceCapture.descriptor,
      label: command.label
    });

    console.log(whatsappMessages.registerSuccess);
    return;
  }

  const dayRange = getLocalDayRange(command.timestamp, timezone);
  const attendanceType = command.kind === "check-in" ? AttendanceType.CHECK_IN : AttendanceType.CHECK_OUT;

  const existingCheckIn = await prisma.attendanceLog.findFirst({
    where: {
      outletId: staff.member.outletId,
      staffId: staff.member.id,
      type: AttendanceType.CHECK_IN,
      status: AttendanceStatus.VALID,
      deletedAt: null,
      messageTimestamp: { gte: dayRange.start, lt: dayRange.end }
    },
    orderBy: { messageTimestamp: "desc" }
  });

  const existingCheckOut = existingCheckIn
    ? await prisma.attendanceLog.findFirst({
        where: {
          outletId: staff.member.outletId,
          staffId: staff.member.id,
          type: AttendanceType.CHECK_OUT,
          status: AttendanceStatus.VALID,
          deletedAt: null,
          messageTimestamp: { gte: existingCheckIn.messageTimestamp, lt: dayRange.end },
          OR: [{ matchedAttendanceId: existingCheckIn.id }, { matchedAttendanceId: null }]
        },
        orderBy: { messageTimestamp: "desc" }
      })
    : null;

  if (attendanceType === AttendanceType.CHECK_IN && existingCheckIn) {
    console.log(whatsappMessages.alreadyCheckedIn);
    return;
  }

  if (attendanceType === AttendanceType.CHECK_OUT && !existingCheckIn) {
    console.log(whatsappMessages.noActiveCheckIn);
    return;
  }

  if (attendanceType === AttendanceType.CHECK_OUT && existingCheckOut) {
    console.log(whatsappMessages.alreadyCheckedOut);
    return;
  }

  const photoValidation = await validateAttendancePhoto(command.photoPath);
  if (!photoValidation.ok) {
    console.log(photoValidation.message);
    process.exitCode = 1;
    return;
  }

  const timing = calculateAttendanceTiming({
    type: attendanceType,
    timestamp: command.timestamp,
    timezone,
    clockInTime: staff.member.outlet.attendanceClockInTime,
    clockOutTime: staff.member.outlet.attendanceClockOutTime,
    lateToleranceMinutes: staff.member.outlet.attendanceLateToleranceMinutes
  });

  if (attendanceType === AttendanceType.CHECK_OUT) {
    if (!existingCheckIn) {
      console.log(whatsappMessages.noActiveCheckIn);
      process.exitCode = 1;
      return;
    }

    const photoPath = await saveWhatsAppAttendancePhoto({
      sourcePhotoPath: command.photoPath,
      outletId: staff.member.outletId,
      timestamp: command.timestamp,
      timezone,
      type: AttendanceType.CHECK_OUT
    });

    await prisma.attendanceLog.create({
      data: {
        outletId: staff.member.outletId,
        staffId: staff.member.id,
        userId: staff.member.userId,
        type: AttendanceType.CHECK_OUT,
        source: AttendanceSource.WHATSAPP_OPENCLAW,
        photoPath,
        faceVerified: false,
        whatsappPhone: command.phone,
        matchedAttendanceId: existingCheckIn.id,
        verificationStatus: AttendanceVerificationStatus.PENDING,
        lateStatus: timing.lateStatus,
        scheduledClockInMinutes: timing.scheduledClockInMinutes,
        scheduledClockOutMinutes: timing.scheduledClockOutMinutes,
        messageTimestamp: command.timestamp,
        status: AttendanceStatus.VALID
      }
    });

    console.log(whatsappMessages.checkOutSubmitted);
    return;
  }

  const photoPath = await saveWhatsAppAttendancePhoto({
    sourcePhotoPath: command.photoPath,
    outletId: staff.member.outletId,
    timestamp: command.timestamp,
    timezone,
    type: AttendanceType.CHECK_IN
  });

  await prisma.attendanceLog.create({
    data: {
      outletId: staff.member.outletId,
      staffId: staff.member.id,
      userId: staff.member.userId,
      type: AttendanceType.CHECK_IN,
      source: AttendanceSource.WHATSAPP_OPENCLAW,
      photoPath,
      faceVerified: false,
      whatsappPhone: command.phone,
      verificationStatus: AttendanceVerificationStatus.PENDING,
      lateStatus: timing.lateStatus,
      scheduledClockInMinutes: timing.scheduledClockInMinutes,
      scheduledClockOutMinutes: timing.scheduledClockOutMinutes,
      messageTimestamp: command.timestamp,
      status: AttendanceStatus.VALID
    }
  });

  console.log(whatsappMessages.checkInSubmitted);
}

function parseCommand(args: string[]): ParsedCommand {
  const [kind] = args;
  if (!kind || kind === "help" || kind === "--help" || kind === "-h") return { kind: "help" };
  if (kind === "status") {
    const phone = normalizeWhatsappPhone(readFlag(args, "phone"));
    if (phone.length < 8 || phone.length > 18) return null;
    return { kind, phone };
  }

  if (kind === "debug-compare") {
    const phone = normalizeWhatsappPhone(readFlag(args, "phone"));
    const photoInput = readFlag(args, "photo");
    if (phone && photoInput) {
      try {
        return {
          kind: "debug-template",
          phone,
          photoPath: resolveSafePhotoPath(photoInput)
        };
      } catch {
        return { kind: "invalid-photo" };
      }
    }

    const photoAInput = readFlag(args, "photo-a");
    const photoBInput = readFlag(args, "photo-b");
    if (!photoAInput || !photoBInput) return { kind: "invalid-photo" };

    try {
      return {
        kind,
        photoAPath: resolveSafePhotoPath(photoAInput),
        photoBPath: resolveSafePhotoPath(photoBInput)
      };
    } catch {
      return { kind: "invalid-photo" };
    }
  }

  if (kind === "register-face" || kind === "daftar-wajah") {
    const phone = normalizeWhatsappPhone(readFlag(args, "phone"));
    if (phone.length < 8 || phone.length > 18) return null;

    const timestampInput = readFlag(args, "timestamp");
    const timestamp = timestampInput ? new Date(timestampInput) : new Date();
    if (Number.isNaN(timestamp.getTime())) return null;

    const photoInput = readFlag(args, "photo");
    if (!photoInput) return { kind: "invalid-photo" };

    try {
      return {
        kind: "register-face",
        phone,
        timestamp,
        photoPath: resolveSafePhotoPath(photoInput),
        label: normalizeTemplateLabel(readFlag(args, "label"))
      };
    } catch {
      return { kind: "invalid-photo" };
    }
  }

  if (kind !== "check-in" && kind !== "check-out") return null;

  const phone = normalizeWhatsappPhone(readFlag(args, "phone"));
  if (phone.length < 8 || phone.length > 18) return null;

  const timestampInput = readFlag(args, "timestamp");
  const timestamp = timestampInput ? new Date(timestampInput) : new Date();
  if (Number.isNaN(timestamp.getTime())) return null;

  const photoInput = readFlag(args, "photo");
  if (!photoInput) return { kind: "invalid-photo" };

  try {
    return {
      kind,
      phone,
      timestamp,
      photoPath: resolveSafePhotoPath(photoInput)
    };
  } catch {
    return { kind: "invalid-photo" };
  }
}

function readFlag(args: string[], name: string) {
  const index = args.indexOf(`--${name}`);
  if (index === -1) return null;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) return null;
  return value;
}

function resolveSafePhotoPath(photoPath: string) {
  if (photoPath.includes("\0") || photoPath.split(/[\\/]+/).includes("..")) {
    throw new Error("Unsafe photo path.");
  }

  if (!existsSync(MEDIA_INBOUND_DIR)) {
    throw new Error("Media inbound directory is unavailable.");
  }

  const expandedPhotoPath = photoPath.startsWith("~/") ? path.join("/home/Jaki", photoPath.slice(2)) : photoPath;
  const requestedPath = path.resolve(expandedPhotoPath);
  const realBase = realpathSync.native(MEDIA_INBOUND_DIR);

  if (!existsSync(requestedPath)) {
    throw new Error("Photo is unavailable.");
  }

  const realPhoto = realpathSync.native(requestedPath);
  const stats = statSync(realPhoto);
  const extension = path.extname(realPhoto).toLowerCase();
  const isInsideInbound = realPhoto.startsWith(`${realBase}${path.sep}`);

  if (!isInsideInbound || !stats.isFile() || stats.size <= 0 || stats.size > MAX_PHOTO_BYTES || !ALLOWED_PHOTO_EXTENSIONS.has(extension)) {
    throw new Error("Photo is not allowed.");
  }

  return realPhoto;
}

async function extractFaceDescriptor(photoPath: string) {
  const metadata = await sharp(photoPath).metadata();
  if (!metadata.format || !ALLOWED_SHARP_FORMATS.has(metadata.format)) {
    return { ok: false as const, message: whatsappMessages.missingPhoto };
  }

  const human = await getHuman();
  const { data, info } = await sharp(photoPath).rotate().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const channels = info.channels;
  if (channels !== 3) {
    return { ok: false as const, message: whatsappMessages.missingPhoto };
  }

  const tensor = human.tf.tensor3d(new Uint8Array(data), [info.height, info.width, channels], "int32");
  try {
    const result = await human.detect(tensor);
    const faces = result.face ?? [];

    if (!faces.length) {
      return { ok: false as const, message: whatsappMessages.noFace };
    }

    if (faces.length > 1) {
      return { ok: false as const, message: whatsappMessages.multipleFaces };
    }

    const score = Number(faces[0]?.score);
    if (!Number.isFinite(score) || score < FACE_DETECTION_MIN_SCORE) {
      return { ok: false as const, message: whatsappMessages.qualityFailed };
    }

    const descriptor = normalizeFaceDescriptor(faces[0]?.embedding);
    if (!descriptor) {
      return { ok: false as const, message: whatsappMessages.qualityFailed };
    }

    return {
      ok: true as const,
      descriptor: descriptor.map((entry) => Number(entry.toFixed(6))),
      score
    };
  } finally {
    human.tf.dispose(tensor);
    tensor.dispose?.();
  }
}

async function validateAttendancePhoto(photoPath: string) {
  const metadata = await sharp(photoPath).metadata();
  if (!metadata.format || !ALLOWED_SHARP_FORMATS.has(metadata.format)) {
    return { ok: false as const, message: whatsappMessages.missingPhoto };
  }

  return { ok: true as const };
}

async function getHuman() {
  if (!humanInstance) {
    humanInstance = createHuman();
  }

  return humanInstance;
}

async function createHuman() {
  patchFileFetch();

  const humanPackageDir = path.dirname(path.dirname(require.resolve("@vladmandic/human")));
  const humanDistPath = path.join(humanPackageDir, "dist", "human.node-wasm.js");
  const modelsDir = path.join(humanPackageDir, "models");
  const wasmDir = path.join(process.cwd(), "node_modules", "@tensorflow", "tfjs-backend-wasm", "dist");
  const Human = require(humanDistPath) as HumanModule;

  const human = new Human.Human({
    backend: "wasm",
    modelBasePath: `${pathToFileURL(modelsDir).href}/`,
    wasmPath: wasmDir,
    debug: false,
    face: {
      enabled: true,
      detector: {
        maxDetected: 5,
        minConfidence: 0.35
      },
      mesh: { enabled: false },
      description: { enabled: true },
      emotion: { enabled: false },
      iris: { enabled: false },
      antispoof: { enabled: false },
      liveness: { enabled: false }
    },
    body: { enabled: false },
    hand: { enabled: false },
    gesture: { enabled: false },
    object: { enabled: false },
    segmentation: { enabled: false }
  });

  await human.tf.ready();
  await human.load();
  return human;
}

function patchFileFetch() {
  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("file://")) {
      const bytes = await readFile(fileURLToPath(url));
      return new Response(bytes, { status: 200 });
    }

    return originalFetch(input, init);
  };
}

async function saveWhatsAppAttendancePhoto({
  sourcePhotoPath,
  outletId,
  timestamp,
  timezone,
  type
}: {
  sourcePhotoPath: string;
  outletId: string;
  timestamp: Date;
  timezone: string;
  type: AttendanceType;
}) {
  const directory = path.join(FACE_ATTENDANCE_PHOTO_DIR, safePathSegment(outletId), getLocalDateKey(timestamp, timezone));
  await mkdir(directory, { recursive: true });

  const extension = path.extname(sourcePhotoPath).toLowerCase();
  const fileName = `${type.toLowerCase()}-whatsapp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${extension}`;
  const targetPath = path.join(directory, fileName);

  await copyFile(sourcePhotoPath, targetPath, constants.COPYFILE_EXCL);
  return targetPath;
}

async function findStaffByPhone(phone: string) {
  const matches = await findStaffMatchesByPhone(phone);
  if (!matches.length) return { status: "unknown" as const };
  if (matches.length > 1) return { status: "ambiguous" as const };
  return { status: "found" as const, member: matches[0].member };
}

async function findStaffMatchesByPhone(phone: string, options: { includeInactive?: boolean } = {}) {
  const members = await prisma.outletMember.findMany({
    where: {
      whatsappPhone: { not: null },
      role: { not: Role.MEMBER },
      ...(options.includeInactive ? {} : { isActive: true, user: { isActive: true } })
    },
    include: {
      user: {
        select: {
          email: true,
          isActive: true,
          name: true
        }
      },
      outlet: {
        select: {
          name: true,
          timezone: true,
          attendanceClockInTime: true,
          attendanceClockOutTime: true,
          attendanceLateToleranceMinutes: true
        }
      }
    }
  });

  return members
    .filter((member) => normalizeWhatsappPhone(member.whatsappPhone) === phone)
    .map((member) => ({ member }));
}

async function registerStaffFaceTemplate({
  staff,
  descriptor,
  label
}: {
  staff: { id: string; outletId: string; faceRegisteredAt?: Date | null };
  descriptor: number[];
  label: string | null;
}) {
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.staffFaceTemplate.create({
      data: {
        outletId: staff.outletId,
        staffId: staff.id,
        label,
        descriptor,
        source: AttendanceSource.WHATSAPP_OPENCLAW,
        isActive: true
      }
    });

    await tx.outletMember.update({
      where: { id: staff.id },
      data: {
        faceDescriptor: descriptor,
        faceRegisteredAt: staff.faceRegisteredAt ?? now,
        faceUpdatedAt: now
      }
    });
  });
}

async function loadActiveFaceTemplates(staff: { id: string; outletId: string; faceDescriptor?: unknown }) {
  const rows = await prisma.staffFaceTemplate.findMany({
    where: {
      outletId: staff.outletId,
      staffId: staff.id,
      isActive: true
    },
    select: {
      id: true,
      label: true,
      descriptor: true
    },
    orderBy: { createdAt: "asc" }
  });

  const templates: FaceTemplate[] = rows
    .map((row) => ({
      id: row.id,
      label: row.label,
      descriptor: normalizeFaceDescriptor(row.descriptor)
    }))
    .filter((row): row is FaceTemplate => Boolean(row.descriptor));

  if (!templates.length) {
    const legacyDescriptor = normalizeFaceDescriptor(staff.faceDescriptor);
    if (legacyDescriptor) {
      templates.push({
        id: "legacy-faceDescriptor",
        label: "Data wajah utama",
        descriptor: legacyDescriptor
      });
    }
  }

  return templates;
}

async function compareFaceDescriptors(first: number[], second: number[]) {
  if (!isValidDescriptorPair(first, second)) {
    return { ok: false as const, reason: "invalid" as const, distance: Number.POSITIVE_INFINITY, similarity: 0 };
  }

  const human = await getHuman();
  const distance = human.match.distance(first, second, WHATSAPP_FACE_MATCH_OPTIONS);
  const similarity = human.match.similarity(first, second, WHATSAPP_FACE_MATCH_OPTIONS);
  const matched =
    Number.isFinite(distance) &&
    Number.isFinite(similarity) &&
    similarity >= WHATSAPP_FACE_MATCH_SIMILARITY_THRESHOLD;

  return {
    ok: matched,
    reason: matched ? ("matched" as const) : ("mismatch" as const),
    distance,
    similarity
  };
}

async function compareAgainstTemplates(templates: FaceTemplate[], capturedDescriptor: number[]): Promise<FaceTemplateMatchResult> {
  let best: (FaceTemplateMatch & { ok: boolean }) | null = null;

  for (const template of templates) {
    const result = await compareFaceDescriptors(template.descriptor, capturedDescriptor);
    if (!best || result.similarity > best.similarity || (result.similarity === best.similarity && result.distance < best.distance)) {
      best = {
        template,
        distance: result.distance,
        similarity: result.similarity,
        ok: result.ok
      };
    }
  }

  if (!best) return { ok: false as const, reason: "missing-template" as const };
  if (best.ok) return { ok: true as const, reason: "matched" as const, best };
  return { ok: false as const, reason: "mismatch" as const, best };
}

function isValidDescriptorPair(first: number[], second: number[]) {
  return first.length === second.length && first.length > 0 && first.every(Number.isFinite) && second.every(Number.isFinite);
}

function calculateCosineSimilarity(first: number[], second: number[]) {
  if (!isValidDescriptorPair(first, second)) return { distance: Number.POSITIVE_INFINITY, similarity: 0 };

  let dot = 0;
  let firstMagnitude = 0;
  let secondMagnitude = 0;

  for (let index = 0; index < first.length; index += 1) {
    dot += first[index] * second[index];
    firstMagnitude += first[index] * first[index];
    secondMagnitude += second[index] * second[index];
  }

  if (!firstMagnitude || !secondMagnitude) return { distance: Number.POSITIVE_INFINITY, similarity: 0 };

  const similarity = dot / (Math.sqrt(firstMagnitude) * Math.sqrt(secondMagnitude));
  return { distance: 1 - similarity, similarity };
}

async function runDebugCompare(photoAPath: string, photoBPath: string) {
  const photoA = await extractFaceDescriptor(photoAPath);
  const photoB = await extractFaceDescriptor(photoBPath);

  if (!photoA.ok || !photoB.ok) {
    console.log(
      [
        "DEBUG_COMPARE",
        `photoA: ${photoA.ok ? "ok" : "rejected"}`,
        `photoB: ${photoB.ok ? "ok" : "rejected"}`,
        `message: ${photoA.ok ? photoB.ok ? "-" : photoB.message : photoA.message}`
      ].join("\n")
    );
    process.exitCode = 1;
    return;
  }

  const faceMatch = await compareFaceDescriptors(photoA.descriptor, photoB.descriptor);
  const cosine = calculateCosineSimilarity(photoA.descriptor, photoB.descriptor);
  console.log(
    [
      "DEBUG_COMPARE",
      `photoA: ok score=${formatDebugNumber(photoA.score)}`,
      `photoB: ok score=${formatDebugNumber(photoB.score)}`,
      `humanDistance: ${formatDebugNumber(faceMatch.distance)}`,
      `humanSimilarity: ${formatDebugNumber(faceMatch.similarity)}`,
      `cosineDistance: ${formatDebugNumber(cosine.distance)}`,
      `cosineSimilarity: ${formatDebugNumber(cosine.similarity)}`,
      `thresholdSimilarity: ${WHATSAPP_FACE_MATCH_SIMILARITY_THRESHOLD}`,
      `matched: ${faceMatch.ok ? "true" : "false"}`
    ].join("\n")
  );
}

async function runDebugTemplateCompare(phone: string, photoPath: string) {
  const staff = await findStaffByPhone(phone);
  if (staff.status === "unknown") {
    console.log(`DEBUG_TEMPLATE\nstaff: unknown\nmatched: false`);
    process.exitCode = 1;
    return;
  }

  if (staff.status === "ambiguous") {
    console.log(`DEBUG_TEMPLATE\nstaff: ambiguous\nmatched: false`);
    process.exitCode = 1;
    return;
  }

  const templates = await loadActiveFaceTemplates(staff.member);
  const capture = await extractFaceDescriptor(photoPath);
  if (!templates.length || !capture.ok) {
    console.log(
      [
        "DEBUG_TEMPLATE",
        `templates: ${templates.length}`,
        `photo: ${capture.ok ? "ok" : "rejected"}`,
        `message: ${capture.ok ? "-" : capture.message}`,
        "matched: false"
      ].join("\n")
    );
    process.exitCode = 1;
    return;
  }

  const match = await compareAgainstTemplates(templates, capture.descriptor);
  const best = "best" in match ? match.best : null;
  console.log(
    [
      "DEBUG_TEMPLATE",
      `templates: ${templates.length}`,
      `photo: ok score=${formatDebugNumber(capture.score)}`,
      `bestTemplate: ${best ? best.template.label ?? best.template.id : "-"}`,
      `humanDistance: ${best ? formatDebugNumber(best.distance) : "Infinity"}`,
      `humanSimilarity: ${best ? formatDebugNumber(best.similarity) : "0.000000"}`,
      `thresholdSimilarity: ${WHATSAPP_FACE_MATCH_SIMILARITY_THRESHOLD}`,
      `matched: ${match.ok ? "true" : "false"}`
    ].join("\n")
  );
  if (!match.ok) process.exitCode = 1;
}

async function runStatus(phone: string) {
  const matches = await findStaffMatchesByPhone(phone, { includeInactive: true });
  const activeMatches = matches.filter((match) => match.member.isActive && match.member.user.isActive);
  const selected = activeMatches.length === 1 ? activeMatches[0] : null;

  let templateCount = 0;
  let activeAttendanceCount = 0;
  let lastAttendance = "-";

  if (selected) {
    templateCount = (await loadActiveFaceTemplates(selected.member)).length;
    const timezone = normalizeTimezone(selected.member.outlet.timezone);
    const dayRange = getLocalDayRange(new Date(), timezone);
    const [attendanceCount, lastLog] = await Promise.all([
      prisma.attendanceLog.count({
        where: {
          outletId: selected.member.outletId,
          staffId: selected.member.id,
          status: AttendanceStatus.VALID,
          deletedAt: null,
          messageTimestamp: { gte: dayRange.start, lt: dayRange.end }
        }
      }),
      prisma.attendanceLog.findFirst({
        where: {
          outletId: selected.member.outletId,
          staffId: selected.member.id,
          deletedAt: null
        },
        orderBy: { messageTimestamp: "desc" }
      })
    ]);

    activeAttendanceCount = attendanceCount;
    lastAttendance = lastLog ? `${lastLog.type} ${lastLog.status} ${lastLog.messageTimestamp.toISOString()}` : "-";
  }

  console.log(
    [
      "TOKOMU_ATTENDANCE_STATUS",
      `normalizedPhone: ${phone}`,
      `staffMatches: ${activeMatches.length}`,
      `allMatchesIncludingInactive: ${matches.length}`,
      `selectedStaff: ${selected ? `${selected.member.user.name} <${selected.member.user.email}>` : "-"}`,
      `selectedRole: ${selected ? selected.member.role : "-"}`,
      `selectedOutlet: ${selected ? selected.member.outlet.name : "-"}`,
      `faceTemplateCount: ${templateCount}`,
      `activeAttendanceToday: ${activeAttendanceCount}`,
      `lastAttendance: ${lastAttendance}`
    ].join("\n")
  );

  if (activeMatches.length !== 1) process.exitCode = 1;
}

function formatDebugNumber(value: number) {
  return Number.isFinite(value) ? value.toFixed(6) : String(value);
}

function getLocalDateKey(date: Date, timezone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: normalizeTimezone(timezone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  return formatter.format(date);
}

function buildSuccessMessage({
  type,
  staffName,
  timestamp,
  timezone
}: {
  type: AttendanceType;
  staffName: string;
  timestamp: Date;
  timezone: string;
}) {
  const label = type === AttendanceType.CHECK_IN ? "masuk" : "pulang";
  return [
    `Absen ${label} Tokomu tercatat ✅`,
    `Nama: ${staffName}`,
    `Jam: ${formatLocalTime(timestamp, timezone)}`,
    `Tanggal: ${formatLocalDate(timestamp, timezone)}`
  ].join("\n");
}

function formatLocalTime(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: normalizeTimezone(timezone),
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  })
    .format(date)
    .replace(".", ":");
}

function formatLocalDate(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: normalizeTimezone(timezone),
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(date);
}

function safePathSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function normalizeTemplateLabel(value: string | null) {
  const label = value?.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  return label ? label.slice(0, 80) : null;
}

function buildHelpMessage() {
  return [
    "Tokomu attendance internal command:",
    "register-face --phone <phone> --photo <path> [--label <label>] [--timestamp <ISO>]",
    "check-in --phone <phone> --photo <path> [--timestamp <ISO>]",
    "check-out --phone <phone> --photo <path> [--timestamp <ISO>]",
    "status --phone <phone>",
    "debug-compare --photo-a <path> --photo-b <path>",
    "debug-compare --phone <phone> --photo <path>",
    "Gunakan hanya untuk foto inbound OpenClaw. Absensi WhatsApp disimpan untuk verifikasi manual admin."
  ].join("\n");
}
