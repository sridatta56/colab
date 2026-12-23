import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import type { AttemptStateDTO } from "@lms/shared";
import { api } from "../../lib/api";
import { Button, Card, ErrorText, colors, s } from "../../components/ui";

type StartResponse = AttemptStateDTO | { submitted: true; attemptId: string };

export default function TestRunner() {
  const { tid } = useLocalSearchParams<{ tid: string }>();
  const [state, setState] = useState<AttemptStateDTO | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [current, setCurrent] = useState(0);
  const [left, setLeft] = useState(0);
  const [started, setStarted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const submittedRef = useRef(false);

  const submit = useCallback(async (attemptId: string) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    try {
      await api("POST", `/attempts/${attemptId}/submit`, { answers: answersRef.current });
      router.replace(`/result/${attemptId}`);
    } catch (e) {
      submittedRef.current = false;
      setError((e as Error).message);
      setSubmitting(false);
    }
  }, []);

  useEffect(() => {
    if (!state) return;
    const tick = () => {
      const ms = new Date(state.endsAt).getTime() - Date.now();
      setLeft(Math.max(0, Math.floor(ms / 1000)));
      if (ms <= 0) submit(state.attemptId);
    };
    tick();
    const t = setInterval(tick, 1000);
    const save = setInterval(() => api("PUT", `/attempts/${state.attemptId}`, { answers: answersRef.current }).catch(() => {}), 15_000);
    return () => (clearInterval(t), clearInterval(save));
  }, [state, submit]);

  if (!started) {
    return (
      <View style={[s.screen, s.center, { gap: 12 }]}>
        <Text style={s.h1}>Ready to start?</Text>
        <Text style={[s.muted, { textAlign: "center" }]}>The timer starts now and keeps running even if you leave the app. You get one attempt.</Text>
        <Button
          title="Start test"
          onPress={async () => {
            setStarted(true);
            try {
              const r = await api<StartResponse>("POST", `/tests/${tid}/start`);
              if ("submitted" in r) return router.replace(`/result/${r.attemptId}`);
              setState(r);
              setAnswers(r.answers ?? {});
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        />
        <ErrorText>{error}</ErrorText>
      </View>
    );
  }
  if (!state) return <View style={s.center}><ErrorText>{error}</ErrorText></View>;

  const q = state.questions[current];
  const answered = Object.keys(answers).length;
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen options={{ title: state.testTitle, headerRight: () => <Text style={{ fontVariant: ["tabular-nums"], fontWeight: "700", color: left < 60 ? colors.red : colors.text }}>{mm}:{ss}</Text> }} />
      <Text style={s.muted}>Question {current + 1} of {state.questions.length} · {answered} answered</Text>
      {q && (
        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 17, lineHeight: 24 }}>{q.text}</Text>
          {q.options.map((o, i) => {
            const chosen = answers[q.id] === i;
            return (
              <Pressable key={i} onPress={() => setAnswers({ ...answers, [q.id]: i })} style={{ borderWidth: 1.5, borderColor: chosen ? colors.brand : colors.border, backgroundColor: chosen ? "#eef2ff" : "#fff", borderRadius: 10, padding: 12 }}>
                <Text style={{ fontSize: 15 }}><Text style={{ fontWeight: "700" }}>{String.fromCharCode(65 + i)}. </Text>{o}</Text>
              </Pressable>
            );
          })}
        </Card>
      )}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Button title="Previous" variant="secondary" disabled={current === 0} onPress={() => setCurrent(current - 1)} /></View>
        <View style={{ flex: 1 }}><Button title="Next" variant="secondary" disabled={current === state.questions.length - 1} onPress={() => setCurrent(current + 1)} /></View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {state.questions.map((qq, i) => (
          <Pressable key={qq.id} onPress={() => setCurrent(i)} style={{ width: 40, height: 36, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: answers[qq.id] !== undefined ? colors.green : "#e2e8f0", borderWidth: i === current ? 2 : 0, borderColor: colors.brand }}>
            <Text style={{ color: answers[qq.id] !== undefined ? "#fff" : colors.text }}>{i + 1}</Text>
          </Pressable>
        ))}
      </View>
      <Button
        title="Submit test"
        loading={submitting}
        onPress={() => {
          const unanswered = state.questions.length - answered;
          Alert.alert("Submit test?", unanswered ? `${unanswered} question(s) unanswered.` : "You can't change answers after submitting.", [
            { text: "Cancel", style: "cancel" },
            { text: "Submit", onPress: () => submit(state.attemptId) },
          ]);
        }}
      />
      <ErrorText>{error}</ErrorText>
    </ScrollView>
  );
}
