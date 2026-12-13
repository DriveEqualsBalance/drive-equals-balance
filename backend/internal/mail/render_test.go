package mail

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const origin = "https://www.example.com"

func TestEveryEmailRenders(t *testing.T) {
	for _, m := range Samples(origin) {
		html, err := m.HTML(origin)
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
	v := VerifyCode("a@example.com", "482913")
	if v.Code != "482913" || !strings.Contains(v.Text(), "482913") || !strings.Contains(v.Text(), "10 minutes") {
		t.Errorf("verify: %+v", v)
	}
	r := ResetLink("a@example.com", origin+"/reset-password/#t=abc")
	if r.Link != origin+"/reset-password/#t=abc" || r.Button == "" || !strings.Contains(r.Text(), "30 minutes") {
		t.Errorf("reset: %+v", r)
	}
	for _, m := range []Message{AccountLocked("a@example.com", origin), PasswordChanged("a@example.com", origin)} {
		if m.Link != origin+"/forgot-password/" {
			t.Errorf("%s: button should go to the reset page, got %q", m.Kind, m.Link)
		}
	}
	a := AlreadyRegistered("a@example.com", origin)
	if a.Link != origin+"/login/" || len(a.Links) != 1 || a.Links[0].URL != origin+"/forgot-password/" {
		t.Errorf("already registered: %+v", a)
	}
}

func TestHTMLEscapesContent(t *testing.T) {
	m := Message{Kind: "x", Subject: "S", Heading: "<b>H</b>", Paras: []string{`<script>alert(1)</script>`}, Link: "javascript:alert(1)", Button: "Go"}
	html, err := m.HTML(origin)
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
