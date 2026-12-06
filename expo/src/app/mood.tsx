import { Redirect } from "expo-router";

// The Bamboon tab used to live at /mood: old links land on it.
export default function MoodRedirect() {
  return <Redirect href="/bamboon" />;
}
