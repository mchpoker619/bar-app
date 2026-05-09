/**
 * Email service using EmailJS (https://www.emailjs.com)
 * Free tier: 200 emails/month, no backend needed.
 *
 * Setup guide (一次性設定):
 * 1. 前往 https://www.emailjs.com 免費註冊
 * 2. Add Email Service → 選擇 Gmail / Outlook / 其他 SMTP
 * 3. Create Email Template → 複製以下模板 ID
 * 4. 把 Public Key, Service ID, Template ID 填入後台「Email 設定」
 */

import { Platform } from 'react-native';
import { load as loadSettings } from './settingsService';

export interface EmailSettings {
  recipientEmail: string;
  emailjsPublicKey: string;
  emailjsServiceId: string;
  emailjsTemplateId: string;
}

export function loadEmailSettings(): EmailSettings {
  try {
    const raw = Platform.OS === 'web'
      ? localStorage.getItem('email_settings')
      : null;
    return raw ? JSON.parse(raw) : defaultSettings();
  } catch {
    return defaultSettings();
  }
}

export function saveEmailSettings(settings: EmailSettings): void {
  if (Platform.OS === 'web') {
    localStorage.setItem('email_settings', JSON.stringify(settings));
  }
}

function defaultSettings(): EmailSettings {
  return {
    recipientEmail: '',
    emailjsPublicKey: '',
    emailjsServiceId: '',
    emailjsTemplateId: '',
  };
}

export async function sendReportEmail(params: {
  subject: string;
  body: string;
  filename: string;
  base64Content: string;
  recipientEmail: string;
}): Promise<{ ok: boolean; error?: string }> {
  const settings = loadEmailSettings();

  // 如果沒有設定 EmailJS，改用 mailto（開啟本機郵件客戶端）
  if (!settings.emailjsPublicKey || !settings.emailjsServiceId) {
    return openMailto(params);
  }

  try {
    // 動態 import EmailJS（避免 SSR 問題）
    const emailjs = await import('@emailjs/browser');
    emailjs.default.init({ publicKey: settings.emailjsPublicKey });

    await emailjs.default.send(
      settings.emailjsServiceId,
      settings.emailjsTemplateId,
      {
        to_email: params.recipientEmail || settings.recipientEmail,
        subject: params.subject,
        message: params.body,
        filename: params.filename,
        content: params.base64Content,
      }
    );
    return { ok: true };
  } catch (e: any) {
    console.error('EmailJS error:', e);
    // Fallback 到 mailto
    return openMailto(params);
  }
}

function openMailto(params: {
  subject: string;
  body: string;
  recipientEmail: string;
}): { ok: boolean; error?: string } {
  const settings = loadEmailSettings();
  const to = params.recipientEmail || settings.recipientEmail || '';
  const mailto = `mailto:${to}?subject=${encodeURIComponent(params.subject)}&body=${encodeURIComponent(params.body)}`;

  if (Platform.OS === 'web') {
    window.open(mailto, '_blank');
    return { ok: true };
  }
  return { ok: false, error: '請先設定 EmailJS 才能自動發送 Email' };
}
