import { FlatList, RefreshControl, Text, View } from "react-native";
import { router, useGlobalSearchParams } from "expo-router";
import type { TestSummaryDTO } from "@lms/shared";
import { useApi } from "../../../lib/useApi";
import { Button, Card, Empty, ErrorText, Loading, s } from "../../../components/ui";

export default function Tests() {
  const { iid } = useGlobalSearchParams<{ iid: string }>();
  const { data, error, loading, reload } = useApi<TestSummaryDTO[]>(`/institutes/${iid}/tests`);
  if (!data && loading) return <Loading />;
  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={data ?? []}
      keyExtractor={(t) => t.id}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
      ListHeaderComponent={<ErrorText>{error}</ErrorText>}
      ListEmptyComponent={<Empty>No tests available yet.</Empty>}
      renderItem={({ item: t }) => (
        <Card style={{ gap: 8 }}>
          <Text style={s.h2}>{t.title}</Text>
          <Text style={s.muted}>{t.questionCount} questions · {t.durationMin} min · {t.totalMarks} marks</Text>
          <View>
            {t.attempt?.submitted ? (
              <Button title={`View result · ${t.attempt.score}/${t.totalMarks}`} variant="secondary" onPress={() => router.push(`/result/${t.attempt!.id}`)} />
            ) : (
              <Button title={t.attempt ? "Resume test" : "Start test"} onPress={() => router.push(`/test/${t.id}`)} />
            )}
          </View>
        </Card>
      )}
    />
  );
}
