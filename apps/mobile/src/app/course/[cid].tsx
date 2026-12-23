import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { formatINR, type CheckoutBreakdown, type CourseDetailDTO } from "@lms/shared";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { payInBrowser, type CheckoutSession } from "../../lib/payments";
import { Button, Card, ErrorText, Input, Loading, colors, s } from "../../components/ui";

export default function Course() {
  const { cid } = useLocalSearchParams<{ cid: string }>();
  const { data: course, error, reload } = useApi<CourseDetailDTO>(`/courses/${cid}`);
  const [coupon, setCoupon] = useState("");
  const [applied, setApplied] = useState<string | undefined>();
  const [quote, setQuote] = useState<CheckoutBreakdown | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);

  useEffect(() => {
    if (!course || course.enrolled) return;
    api<CheckoutBreakdown>("POST", `/courses/${cid}/quote`, { coupon: applied })
      .then((q) => (setQuote(q), setQuoteError(null)))
      .catch((e) => (setQuoteError(e.message), setApplied(undefined)));
  }, [course, cid, applied]);

  if (!course) return error ? <ErrorText>{error}</ErrorText> : <Loading />;

  async function buy() {
    setBuying(true);
    try {
      const res = await api<CheckoutSession | { enrolled: true }>("POST", `/courses/${cid}/checkout`, { coupon: applied });
      if ("enrolled" in res || (await payInBrowser(res)) === "paid") {
        Alert.alert("You're enrolled!", "Start learning now.");
        reload();
      }
    } catch (e) {
      Alert.alert("Payment", (e as Error).message);
    } finally {
      setBuying(false);
    }
  }

  const free = quote?.studentPaysPaise === 0;
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen options={{ title: course.title }} />
      <Text style={s.h1}>{course.title}</Text>
      {!!course.description && <Text style={s.muted}>{course.description}</Text>}

      {course.enrolled ? (
        <Card>
          <Text style={s.muted}>Your progress</Text>
          <Text style={[s.h1, { marginTop: 4 }]}>{course.progressPercent}%</Text>
        </Card>
      ) : (
        <Card style={{ gap: 8 }}>
          {quote && (
            <>
              <Line label="Course price" value={course.pricePaise ? formatINR(course.pricePaise) : "Free"} />
              {quote.discountPaise > 0 && <Line label={`Coupon ${applied}`} value={`−${formatINR(quote.discountPaise)}`} color={colors.green} />}
              {quote.commissionMode === "ADD_TO_STUDENT" && !free && (
                <>
                  <Line label="Platform fee" value={formatINR(quote.commissionPaise)} muted />
                  <Line label="GST on platform fee" value={formatINR(quote.commissionGstPaise)} muted />
                </>
              )}
              <Line label="Total" value={free ? "Free" : formatINR(quote.studentPaysPaise)} bold />
            </>
          )}
          {course.pricePaise > 0 && (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Input style={{ flex: 1 }} placeholder="Coupon code" autoCapitalize="characters" value={coupon} onChangeText={setCoupon} />
              <Button title="Apply" variant="secondary" onPress={() => setApplied(coupon.trim().toUpperCase() || undefined)} />
            </View>
          )}
          <ErrorText>{quoteError}</ErrorText>
          <Button title={free ? "Enrol for free" : quote ? `Buy now · ${formatINR(quote.studentPaysPaise)}` : "Buy now"} onPress={buy} loading={buying} disabled={!quote} />
        </Card>
      )}

      {course.modules.map((m) => (
        <Card key={m.id} style={{ padding: 0 }}>
          <Text style={[s.h2, { padding: 14, borderBottomWidth: 1, borderColor: colors.border }]}>{m.title}</Text>
          {m.lessons.map((l) => {
            const open = l.url !== undefined || l.content !== undefined;
            return (
              <Pressable key={l.id} disabled={!open} onPress={() => router.push(`/lesson/${l.id}?courseId=${course.id}`)} style={({ pressed }) => [{ padding: 14, flexDirection: "row", alignItems: "center", gap: 10 }, pressed && { backgroundColor: "#f1f5f9" }]}>
                <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: l.completed ? colors.green : "#cbd5e1", backgroundColor: l.completed ? colors.green : "transparent" }} />
                <Text style={{ flex: 1, color: open ? colors.text : colors.muted }}>{l.title}</Text>
                <Text style={s.muted}>{open ? (l.isPreview && !course.enrolled ? "Preview" : l.type.toLowerCase()) : "🔒"}</Text>
              </Pressable>
            );
          })}
        </Card>
      ))}
    </ScrollView>
  );
}

function Line({ label, value, bold, muted, color }: { label: string; value: string; bold?: boolean; muted?: boolean; color?: string }) {
  const style = { fontWeight: bold ? ("700" as const) : ("400" as const), color: color ?? (muted ? colors.muted : colors.text), fontSize: bold ? 17 : 15 };
  return (
    <View style={s.row}>
      <Text style={style}>{label}</Text>
      <Text style={style}>{value}</Text>
    </View>
  );
}
