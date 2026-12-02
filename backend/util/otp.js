import crypto from "crypto";

const getOtpSecret = () => {
  const secret = process.env.OTP_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET or OTP_SECRET must be configured for OTP handling");
  }
  return secret;
};

const getEncryptionKey = () => {
  return crypto.createHash("sha256").update(getOtpSecret()).digest();
};

/**
 * Generates a cryptographically secure 6-digit numeric OTP.
 */
export const generateSecureOtp = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

/**
 * Hashes an OTP bound to a specific orderId and shopOrderId using HMAC-SHA256.
 */
export const hashDeliveryOtp = (otp, orderId, shopOrderId) => {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`${String(orderId)}:${String(shopOrderId)}:${String(otp).trim()}`)
    .digest("hex");
};

/**
 * Verifies a plaintext OTP against the stored HMAC-SHA256 hash using timingSafeEqual.
 */
export const verifyOtpHash = (candidateOtp, storedHash, orderId, shopOrderId) => {
  if (!candidateOtp || !storedHash) return false;
  const candidateHash = hashDeliveryOtp(candidateOtp, orderId, shopOrderId);
  const candidateBuf = Buffer.from(candidateHash, "hex");
  const storedBuf = Buffer.from(String(storedHash), "hex");
  if (candidateBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(candidateBuf, storedBuf);
};

/**
 * Encrypts the OTP with AES-256-GCM so only the authenticated customer endpoint can display it.
 */
export const encryptDeliveryOtp = (otp) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(otp), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
};

/**
 * Decrypts the encrypted OTP for customer order tracking display.
 */
export const decryptDeliveryOtp = (payload) => {
  if (!payload || typeof payload !== "string") return null;
  const parts = payload.split(":");
  if (parts.length !== 3) return null;
  try {
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getEncryptionKey(),
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
};
