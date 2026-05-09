import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity,
  TextInput, ActivityIndicator, ScrollView, Alert,
} from 'react-native';
import { COLORS } from '../utils/colors';
import { loadEmailSettings, saveEmailSettings, sendReportEmail } from '../services/emailService';

interface Props {
  visible: boolean;
  onClose: () => void;
  onExcelDownload: () => Promise<{ base64: string; filename: string }>;
  reportTitle: string;
  reportBody: string;
}

export default function ExportEmailModal({
  visible, onClose, onExcelDownload, reportTitle, reportBody,
}: Props) {
  const [settings, setSettings] = useState(loadEmailSettings);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<'main' | 'emailjs_guide'>('main');

  function updateField(field: keyof typeof settings, val: string) {
    setSettings(prev => {
      const next = { ...prev, [field]: val };
      saveEmailSettings(next);
      return next;
    });
  }

  async function handleDownload() {
    setLoading(true);
    try {
      await onExcelDownload();
      Alert.alert('成功', 'Excel 報表已下載');
    } catch (e: any) {
      Alert.alert('錯誤', e?.message ?? '下載失敗');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendEmail() {
    if (!settings.recipientEmail.trim()) {
      Alert.alert('請填寫收件人 Email');
      return;
    }
    setLoading(true);
    try {
      const { base64, filename } = await onExcelDownload();
      const result = await sendReportEmail({
        subject: reportTitle,
        body: reportBody,
        filename,
        base64Content: base64,
        recipientEmail: settings.recipientEmail,
      });
      if (result.ok) {
        Alert.alert('成功', settings.emailjsPublicKey
          ? 'Email 已發送！'
          : 'Email 客戶端已開啟，請附上 Excel 檔案後發送');
        onClose();
      } else {
        Alert.alert('失敗', result.error ?? '發送失敗');
      }
    } catch (e: any) {
      Alert.alert('錯誤', e?.message ?? '發送失敗');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {step === 'main' ? '匯出報表' : 'EmailJS 設定說明'}
            </Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.closeBtn}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
            {step === 'main' ? (
              <>
                {/* 報表標題預覽 */}
                <View style={styles.previewBox}>
                  <Text style={styles.previewTitle}>{reportTitle}</Text>
                  <Text style={styles.previewBody} numberOfLines={4}>{reportBody}</Text>
                </View>

                {/* Excel 下載 */}
                <Text style={styles.sectionLabel}>Excel 報表</Text>
                <TouchableOpacity
                  style={styles.downloadBtn}
                  onPress={handleDownload}
                  disabled={loading}
                >
                  <Text style={styles.downloadBtnIcon}>📊</Text>
                  <Text style={styles.downloadBtnText}>下載 Excel 報表</Text>
                </TouchableOpacity>

                {/* Email 設定 */}
                <Text style={styles.sectionLabel}>Email 發送設定</Text>

                <Text style={styles.fieldLabel}>收件人 Email</Text>
                <TextInput
                  style={styles.input}
                  value={settings.recipientEmail}
                  onChangeText={v => updateField('recipientEmail', v)}
                  placeholder="example@gmail.com"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />

                <Text style={styles.fieldLabel}>
                  EmailJS Public Key
                  <Text style={styles.optional}> (選填，未填則開啟 Email 客戶端)</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  value={settings.emailjsPublicKey}
                  onChangeText={v => updateField('emailjsPublicKey', v)}
                  placeholder="user_xxxxxxxxxx"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="none"
                />

                <Text style={styles.fieldLabel}>EmailJS Service ID</Text>
                <TextInput
                  style={styles.input}
                  value={settings.emailjsServiceId}
                  onChangeText={v => updateField('emailjsServiceId', v)}
                  placeholder="service_xxxxxxxx"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="none"
                />

                <Text style={styles.fieldLabel}>EmailJS Template ID</Text>
                <TextInput
                  style={styles.input}
                  value={settings.emailjsTemplateId}
                  onChangeText={v => updateField('emailjsTemplateId', v)}
                  placeholder="template_xxxxxxxx"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="none"
                />

                <TouchableOpacity
                  style={styles.guideBtn}
                  onPress={() => setStep('emailjs_guide')}
                >
                  <Text style={styles.guideBtnText}>? EmailJS 免費設定說明</Text>
                </TouchableOpacity>

                {/* Send */}
                <TouchableOpacity
                  style={[styles.sendBtn, loading && styles.btnDisabled]}
                  onPress={handleSendEmail}
                  disabled={loading}
                >
                  {loading
                    ? <ActivityIndicator color="#fff" />
                    : <>
                        <Text style={styles.sendBtnIcon}>✉️</Text>
                        <Text style={styles.sendBtnText}>發送 Email 報表</Text>
                      </>
                  }
                </TouchableOpacity>
              </>
            ) : (
              <EmailJSGuide onBack={() => setStep('main')} />
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function EmailJSGuide({ onBack }: { onBack: () => void }) {
  const steps = [
    {
      num: '1', title: '前往 EmailJS 官網免費註冊',
      desc: 'https://www.emailjs.com\n點擊 Sign Up，填入 Email 和密碼完成註冊（永久免費，每月 200 封）',
    },
    {
      num: '2', title: '新增 Email Service（連接你的 Email）',
      desc: '進入後台 → Email Services → Add New Service\n選擇 Gmail / Outlook\n按照指示授權你的信箱\n複製 Service ID（例如 service_abc123）',
    },
    {
      num: '3', title: '建立 Email Template（郵件模板）',
      desc: '進入 Email Templates → Create New Template\n\nSubject 填：{{subject}}\nContent 填：\n{{message}}\n\n附件部分選擇 From variable，Variable name: content\n\n複製 Template ID（例如 template_xyz456）',
    },
    {
      num: '4', title: '取得 Public Key',
      desc: '進入右上角帳號 → Account\n找到 Public Key（例如 user_abcdefgh）',
    },
    {
      num: '5', title: '填入 APP 設定',
      desc: '把剛才複製的三個 ID 填入上一頁的設定欄位，儲存後即可使用自動發信功能。',
    },
  ];

  return (
    <>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backBtnText}>← 返回</Text>
      </TouchableOpacity>
      <Text style={styles.guideTitle}>EmailJS 免費設定步驟</Text>
      <Text style={styles.guideSub}>免費方案每月可發送 200 封 Email，足夠每日/每月報表使用</Text>

      {steps.map(s => (
        <View key={s.num} style={styles.guideStep}>
          <View style={styles.stepNum}>
            <Text style={styles.stepNumText}>{s.num}</Text>
          </View>
          <View style={styles.stepContent}>
            <Text style={styles.stepTitle}>{s.title}</Text>
            <Text style={styles.stepDesc}>{s.desc}</Text>
          </View>
        </View>
      ))}

      <View style={styles.guideNote}>
        <Text style={styles.guideNoteTitle}>未設定 EmailJS 時的替代方案</Text>
        <Text style={styles.guideNoteText}>
          只要填入收件人 Email，按下「發送 Email 報表」後，
          系統會自動開啟你的 Email 客戶端（Gmail/Outlook），
          幫你填好主旨和內容，你只需要手動附上剛才下載的 Excel 檔案再按發送即可。
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#000000bb', justifyContent: 'flex-end' },
  modal: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 20, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  title: { color: COLORS.text, fontSize: 18, fontWeight: 'bold' },
  closeBtn: { color: COLORS.textMuted, fontSize: 22 },
  scroll: { padding: 20 },

  previewBox: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 12,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 16,
  },
  previewTitle: { color: COLORS.text, fontWeight: 'bold', marginBottom: 4 },
  previewBody: { color: COLORS.textMuted, fontSize: 12 },

  sectionLabel: {
    color: COLORS.textSecondary, fontSize: 13, fontWeight: '700',
    marginTop: 16, marginBottom: 8,
  },
  downloadBtn: {
    backgroundColor: '#1a3a1a', borderRadius: 12, padding: 14,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderWidth: 1, borderColor: COLORS.success, marginBottom: 4,
  },
  downloadBtnIcon: { fontSize: 20 },
  downloadBtnText: { color: COLORS.success, fontWeight: 'bold', fontSize: 15 },

  fieldLabel: {
    color: COLORS.textSecondary, fontSize: 12, fontWeight: '600',
    marginTop: 10, marginBottom: 4,
  },
  optional: { color: COLORS.textMuted, fontWeight: 'normal' },
  input: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 11,
    color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, fontSize: 14,
  },
  guideBtn: {
    marginTop: 10, padding: 10, alignItems: 'center',
  },
  guideBtnText: { color: COLORS.primary, fontSize: 13 },

  sendBtn: {
    backgroundColor: COLORS.primary, borderRadius: 12, padding: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, marginTop: 16, marginBottom: 30,
  },
  btnDisabled: { backgroundColor: COLORS.textMuted },
  sendBtnIcon: { fontSize: 18 },
  sendBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  // Guide styles
  backBtn: { marginBottom: 12 },
  backBtnText: { color: COLORS.primary, fontSize: 14 },
  guideTitle: { color: COLORS.text, fontSize: 17, fontWeight: 'bold', marginBottom: 4 },
  guideSub: { color: COLORS.textMuted, fontSize: 12, marginBottom: 16 },
  guideStep: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  stepNum: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: COLORS.primary,
    alignItems: 'center', justifyContent: 'center', marginTop: 2,
  },
  stepNumText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  stepContent: { flex: 1 },
  stepTitle: { color: COLORS.text, fontWeight: 'bold', fontSize: 14, marginBottom: 4 },
  stepDesc: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 },
  guideNote: {
    backgroundColor: '#1a1a00', borderRadius: 10, padding: 14,
    borderWidth: 1, borderColor: COLORS.warning, marginTop: 8, marginBottom: 30,
  },
  guideNoteTitle: { color: COLORS.warning, fontWeight: 'bold', marginBottom: 6 },
  guideNoteText: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 },
});
