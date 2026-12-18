package httpapi

import (
	"strings"
	"testing"
)

func validProfile() profileInput {
	return profileInput{
		Name:      "Bao",
		Age:       24,
		Bio:       "Here for the bamboo.",
		Photos:    []profilePhoto{{ID: strings.Repeat("a", 32), Source: "user"}},
		Interests: []string{"tea", "hiking", "books"},
		Location:  "Chengdu",
		Coords:    &coordinates{Lat: 30.66, Lng: 104.06},
	}
}

func TestValidateProfile(t *testing.T) {
	tests := []struct {
		name    string
		change  func(*profileInput)
		wantErr string
	}{
		{name: "valid profile"},
		{
			name: "invalid interest",
			change: func(profile *profileInput) {
				profile.Interests[0] = "not-an-interest"
			},
			wantErr: "Choose interests from the available list.",
		},
		{
			name: "duplicate photo",
			change: func(profile *profileInput) {
				profile.Photos = append(profile.Photos, profile.Photos[0])
			},
			wantErr: "Choose each photo only once.",
		},
		{
			name: "non-uploaded photo",
			change: func(profile *profileInput) {
				profile.Photos[0].Source = "unsplash"
			},
			wantErr: "Upload each profile photo before saving.",
		},
		{
			name: "invalid coordinates",
			change: func(profile *profileInput) {
				profile.Coords.Lat = 91
			},
			wantErr: "Enter valid coordinates.",
		},
		{
			name: "underage",
			change: func(profile *profileInput) {
				profile.Age = 17
			},
			wantErr: "Enter an age from 18 to 99.",
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			profile := validProfile()
			if test.change != nil {
				test.change(&profile)
			}
			got := validateProfile(profile)
			if got != test.wantErr {
				t.Fatalf("validateProfile() = %q, want %q", got, test.wantErr)
			}
		})
	}
}

func TestProfileImageType(t *testing.T) {
	tests := []struct {
		name string
		data []byte
		want string
	}{
		{name: "jpeg", data: []byte{0xff, 0xd8, 0xff, 0x00}, want: "image/jpeg"},
		{name: "png", data: []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}, want: "image/png"},
		{name: "webp", data: []byte("RIFFxxxxWEBPdata"), want: "image/webp"},
		{name: "unsupported", data: []byte("not an image")},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := profileImageType(test.data); got != test.want {
				t.Fatalf("profileImageType() = %q, want %q", got, test.want)
			}
		})
	}
}

func TestPhotoStorageKeyScopesUser(t *testing.T) {
	first := photoStorageKey("auth0|one", strings.Repeat("a", 32))
	second := photoStorageKey("auth0|two", strings.Repeat("a", 32))
	if first == second {
		t.Fatal("photo storage keys should be scoped to the user")
	}
	if strings.Contains(first, "auth0|one") {
		t.Fatal("photo storage key must not expose the Auth0 subject")
	}
}
