import { FlatList, Image, Pressable, RefreshControl, Text, View } from "react-native";
import { router, useGlobalSearchParams } from "expo-router";
import { formatINR, type CourseSummaryDTO } from "@lms/shared";
import { useApi } from "../../../lib/useApi";
import { Card, Empty, ErrorText, Loading, colors, s } from "../../../components/ui";

export default function Courses() {
  const { iid } = useGlobalSearchParams<{ iid: string }>();
  const { data, error, loading, reload } = useApi<CourseSummaryDTO[]>(`/institutes/${iid}/courses`);
  if (!data && loading) return <Loading />;
  const sorted = [...(data ?? [])].sort((a, b) => Number(b.enrolled) - Number(a.enrolled));
  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={sorted}
      keyExtractor={(c) => c.id}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} />}
      ListHeaderComponent={<ErrorText>{error}</ErrorText>}
      ListEmptyComponent={<Empty>No courses yet.</Empty>}
      renderItem={({ item: c }) => (
        <Pressable onPress={() => router.push(`/course/${c.id}`)}>
          <Card style={{ padding: 0, overflow: "hidden" }}>
            {c.thumbnailUrl ? <Image source={{ uri: c.thumbnailUrl }} style={{ aspectRatio: 16 / 9 }} /> : <View style={{ aspectRatio: 16 / 9, backgroundColor: "#e0e7ff" }} />}
            <View style={{ padding: 14, gap: 4 }}>
              <Text style={s.h2}>{c.title}</Text>
              <Text style={s.muted}>{c.lessonCount} lessons</Text>
              {c.enrolled ? (
                <View style={{ marginTop: 6 }}>
                  <View style={{ height: 6, backgroundColor: "#f1f5f9", borderRadius: 3 }}>
                    <View style={{ height: 6, width: `${c.progressPercent}%`, backgroundColor: colors.green, borderRadius: 3 }} />
                  </View>
                  <Text style={[s.muted, { fontSize: 12, marginTop: 4 }]}>{c.progressPercent}% complete</Text>
                </View>
              ) : (
                <Text style={{ fontWeight: "700", marginTop: 4 }}>{c.studentPricePaise ? formatINR(c.studentPricePaise) : "Free"}</Text>
              )}
            </View>
          </Card>
        </Pressable>
      )}
    />
  );
}
