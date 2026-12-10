package content

import (
	"strings"
	"testing"
)

func TestCanAccess(t *testing.T) {
	for _, c := range []struct {
		user, need string
		want       bool
	}{
		{"member", "member", true}, {"premium", "member", true}, {"premium", "premium", true},
		{"member", "premium", false}, {"", "member", false}, {"gold", "member", false},
		{"premium", "gold", false}, {"premium", "", false},
	} {
		if got := CanAccess(c.user, c.need); got != c.want {
			t.Errorf("CanAccess(%q, %q) = %v", c.user, c.need, got)
		}
	}
	if BestTier([]string{"member", "premium", "bogus"}) != "premium" || BestTier(nil) != "" {
		t.Error("BestTier")
	}
}

func TestRenderMarkdownSanitises(t *testing.T) {
	html, err := RenderMarkdown("# Hi\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1)) <img src=x onerror=alert(1)>")
	if err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"<script", "javascript:", "onerror"} {
		if strings.Contains(html, bad) {
			t.Errorf("rendered HTML contains %q: %s", bad, html)
		}
	}
	if !strings.Contains(html, "<h1") {
		t.Errorf("markdown not rendered: %s", html)
	}
}

func TestSeedIsValid(t *testing.T) {
	seen := map[string]bool{}
	premium := 0
	for _, it := range Seed {
		if seen[it.Slug] || Rank(it.RequiredTier) == 0 {
			t.Errorf("bad seed item %+v", it)
		}
		seen[it.Slug] = true
		if it.RequiredTier == "premium" {
			premium++
		}
		if (it.Kind == "article") != (it.BodyMarkdown != "") {
			t.Errorf("%s: articles (only) have bodies", it.Slug)
		}
	}
	if premium == 0 {
		t.Error("seed needs a premium item for the 403 path")
	}
}
