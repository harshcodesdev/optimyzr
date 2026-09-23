import crypto from 'crypto';

const ALGORITHM = 'aes-256-cbc';
// Must be exactly 64 hex chars = 32 bytes for AES-256
function encryptionKey(): Buffer {
    const value = process.env.ENCRYPTION_KEY || '';
    if (!/^[a-fA-F0-9]{64}$/.test(value)) {
        throw new Error('ENCRYPTION_KEY must contain exactly 64 hexadecimal characters');
    }
    return Buffer.from(value, 'hex');
}

export function encrypt(text: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGORITHM, encryptionKey(), iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return `${iv.toString('hex')}:${encrypted}`;
}

export function decrypt(encryptedText: string): string {
    const [ivHex, encrypted] = encryptedText.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, encryptionKey(), iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}
