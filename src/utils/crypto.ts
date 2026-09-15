import crypto from 'crypto';

const ALGORITHM = 'aes-256-cbc';
// Must be exactly 64 hex chars = 32 bytes for AES-256
const KEY_HEX = process.env.ENCRYPTION_KEY || '';
if (KEY_HEX.length !== 64) throw new Error(`ENCRYPTION_KEY must be 64 hex chars (32 bytes), got ${KEY_HEX.length}`);
const KEY = Buffer.from(KEY_HEX, 'hex');

export function encrypt(text: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return `${iv.toString('hex')}:${encrypted}`;
}

export function decrypt(encryptedText: string): string {
    const [ivHex, encrypted] = encryptedText.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}
