import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { previewInvite, type Outing } from '@squadsplit/shared/api';

const apiBase = process.env.EXPO_PUBLIC_API_BASE ??
  (Platform.OS === 'android' ? 'http://10.0.2.2:4000/api' : 'http://localhost:4000/api');

export default function HomeScreen() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [outing, setOuting] = useState<Outing>();
  const [error, setError] = useState('');

  async function preview() {
    if (busy || !code.trim()) return;
    setBusy(true);
    setError('');
    setOuting(undefined);
    try {
      setOuting(await previewInvite(apiBase, code));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load invite.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f1f7f4' }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text style={styles.brand}>SquadSplit</Text>
        <Text style={styles.title}>Preview an outing</Text>
        <TextInput
          accessibilityLabel="Invite code"
          placeholder="Invite code"
          placeholderTextColor="#48645b"
          autoCorrect={false}
          autoCapitalize="none"
          editable={!busy}
          style={styles.input}
          value={code}
          onSubmitEditing={preview}
          onChangeText={(value) => {
            setCode(value);
            setOuting(undefined);
            setError('');
          }}
        />
        <Pressable accessibilityRole="button" disabled={busy || !code.trim()} onPress={preview}
          style={[styles.button, { opacity: busy || !code.trim() ? 0.65 : 1 }]}>
          <Text style={{ color: 'white', fontSize: 17 }}>{busy ? 'Checking…' : 'View outing'}</Text>
        </Pressable>
        {error ? <Text accessibilityRole="alert">{error}</Text> : null}
        {outing && <>
          <Text style={styles.brand}>{outing.title}</Text>
          <Text>Hosted by {outing.organizerName} · Group size {outing.memberCount}</Text>
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24, gap: 16, maxWidth: 480, width: '100%', alignSelf: 'center' },
  brand: { fontSize: 20, color: '#087455', fontWeight: '700' },
  title: { marginTop: 32, fontSize: 32, color: '#123a31', fontWeight: '700' },
  input: { padding: 16, backgroundColor: 'white', color: '#123a31', borderRadius: 12, fontSize: 17 },
  button: { backgroundColor: '#08654e', padding: 16, borderRadius: 12, alignItems: 'center' },
});
