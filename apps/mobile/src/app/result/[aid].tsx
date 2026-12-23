import { ScrollView, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import type { AttemptResultDTO } from "@lms/shared";
import { useApi } from "../../lib/useApi";
import { Card, ErrorText, Loading, colors, s } from "../../components/ui";

export default function Result() {
  const { aid } = useLocalSearchParams<{ aid: string }>();
  const { data: r, error } = useApi<AttemptResultDTO>(`/attempts/${aid}/result`);
  if (!r) return error ? <ErrorText>{error}</ErrorText> : <Loading />;
  const stats: [string, string][] = [
    ["Score", `${r.score}/${r.totalMarks}`],
    ["Rank", `${r.rank} of ${r.outOf}`],
    ["Correct", String(r.correct)],
    ["Wrong", String(r.wrong)],
  ];
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.h1}>{r.testTitle}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {stats.map(([k, v]) => (
          <Card key={k} style={{ flexBasis: "47%", flexGrow: 1 }}>
            <Text style={s.muted}>{k}</Text>
            <Text style={[s.h1, { marginTop: 2 }]}>{v}</Text>
          </Card>
        ))}
      </View>
      {r.questions.map((q, i) => {
        const status = q.chosenIndex === null ? "Skipped" : q.chosenIndex === q.correctIndex ? "Correct" : "Wrong";
        const badge = status === "Correct" ? ["#dcfce7", colors.green] : status === "Wrong" ? ["#fee2e2", colors.red] : ["#f1f5f9", colors.muted];
        return (
          <Card key={q.id} style={{ gap: 6 }}>
            <View style={[s.row, { alignItems: "flex-start", gap: 8 }]}>
              <Text style={{ flex: 1, fontWeight: "600" }}>Q{i + 1}. {q.text}</Text>
              <Text style={[s.badge, { backgroundColor: badge[0], color: badge[1] }]}>{status}</Text>
            </View>
            {q.options.map((o, j) => (
              <Text key={j} style={{ color: j === q.correctIndex ? colors.green : j === q.chosenIndex ? colors.red : colors.muted, fontWeight: j === q.correctIndex ? "600" : "400", textDecorationLine: j === q.chosenIndex && j !== q.correctIndex ? "line-through" : "none" }}>
                {String.fromCharCode(65 + j)}. {o}
              </Text>
            ))}
            {q.explanation && <Text style={{ backgroundColor: "#f8fafc", padding: 8, borderRadius: 8, color: colors.muted }}>{q.explanation}</Text>}
          </Card>
        );
      })}
    </ScrollView>
  );
}
