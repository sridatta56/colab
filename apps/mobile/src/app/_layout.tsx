import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AuthProvider } from "../lib/auth";

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerTintColor: "#0f172a", contentStyle: { backgroundColor: "#f8fafc" } }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="home" options={{ title: "My institutes" }} />
        <Stack.Screen name="institute/[iid]" options={{ headerShown: false }} />
        <Stack.Screen name="course/[cid]" options={{ title: "Course" }} />
        <Stack.Screen name="lesson/[lid]" options={{ title: "Lesson" }} />
        <Stack.Screen name="test/[tid]" options={{ title: "Test", gestureEnabled: false }} />
        <Stack.Screen name="result/[aid]" options={{ title: "Result" }} />
        <Stack.Screen name="payment" options={{ headerShown: false }} />
      </Stack>
    </AuthProvider>
  );
}
