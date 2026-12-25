package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestNormalizeGif(t *testing.T) {
	for name, test := range map[string]struct {
		raw  string
		want gifResult
		ok   bool
	}{
		"small gif with the xs preview": {
			`{"id":42,"title":" Happy panda ","file":{
				"xs":{"gif":{"url":"https://static.klipy.com/xs.gif","width":50,"height":25}},
				"sm":{"gif":{"url":"https://static.klipy.com/sm.gif","width":200,"height":100}}}}`,
			gifResult{"42", "https://static.klipy.com/xs.gif", "https://static.klipy.com/sm.gif", 200, 100, "Happy panda"}, true,
		},
		"falls back to another size": {
			`{"id":"a","file":{"md":{"gif":{"url":"https://static.klipy.com/md.gif","width":2,"height":1}}}}`,
			gifResult{"a", "https://static.klipy.com/md.gif", "https://static.klipy.com/md.gif", 2, 1, ""}, true,
		},
		"other host": {`{"id":1,"file":{"sm":{"gif":{"url":"https://evil.test/a.gif","width":2,"height":1}}}}`, gifResult{}, false},
		"no size":    {`{"id":1,"file":{"sm":{"gif":{"url":"https://static.klipy.com/a.gif","width":0,"height":1}}}}`, gifResult{}, false},
		"ad":         {`{"type":"ad"}`, gifResult{}, false},
		"null":       {`null`, gifResult{}, false},
	} {
		got, ok := normalizeGif(json.RawMessage(test.raw))
		if ok != test.ok || got != test.want {
			t.Errorf("%s: got %+v, %v", name, got, ok)
		}
	}
}

func TestGifSearch(t *testing.T) {
	var path string
	var query map[string][]string
	klipy := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path, query = r.URL.Path, r.URL.Query()
		_, _ = w.Write([]byte(`{"data":{"data":[{"type":"ad"},{"id":1,"file":{"sm":{"gif":{"url":"https://static.klipy.com/a.gif","width":2,"height":1}}}}]}}`))
	}))
	search := NewGifSearch("secret-key")
	search.url = klipy.URL

	gifs, err := search.Search(context.Background(), "red panda", "auth0|someone")
	if err != nil || len(gifs) != 1 {
		t.Fatalf("Search() = %v, %v", gifs, err)
	}
	if path != "/secret-key/gifs/search" || query["q"][0] != "red panda" {
		t.Fatalf("asked %s %v", path, query)
	}
	if id := query["customer_id"][0]; len(id) != 32 || strings.Contains(id, "someone") {
		t.Fatalf("customer_id = %q", id)
	}
	if _, err := search.Search(context.Background(), "", "auth0|someone"); err != nil || path != "/secret-key/gifs/trending" {
		t.Fatalf("empty search asked %s, %v", path, err)
	}

	klipy.Close()
	if _, err := search.Search(context.Background(), "", "u"); err == nil || strings.Contains(err.Error(), "secret-key") {
		t.Fatalf("unreachable Klipy error = %v, want one without the key", err)
	}
}

func TestGifsNeedAKey(t *testing.T) {
	if NewGifSearch("") != nil {
		t.Fatal("NewGifSearch() without a key should be nil")
	}
}
