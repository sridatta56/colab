import { Alert, FlatList, Linking, RefreshControl, Text, View } from "react-native";
import { useGlobalSearchParams } from "expo-router";
import type { LiveClassDTO } from "@lms/shared";
import { api } from "../../../lib/api";
import { useApi } from "../../../lib/useApi";
import { Button, Card, Empty, ErrorText, Loading, colors, s } from "../../../components/ui";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function Live() {
  const { iid } = useGlobalSearchParams<{ iid: string }>();
  const { data, error, loading, reload } = useApi<LiveClassDTO[]>(`/institutes/${iid}/live-classes`);
  if (!data && loading) return <Loading />;
  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={data ?? []}
      keyExtractor={(c) => c.id}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
      ListHeaderComponent={<ErrorText>{error}</ErrorText>}
      ListEmptyComponent={<Empty>No live classes scheduled for your batches.</Empty>}
      renderItem={({ item: c }) => (
        <Card style={{ gap: 8 }}>
          <View style={s.row}>
            <Text style={[s.h2, { flex: 1 }]}>{c.title}</Text>
            {c.status === "LIVE" && <Text style={[s.badge, { backgroundColor: "#fee2e2", color: colors.red }]}>● LIVE</Text>}
          </View>
          <Text style={s.muted}>{c.batchName} · {fmt(c.startsAt)} · {c.durationMin} min</Text>
          {c.status === "LIVE" ? (
            <Button
              title="Join class"
              onPress={async () => {
                try {
                  const { meetingUrl } = await api<{ meetingUrl: string }>("POST", `/live-classes/${c.id}/join`);
                  await Linking.openURL(meetingUrl);
                } catch (e) {
                  Alert.alert("Can't join", (e as Error).message);
                }
              }}
            />
          ) : (
            <Text style={s.muted}>{c.status === "ENDED" ? "Ended" : "You can join 10 minutes before it starts"}</Text>
          )}
        </Card>
      )}
    />
  );
}
