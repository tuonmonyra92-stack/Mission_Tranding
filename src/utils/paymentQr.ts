/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import QRCode from 'qrcode';

export interface PaymentQrConfig {
  paymentQrDataUrl?: string;
  paymentQrLink?: string;
  paymentQrBankName?: string;
  paymentQrAccountName?: string;
  paymentQrAccountNumber?: string;
}

export function buildPaymentQrPayloadText(
  config: PaymentQrConfig,
  amountHint?: string
): string {
  const link = (config.paymentQrLink || '').trim();
  if (link) {
    return link;
  }

  const lines: string[] = [];
  if (config.paymentQrBankName?.trim()) {
    lines.push(`Bank: ${config.paymentQrBankName.trim()}`);
  }
  if (config.paymentQrAccountName?.trim()) {
    lines.push(`Account Name: ${config.paymentQrAccountName.trim()}`);
  }
  if (config.paymentQrAccountNumber?.trim()) {
    lines.push(`Account No: ${config.paymentQrAccountNumber.trim()}`);
  }
  if (amountHint?.trim()) {
    lines.push(`Amount: ${amountHint.trim()}`);
  }
  return lines.join('\n');
}

export async function generateQrDataUrlFromText(payloadText: string): Promise<string> {
  const clean = payloadText.trim();
  if (!clean) return '';
  return QRCode.toDataURL(clean, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

export async function resolvePaymentQrImage(
  config: PaymentQrConfig,
  amountHint?: string
): Promise<string | undefined> {
  if (config.paymentQrDataUrl) {
    return config.paymentQrDataUrl;
  }
  const payload = buildPaymentQrPayloadText(config, amountHint);
  if (!payload) return undefined;
  return generateQrDataUrlFromText(payload);
}

export function hasConfiguredPaymentQr(config: PaymentQrConfig): boolean {
  return Boolean(
    config.paymentQrDataUrl ||
      config.paymentQrLink?.trim() ||
      config.paymentQrAccountNumber?.trim() ||
      config.paymentQrAccountName?.trim()
  );
}

export async function compressUploadedQrImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxSide = 440;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(64, Math.round((img.width || 300) * scale));
        const targetH = Math.max(64, Math.round((img.height || 300) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        let dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > 165000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
