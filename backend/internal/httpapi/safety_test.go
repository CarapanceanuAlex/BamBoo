package httpapi

import "testing"

func TestReportReasons(t *testing.T) {
	for _, reason := range []string{
		"Impostor (not a giant panda)",
		"Fake profile",
		"Inappropriate photos",
		"Harassment",
		"Spam or scams",
		"Inappropriate messages",
		"Safety concern",
		"Other",
	} {
		if _, ok := reportReasons[reason]; !ok {
			t.Fatalf("report reason %q is not accepted", reason)
		}
	}
	if _, ok := reportReasons["Unknown"]; ok {
		t.Fatal("unknown report reason was accepted")
	}
}
