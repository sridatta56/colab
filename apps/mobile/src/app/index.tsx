import { Redirect } from "expo-router";
import { useAuth } from "../lib/auth";
import { Loading } from "../components/ui";

export default function Index() {
  const { ready, me } = useAuth();
  if (!ready) return <Loading />;
  if (!me) return <Redirect href="/login" />;
  if (!me.user.name) return <Redirect href="/login?step=name" />;
  // Jump straight in when the student belongs to exactly one institute.
  if (me.memberships.length === 1) return <Redirect href={`/institute/${me.memberships[0].instituteId}`} />;
  return <Redirect href="/home" />;
}
