import crypto from "node:crypto";

const TOKEN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ123456789";

export function generateTableToken(length = 8) {
  const size = Math.min(12, Math.max(8, length));

  return Array.from({ length: size }, () => TOKEN_ALPHABET[crypto.randomInt(TOKEN_ALPHABET.length)]).join("");
}
