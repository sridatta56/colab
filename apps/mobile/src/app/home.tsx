import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Button, Card, Empty, ErrorText, Input, s } from "../components/ui";

export default function Home() {
  const { me, refresh, signOut } = useAuth();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const memberships = me?.memberships ?? [];

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.h1}>Hi {me?.user.name ?? ""}</Text>
      {memberships.length === 0 && <Empty>Join your institute with the code your teacher gave you.</Empty>}
      {memberships.map((m) => (
        <Pressable key={m.instituteId} onPress={() => router.push(`/institute/${m.instituteId}`)}>
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: m.brandColor }} />
            <View>
              <Text style={s.h2}>{m.instituteName}</Text>
              <Text style={s.muted}>{m.role === "STUDENT" ? "Student" : m.role === "OWNER" ? "Owner" : "Teacher"}</Text>
            </View>
          </Card>
        </Pressable>
      ))}
      <Card style={{ gap: 10 }}>
        <Text style={s.h2}>Join an institute</Text>
        <Input placeholder="Institute code" autoCapitalize="characters" value={code} onChangeText={setCode} />
        <Button
          title="Join"
          loading={busy}
          disabled={code.trim().length < 4}
          onPress={async () => {
            setBusy(true);
            setError(null);
            try {
              const r = await api<{ instituteId: string }>("POST", "/institutes/join", { code: code.trim() });
              await refresh();
              setCode("");
              router.push(`/institute/${r.instituteId}`);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
        <ErrorText>{error}</ErrorText>
      </Card>
      <Button title="Log out" variant="secondary" onPress={async () => (await signOut(), router.replace("/login"))} />
    </ScrollView>
  );
}
