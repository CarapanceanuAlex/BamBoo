package httpapi

import "testing"

func TestValidatePreferences(t *testing.T) {
	maxDistance := 25
	valid := discoveryPreferences{
		MinAge:        18,
		MaxAge:        99,
		MaxDistanceKm: &maxDistance,
		Interests:     []string{"tea", "hiking", "books"},
	}
	if message := validatePreferences(valid); message != "" {
		t.Fatalf("validatePreferences() = %q", message)
	}

	valid.MaxAge = 17
	if message := validatePreferences(valid); message == "" {
		t.Fatal("validatePreferences() accepted an invalid age range")
	}

	valid.MaxAge = 99
	valid.Interests = []string{"tea", "hiking", "unknown"}
	if message := validatePreferences(valid); message == "" {
		t.Fatal("validatePreferences() accepted an unknown interest")
	}

	for _, interests := range [][]string{{}, {"tea"}, {"tea", "hiking", "books", "calligraphy"}} {
		valid.Interests = interests
		if message := validatePreferences(valid); message != "" {
			t.Fatalf("validatePreferences() with %d interests = %q", len(interests), message)
		}
	}
	valid.Interests = make([]string, 6)
	if message := validatePreferences(valid); message != "Pick at most 5 interests." {
		t.Fatalf("validatePreferences() with 6 interests = %q", message)
	}
}

func TestValidEmail(t *testing.T) {
	if !validEmail("panda@example.com") {
		t.Fatal("validEmail() rejected a valid address")
	}
	if validEmail("not-an-email") {
		t.Fatal("validEmail() accepted an invalid address")
	}
}
