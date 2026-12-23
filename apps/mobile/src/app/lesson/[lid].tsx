import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { WebView } from "react-native-webview";
import * as WebBrowser from "expo-web-browser";
import { videoEmbedUrl, type CourseDetailDTO } from "@lms/shared";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Button, Card, ErrorText, Loading, s } from "../../components/ui";

const escapeHtml = (u: string) => u.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export default function Lesson() {
  const { lid, courseId } = useLocalSearchParams<{ lid: string; courseId: string }>();
  const { data: course, error, reload } = useApi<CourseDetailDTO>(`/courses/${courseId}`);
  const [busy, setBusy] = useState(false);
  if (!course) return error ? <ErrorText>{error}</ErrorText> : <Loading />;

  const flat = course.modules.flatMap((m) => m.lessons);
  const idx = flat.findIndex((l) => l.id === lid);
  const lesson = flat[idx];
  if (!lesson || (lesson.url === undefined && lesson.content === undefined)) return <ErrorText>This lesson is locked.</ErrorText>;
  const next = flat.slice(idx + 1).find((l) => l.url !== undefined || l.content !== undefined);
  const embed = lesson.type === "VIDEO" && lesson.url ? videoEmbedUrl(lesson.url) : null;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen options={{ title: lesson.title }} />
      {lesson.type === "VIDEO" && lesson.url && (
        <View style={{ aspectRatio: 16 / 9, backgroundColor: "#000", borderRadius: 12, overflow: "hidden" }}>
          <WebView
            source={
              embed
                ? { uri: embed }
                : { html: `<body style="margin:0;background:#000"><video src="${escapeHtml(lesson.url)}" controls playsinline controlslist="nodownload" style="width:100%;height:100%"></video></body>` }
            }
            allowsFullscreenVideo
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
          />
        </View>
      )}
      <Text style={s.h1}>{lesson.title}</Text>
      {lesson.type === "PDF" && lesson.url && <Button title="Open PDF" onPress={() => WebBrowser.openBrowserAsync(lesson.url!)} />}
      {lesson.type === "TEXT" && (
        <Card>
          <Text style={{ fontSize: 16, lineHeight: 24 }}>{lesson.content}</Text>
        </Card>
      )}
      {course.enrolled && (
        <Button
          title={lesson.completed ? "✓ Completed" : "Mark as complete"}
          variant={lesson.completed ? "secondary" : "primary"}
          loading={busy}
          onPress={async () => {
            setBusy(true);
            await api("POST", `/lessons/${lesson.id}/progress`, { completed: !lesson.completed }).catch(() => {});
            await reload();
            setBusy(false);
          }}
        />
      )}
      {next && <Button title={`Next: ${next.title}`} variant="secondary" onPress={() => router.replace(`/lesson/${next.id}?courseId=${courseId}`)} />}
    </ScrollView>
  );
}
