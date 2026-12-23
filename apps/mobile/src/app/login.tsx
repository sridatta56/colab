import { useState } from "react";
import { KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Button, ErrorText, Input, colors, s } from "../components/ui";

export default function Login() {
  const params = useLocalSearchParams<{ step?: string }>();
  const { signIn, refresh } = useAuth();
  const [step, setStep] = useState<"phone" | "otp" | "name">(params.step === "name" ? "name" : "phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const sendOtp = () =>
    run(async () => {
      const r = await api<{ devCode?: string }>("POST", "/auth/otp", { phone });
      setDevCode(r.devCode ?? null);
      setStep("otp");
    });

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[s.content, { flex: 1, justifyContent: "center" }]}>
        <Text style={[s.h1, { fontSize: 28 }]}>{step === "name" ? "What's your name?" : "Welcome"}</Text>
        <Text style={s.muted}>{step === "phone" ? "Log in with your mobile number" : step === "otp" ? `Enter the code sent to +91 ${phone}` : "Your teachers will see this name"}</Text>

        {step === "phone" && (
          <>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Input value="+91" editable={false} style={{ width: 60, color: colors.muted }} />
              <Input style={{ flex: 1 }} keyboardType="number-pad" maxLength={10} placeholder="Mobile number" value={phone} onChangeText={(t) => setPhone(t.replace(/\D/g, ""))} autoComplete="tel" />
            </View>
            <Button title="Send OTP" onPress={sendOtp} loading={busy} disabled={phone.length !== 10} />
          </>
        )}

        {step === "otp" && (
          <>
            {devCode && <Text style={{ color: "#92400e", backgroundColor: "#fffbeb", padding: 8, borderRadius: 8 }}>Development mode: code {devCode}</Text>}
            <Input keyboardType="number-pad" maxLength={6} placeholder="6-digit code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ""))} autoComplete="sms-otp" textContentType="oneTimeCode" style={{ letterSpacing: 8, textAlign: "center", fontSize: 22 }} autoFocus />
            <Button
              title="Verify"
              loading={busy}
              disabled={code.length !== 6}
              onPress={() =>
                run(async () => {
                  const r = await api<{ token: string; needsProfile: boolean }>("POST", "/auth/verify", { phone, code });
                  await signIn(r.token);
                  if (r.needsProfile) setStep("name");
                  else router.replace("/");
                })
              }
            />
            <Button title="Change number" variant="secondary" onPress={() => setStep("phone")} />
          </>
        )}

        {step === "name" && (
          <>
            <Input placeholder="Full name" value={name} onChangeText={setName} autoFocus autoComplete="name" />
            <Button
              title="Continue"
              loading={busy}
              disabled={name.trim().length < 2}
              onPress={() =>
                run(async () => {
                  await api("PATCH", "/me", { name: name.trim() });
                  await refresh();
                  router.replace("/");
                })
              }
            />
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
