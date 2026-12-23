import { Tabs } from "expo-router/tabs";
import { Pressable, Text } from "react-native";
import { router, useGlobalSearchParams } from "expo-router";
import { useAuth } from "../../../lib/auth";

export default function InstituteTabs() {
  const { iid } = useGlobalSearchParams<{ iid: string }>();
  const { me } = useAuth();
  const m = me?.memberships.find((x) => x.instituteId === iid);
  const color = m?.brandColor ?? "#4f46e5";
  return (
    <Tabs
      screenOptions={{
        headerTitle: m?.instituteName ?? "",
        headerTintColor: "#fff",
        headerStyle: { backgroundColor: color },
        tabBarActiveTintColor: color,
        tabBarIconStyle: { display: "none" },
        tabBarLabelStyle: { fontSize: 14, fontWeight: "600" },
        headerRight: () => (
          <Pressable onPress={() => router.push("/home")} style={{ paddingHorizontal: 16 }} accessibilityLabel="Switch institute">
            <Text style={{ color: "#fff", fontWeight: "600" }}>Switch</Text>
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Courses" }} />
      <Tabs.Screen name="live" options={{ title: "Live" }} />
      <Tabs.Screen name="tests" options={{ title: "Tests" }} />
    </Tabs>
  );
}
