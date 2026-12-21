package httpapi

import "testing"

func TestValidateMessage(t *testing.T) {
	valid := messageInput{
		Text:     "hello",
		ClientID: "client-1",
	}
	if message := validateMessage(valid); message != "" {
		t.Fatalf("validateMessage() = %q", message)
	}

	valid.GIF = &gifInput{
		URL:    "https://static.klipy.com/example.gif",
		Width:  320,
		Height: 180,
	}
	valid.Photos = []chatPhoto{{URL: "https://example.com/photo", Width: 100, Height: 100}}
	if message := validateMessage(valid); message == "" {
		t.Fatal("validateMessage() accepted photos with a GIF")
	}

	valid.GIF = nil
	valid.Photos = nil
	valid.Gift = &giftInput{Kind: "bamboo", Count: 1}
	valid.Text = ""
	if message := validateMessage(valid); message != "" {
		t.Fatalf("validateMessage() rejected a valid gift: %q", message)
	}
}

func TestMessagePreview(t *testing.T) {
	if got := messagePreview("hello", nil, nil, nil); got != "hello" {
		t.Fatalf("messagePreview() = %q", got)
	}
	if got := messagePreview("", []chatPhoto{{}}, nil, nil); got != "📷 Photo" {
		t.Fatalf("messagePreview() = %q", got)
	}
	if got := messagePreview("", nil, &giftInput{Kind: "lantern", Count: 1}, nil); got != "🎁 Lantern" {
		t.Fatalf("messagePreview() = %q", got)
	}
}

func TestWebpDimensions(t *testing.T) {
	data := []byte{
		'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P',
		'V', 'P', '8', 'X', 10, 0, 0, 0,
		0, 0, 0, 0,
		0x63, 0x00, 0x00,
		0x65, 0x00, 0x00,
	}
	width, height, err := webpDimensions(data)
	if err != nil {
		t.Fatal(err)
	}
	if width != 100 || height != 102 {
		t.Fatalf("dimensions = %d x %d", width, height)
	}
}

func TestChatPhotoKey(t *testing.T) {
	match := "11111111-1111-1111-1111-111111111111"
	photoID := "0123456789abcdef0123456789abcdef"
	key := chatPhotoStorageKey("auth0|me", match, photoID)
	signed := "https://bucket.example/" + key + "?X-Amz-Signature=abc"
	if got, ok := chatPhotoKey(signed, "auth0|me", match); !ok || got != key {
		t.Fatalf("own upload refused: %q %v", got, ok)
	}
	if _, ok := chatPhotoKey(signed, "auth0|other", match); ok {
		t.Fatal("someone else's upload accepted")
	}
	if _, ok := chatPhotoKey("https://evil.example/pixel.gif", "auth0|me", match); ok {
		t.Fatal("outside URL accepted")
	}
}
