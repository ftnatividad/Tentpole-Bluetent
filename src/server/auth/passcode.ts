import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const KEYLEN = 32;

/** Hash format: scrypt$<salt b64>$<hash b64> (Node defaults N=16384, r=8, p=1). */
export async function hashPasscode(passcode: string): Promise<string> {
  if (passcode.length < 4) throw new Error("Passcode must be at least 4 characters");
  const salt = randomBytes(16);
  const hash = await scrypt(passcode, salt, KEYLEN);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPasscode(passcode: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const salt = Buffer.from(parts[1], "base64");
  const expected = Buffer.from(parts[2], "base64");
  const actual = await scrypt(passcode, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
