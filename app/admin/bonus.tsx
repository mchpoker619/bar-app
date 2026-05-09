import { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput,
} from 'react-native';
import { useStore } from '../../src/store/useStore';
import { getActiveBonusRule, getBonusRules, saveBonusRule } from '../../src/services/database';
import Header from '../../src/components/Header';
import { COLORS } from '../../src/utils/colors';
import type { BonusRule, ParsedBonusRule } from '../../src/types';
import { format } from 'date-fns';

const EMPTY_RULE: ParsedBonusRule = {
  perCupBonus: [],
  tiers: [
    { minSales: 0, maxSales: 29999, percent: 0, fixedBonus: 0 },
    { minSales: 30000, maxSales: 49999, percent: 3, fixedBonus: 0 },
    { minSales: 50000, maxSales: 79999, percent: 5, fixedBonus: 0 },
    { minSales: 80000, maxSales: null, percent: 8, fixedBonus: 0 },
  ],
  goalBonus: [{ targetSales: 50000, bonus: 1000 }],
};

export default function BonusRuleScreen() {
  const currentEmployee = useStore((s) => s.currentEmployee);
  const [activeRule, setActiveRule] = useState<BonusRule | null>(null);
  const [history, setHistory] = useState<BonusRule[]>([]);
  const [editing, setEditing] = useState(false);
  const [ruleName, setRuleName] = useState('');
  const [ruleDesc, setRuleDesc] = useState('');
  const [startDate, setStartDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [parsed, setParsed] = useState<ParsedBonusRule>(EMPTY_RULE);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [bonusErr, setBonusErr] = useState('');

  useEffect(() => { loadRules(); }, []);

  async function loadRules() {
    const [active, all] = await Promise.all([getActiveBonusRule(), getBonusRules()]);
    setActiveRule(active);
    setHistory(all);
    if (active) {
      const p = JSON.parse(active.rule_json) as ParsedBonusRule;
      setParsed(p);
      setRuleName(active.name);
      setRuleDesc(active.description);
    }
  }

  function updateTier(idx: number, field: keyof ParsedBonusRule['tiers'][0], val: string) {
    const newTiers = [...parsed.tiers];
    const num = field === 'maxSales' && val === '' ? null : parseFloat(val) || 0;
    newTiers[idx] = { ...newTiers[idx], [field]: num };
    setParsed({ ...parsed, tiers: newTiers });
  }

  function addTier() {
    const last = parsed.tiers[parsed.tiers.length - 1];
    const newMin = last ? (last.maxSales ?? 100000) + 1 : 0;
    setParsed({
      ...parsed,
      tiers: [...parsed.tiers, { minSales: newMin, maxSales: null, percent: 0, fixedBonus: 0 }],
    });
  }

  function removeTier(idx: number) {
    setParsed({ ...parsed, tiers: parsed.tiers.filter((_, i) => i !== idx) });
  }

  function updateGoal(idx: number, field: 'targetSales' | 'bonus', val: string) {
    const goals = [...parsed.goalBonus];
    goals[idx] = { ...goals[idx], [field]: parseFloat(val) || 0 };
    setParsed({ ...parsed, goalBonus: goals });
  }

  function addGoal() {
    setParsed({ ...parsed, goalBonus: [...parsed.goalBonus, { targetSales: 50000, bonus: 500 }] });
  }

  async function handleSave() {
    if (!currentEmployee) return;
    if (!ruleName.trim()) { setBonusErr('請輸入規則名稱'); return; }
    setBonusErr('');
    setSaving(true);
    try {
      const nextVersion = (activeRule?.version ?? 0) + 1;
      await saveBonusRule({
        name: ruleName, description: ruleDesc,
        start_date: startDate, end_date: null,
        rule_json: JSON.stringify(parsed),
        active: 1, version: nextVersion,
        created_by: currentEmployee.id,
      });
      await loadRules();
      setEditing(false);
      setSaveMsg({ type: 'success', text: '獎金規則已儲存並啟用' });
      setTimeout(() => setSaveMsg(null), 3000);
    } catch {
      setSaveMsg({ type: 'error', text: '儲存失敗，請重試' });
    } finally {
      setSaving(false);
    }
  }

  function previewBonus(sales: number): number {
    const tier = parsed.tiers.find(t =>
      sales >= t.minSales && (t.maxSales === null || sales <= t.maxSales)
    );
    let bonus = tier ? sales * (tier.percent / 100) + tier.fixedBonus : 0;
    parsed.goalBonus.forEach(g => { if (sales >= g.targetSales) bonus += g.bonus; });
    return bonus;
  }

  return (
    <View style={styles.container}>
      <Header
        title="獎金公式管理"
        showBack
        rightAction={
          !editing ? (
            <TouchableOpacity style={styles.editBtn} onPress={() => setEditing(true)}>
              <Text style={styles.editBtnText}>編輯</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />

      <ScrollView style={styles.scroll}>
        {/* Active Rule Info */}
        {activeRule && (
          <View style={styles.activeBox}>
            <Text style={styles.activeLabel}>目前使用規則 v{activeRule.version}</Text>
            <Text style={styles.activeName}>{activeRule.name}</Text>
            <Text style={styles.activeDesc}>{activeRule.description}</Text>
            <Text style={styles.activeDate}>生效日期: {activeRule.start_date}</Text>
          </View>
        )}

        {/* Rule Name */}
        {editing && (
          <>
            <Text style={styles.sectionTitle}>規則基本資訊</Text>
            <TextInput
              style={styles.input}
              value={ruleName}
              onChangeText={setRuleName}
              placeholder="規則名稱"
              placeholderTextColor={COLORS.textMuted}
            />
            <TextInput
              style={[styles.input, { marginTop: 8 }]}
              value={ruleDesc}
              onChangeText={setRuleDesc}
              placeholder="描述（選填）"
              placeholderTextColor={COLORS.textMuted}
            />
            <TextInput
              style={[styles.input, { marginTop: 8 }]}
              value={startDate}
              onChangeText={setStartDate}
              placeholder="生效日期 YYYY-MM-DD"
              placeholderTextColor={COLORS.textMuted}
            />
          </>
        )}

        {/* Tier Settings */}
        <Text style={styles.sectionTitle}>業績級距分紅</Text>
        <Text style={styles.sectionSub}>依月業績自動套用不同分紅比例</Text>

        {parsed.tiers.map((tier, i) => (
          <View key={i} style={styles.tierCard}>
            <View style={styles.tierHeader}>
              <Text style={styles.tierTitle}>第 {i + 1} 級</Text>
              {editing && parsed.tiers.length > 1 && (
                <TouchableOpacity onPress={() => removeTier(i)}>
                  <Text style={styles.removeText}>移除</Text>
                </TouchableOpacity>
              )}
            </View>
            <View style={styles.tierRow}>
              <View style={styles.tierField}>
                <Text style={styles.tierLabel}>最低業績</Text>
                {editing ? (
                  <TextInput
                    style={styles.tierInput}
                    value={String(tier.minSales)}
                    onChangeText={v => updateTier(i, 'minSales', v)}
                    keyboardType="numeric"
                  />
                ) : (
                  <Text style={styles.tierValue}>${tier.minSales.toLocaleString()}</Text>
                )}
              </View>
              <View style={styles.tierField}>
                <Text style={styles.tierLabel}>最高業績</Text>
                {editing ? (
                  <TextInput
                    style={styles.tierInput}
                    value={tier.maxSales === null ? '' : String(tier.maxSales)}
                    onChangeText={v => updateTier(i, 'maxSales', v)}
                    keyboardType="numeric"
                    placeholder="無上限"
                    placeholderTextColor={COLORS.textMuted}
                  />
                ) : (
                  <Text style={styles.tierValue}>
                    {tier.maxSales === null ? '無上限' : `$${tier.maxSales.toLocaleString()}`}
                  </Text>
                )}
              </View>
              <View style={styles.tierField}>
                <Text style={styles.tierLabel}>分紅 %</Text>
                {editing ? (
                  <TextInput
                    style={styles.tierInput}
                    value={String(tier.percent)}
                    onChangeText={v => updateTier(i, 'percent', v)}
                    keyboardType="numeric"
                  />
                ) : (
                  <Text style={[styles.tierValue, { color: COLORS.success }]}>{tier.percent}%</Text>
                )}
              </View>
            </View>
          </View>
        ))}

        {editing && (
          <TouchableOpacity style={styles.addTierBtn} onPress={addTier}>
            <Text style={styles.addTierText}>+ 新增級距</Text>
          </TouchableOpacity>
        )}

        {/* Goal Bonus */}
        <Text style={styles.sectionTitle}>達標獎金</Text>
        <Text style={styles.sectionSub}>達到指定業績時，額外給予固定獎金</Text>

        {parsed.goalBonus.map((g, i) => (
          <View key={i} style={styles.goalCard}>
            <View style={styles.tierRow}>
              <View style={styles.tierField}>
                <Text style={styles.tierLabel}>目標業績</Text>
                {editing ? (
                  <TextInput
                    style={styles.tierInput}
                    value={String(g.targetSales)}
                    onChangeText={v => updateGoal(i, 'targetSales', v)}
                    keyboardType="numeric"
                  />
                ) : (
                  <Text style={styles.tierValue}>${g.targetSales.toLocaleString()}</Text>
                )}
              </View>
              <View style={styles.tierField}>
                <Text style={styles.tierLabel}>獎金金額</Text>
                {editing ? (
                  <TextInput
                    style={styles.tierInput}
                    value={String(g.bonus)}
                    onChangeText={v => updateGoal(i, 'bonus', v)}
                    keyboardType="numeric"
                  />
                ) : (
                  <Text style={[styles.tierValue, { color: COLORS.warning }]}>${g.bonus}</Text>
                )}
              </View>
              {editing && (
                <TouchableOpacity
                  style={styles.removeBtn}
                  onPress={() => setParsed({ ...parsed, goalBonus: parsed.goalBonus.filter((_, j) => j !== i) })}
                >
                  <Text style={styles.removeText}>移除</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))}

        {editing && (
          <TouchableOpacity style={styles.addTierBtn} onPress={addGoal}>
            <Text style={styles.addTierText}>+ 新增達標獎金</Text>
          </TouchableOpacity>
        )}

        {/* Preview */}
        <Text style={styles.sectionTitle}>公式試算</Text>
        {[10000, 30000, 50000, 80000, 120000].map(s => (
          <View key={s} style={styles.previewRow}>
            <Text style={styles.previewSales}>業績 ${s.toLocaleString()}</Text>
            <Text style={styles.previewArrow}>→</Text>
            <Text style={styles.previewBonus}>分紅 ${previewBonus(s).toLocaleString()}</Text>
          </View>
        ))}

        {/* History */}
        {history.length > 1 && (
          <>
            <Text style={styles.sectionTitle}>歷史版本</Text>
            {history.map(r => (
              <View key={r.id} style={[styles.histCard, r.active && { borderColor: COLORS.primary }]}>
                <Text style={[styles.histName, r.active && { color: COLORS.primary }]}>
                  v{r.version} {r.name} {r.active ? '(使用中)' : ''}
                </Text>
                <Text style={styles.histDate}>{r.start_date}</Text>
              </View>
            ))}
          </>
        )}

        {/* Save Message Banner */}
        {saveMsg && (
          <View style={[styles.msgBanner, { backgroundColor: saveMsg.type === 'success' ? COLORS.success + '22' : COLORS.error + '22', borderColor: saveMsg.type === 'success' ? COLORS.success : COLORS.error }]}>
            <Text style={[styles.msgText, { color: saveMsg.type === 'success' ? COLORS.success : COLORS.error }]}>
              {saveMsg.type === 'success' ? '✓ ' : '✗ '}{saveMsg.text}
            </Text>
          </View>
        )}

        {/* Save Button */}
        {editing && (
          <>
            {bonusErr ? <Text style={styles.bonusErrText}>{bonusErr}</Text> : null}
            <View style={styles.saveRow}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditing(false)}>
                <Text style={styles.cancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
                <Text style={styles.saveBtnText}>{saving ? '儲存中...' : '儲存並啟用'}</Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flex: 1, padding: 16 },
  editBtn: { backgroundColor: COLORS.primary, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6 },
  editBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  activeBox: {
    backgroundColor: COLORS.card, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: COLORS.primary, marginBottom: 16,
  },
  activeLabel: { color: COLORS.primary, fontSize: 12, fontWeight: '600' },
  activeName: { color: COLORS.text, fontSize: 16, fontWeight: 'bold', marginTop: 4 },
  activeDesc: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  activeDate: { color: COLORS.textSecondary, fontSize: 12, marginTop: 4 },
  sectionTitle: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '700', marginTop: 20, marginBottom: 4 },
  sectionSub: { color: COLORS.textMuted, fontSize: 11, marginBottom: 10 },
  input: {
    backgroundColor: COLORS.card, borderRadius: 10, padding: 12,
    color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, fontSize: 14,
  },
  tierCard: {
    backgroundColor: COLORS.card, borderRadius: 12, padding: 14,
    marginBottom: 8, borderWidth: 1, borderColor: COLORS.border,
  },
  tierHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  tierTitle: { color: COLORS.textSecondary, fontWeight: '600' },
  tierRow: { flexDirection: 'row', gap: 8 },
  tierField: { flex: 1 },
  tierLabel: { color: COLORS.textMuted, fontSize: 11, marginBottom: 4 },
  tierValue: { color: COLORS.text, fontSize: 15, fontWeight: 'bold' },
  tierInput: {
    backgroundColor: COLORS.bg, borderRadius: 8, padding: 8,
    color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, fontSize: 14,
  },
  removeText: { color: COLORS.error, fontSize: 12 },
  removeBtn: { justifyContent: 'center', paddingHorizontal: 4 },
  addTierBtn: {
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, borderStyle: 'dashed',
    padding: 12, alignItems: 'center', marginBottom: 8,
  },
  addTierText: { color: COLORS.primary, fontWeight: '600' },
  goalCard: {
    backgroundColor: COLORS.card, borderRadius: 12, padding: 14,
    marginBottom: 8, borderWidth: 1, borderColor: COLORS.border,
  },
  previewRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  previewSales: { color: COLORS.textSecondary, flex: 1 },
  previewArrow: { color: COLORS.textMuted, marginHorizontal: 8 },
  previewBonus: { color: COLORS.success, fontWeight: 'bold' },
  histCard: {
    backgroundColor: COLORS.card, borderRadius: 8, padding: 10,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 6,
  },
  histName: { color: COLORS.textSecondary, fontSize: 13 },
  histDate: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  saveRow: { flexDirection: 'row', gap: 10, marginTop: 20 },
  cancelBtn: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 10, padding: 14,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  cancelText: { color: COLORS.textSecondary, fontWeight: 'bold' },
  saveBtn: { flex: 2, backgroundColor: COLORS.primary, borderRadius: 10, padding: 14, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  msgBanner: { borderRadius: 10, padding: 12, borderWidth: 1, marginTop: 12 },
  msgText: { fontWeight: '600', fontSize: 14 },
  bonusErrText: { color: COLORS.error, fontSize: 12, marginTop: 8 },
});
