package mail

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

const origin = "https://www.example.com"

func TestEveryEmailRenders(t *testing.T) {
	for _, m := range Samples(origin) {
		html, err := m.HTML(origin, "")
		if err != nil {
			t.Fatalf("%s: %v", m.Kind, err)
		}
		text := m.Text()
		if m.Subject == "" || m.Heading == "" || len(m.Paras) == 0 {
			t.Errorf("%s: missing subject, heading or paragraphs", m.Kind)
		}
		for _, want := range []string{m.Heading, m.Subject, origin + "/apple-touch-icon.png", `content="dark"`} {
			if !strings.Contains(html, strings.ReplaceAll(want, "'", "&#39;")) {
				t.Errorf("%s: html lacks %q", m.Kind, want)
			}
		}
		for _, p := range m.Paras {
			if !strings.Contains(text, p) {
				t.Errorf("%s: text lacks paragraph %q", m.Kind, p)
			}
		}
		if m.Code != "" && (!strings.Contains(html, m.Code) || !strings.Contains(text, m.Code)) {
			t.Errorf("%s: code missing from html or text", m.Kind)
		}
		if m.Link != "" && (!strings.Contains(html, `href="`+m.Link+`"`) || !strings.Contains(text, m.Link)) {
			t.Errorf("%s: button link missing from html or text", m.Kind)
		}
		for _, l := range m.Links {
			if !strings.Contains(html, `href="`+l.URL+`"`) || !strings.Contains(text, l.URL) {
				t.Errorf("%s: link %s missing from html or text", m.Kind, l.URL)
			}
		}
	}
}

func TestEmailContent(t *testing.T) {
	link := "https://auth.example.test/magic-link/verify?token=abc"
	m := SignInLinkExpiring("a@example.com", link, 15*time.Minute)
	if m.Kind != KindSignInLink || m.Subject != "Your sign-in link for Drive Equals Balance" || m.Link != link || m.Button == "" {
		t.Errorf("sign-in link: %+v", m)
	}
	if text := m.Text(); !strings.Contains(text, link) || !strings.Contains(text, "works once") || !strings.Contains(text, "expires in 15 minutes") {
		t.Errorf("sign-in link text %q", text)
	}
	// Rounded to whole minutes; singular for one; "soon" when unknown or already past.
	for d, want := range map[time.Duration]string{
		14*time.Minute + 40*time.Second: "expires in 15 minutes",
		70 * time.Second:                "expires in 1 minute",
		0:                               "expires soon",
		-time.Minute:                    "expires soon",
		20 * time.Second:                "expires soon",
	} {
		if text := SignInLinkExpiring("a@example.com", link, d).Text(); !strings.Contains(text, want) {
			t.Errorf("expiry %v: text lacks %q: %q", d, want, text)
		}
	}
	if text := SignInLink("a@example.com", link).Text(); !strings.Contains(text, "expires soon") {
		t.Errorf("SignInLink without an expiry: %q", text)
	}
	if m := InviteOnly("a@example.com"); m.Link != "" || m.Kind != KindInviteOnly {
		t.Errorf("invite only: %+v", m)
	}
}

// Only the emails Neon Auth leaves to us remain: no password-era templates.
func TestOnlyCurrentKinds(t *testing.T) {
	var kinds []string
	for _, m := range Samples(origin) {
		kinds = append(kinds, m.Kind)
	}
	if got, want := strings.Join(kinds, ","), "sign_in_link,invite_only,account_deleted"; got != want {
		t.Errorf("Samples kinds = %s, want %s", got, want)
	}
}

func TestHTMLEscapesContent(t *testing.T) {
	m := Message{Kind: "x", Subject: "S", Heading: "<b>H</b>", Paras: []string{`<script>alert(1)</script>`}, Link: "javascript:alert(1)", Button: "Go"}
	html, err := m.HTML(origin, "")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(html, "<script>alert") || strings.Contains(html, "<b>H</b>") || strings.Contains(html, `href="javascript:`) {
		t.Errorf("content not escaped: %s", html)
	}
}

func TestWritePreviews(t *testing.T) {
	dir := t.TempDir()
	if err := WritePreviews(dir, origin); err != nil {
		t.Fatal(err)
	}
	for _, m := range Samples(origin) {
		for _, ext := range []string{".html", ".txt"} {
			if _, err := os.Stat(filepath.Join(dir, m.Kind+ext)); err != nil {
				t.Error(err)
			}
		}
	}
}

// The logo can come from another origin than the links: a preview's own URL is behind Vercel
// Deployment Protection, which mail apps' image proxies can't get past.
func TestLogoFromAssetOrigin(t *testing.T) {
	const assets = "https://assets.example.com"
	m := Samples(origin)[0]
	html, err := m.HTML(origin, assets)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(html, `src="`+assets+`/apple-touch-icon.png"`) {
		t.Errorf("logo not from %s", assets)
	}
	if strings.Contains(html, origin+"/apple-touch-icon.png") {
		t.Error("logo still from the link origin")
	}
	if !strings.Contains(html, `href="`+origin+`/"`) {
		t.Error("home link no longer uses the link origin")
	}
	// Empty: the logo comes from the link origin.
	html, _ = m.HTML(origin, "")
	if !strings.Contains(html, `src="`+origin+`/apple-touch-icon.png"`) {
		t.Error("empty asset origin: logo not from the link origin")
	}
}

func TestAccountDeletedNamesWhatWasDeleted(t *testing.T) {
	const want = "including your progress, Pass Plan and theory test results, have been deleted."
	if got := AccountDeleted("rider@example.com").Paras[0]; !strings.Contains(got, want) {
		t.Errorf("got %q, want it to contain %q", got, want)
	}
}
