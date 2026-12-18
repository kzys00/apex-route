// Ambiguous characters (0, O, 1, I) are intentionally omitted.
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const idx = Math.floor(Math.random() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

export function sanitizeRoomCode(raw: string): string {
  const upper = raw.toUpperCase().trim();
  let clean = '';
  for (const ch of upper) {
    if (ROOM_CODE_ALPHABET.includes(ch)) {
      clean += ch;
      if (clean.length === ROOM_CODE_LENGTH) break;
    }
  }
  return clean;
}

export function isValidRoomCode(code: string): boolean {
  if (code.length !== ROOM_CODE_LENGTH) return false;
  for (const ch of code) {
    if (!ROOM_CODE_ALPHABET.includes(ch)) return false;
  }
  return true;
}
