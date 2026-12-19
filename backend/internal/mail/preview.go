package mail

import (
	"html"
	"os"
	"path/filepath"
	"strings"
)

// WritePreviews renders every email (Samples) into dir as <kind>.html and <kind>.txt, plus an
// index.html linking them, so the design can be checked in a browser without sending anything.
func WritePreviews(dir, origin string) error {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	var index strings.Builder
	index.WriteString(`<!DOCTYPE html><meta charset="utf-8"><title>Email previews</title><body style="font-family:system-ui;background:#16181b;color:#f2f3f4;padding:24px"><h1>Email previews</h1><ul>`)
	for _, m := range Samples(origin) {
		h, err := m.HTML(origin, "")
		if err != nil {
			return err
		}
		if err := os.WriteFile(filepath.Join(dir, m.Kind+".html"), []byte(h), 0o644); err != nil {
			return err
		}
		if err := os.WriteFile(filepath.Join(dir, m.Kind+".txt"), []byte("Subject: "+m.Subject+"\n\n"+m.Text()+"\n"), 0o644); err != nil {
			return err
		}
		index.WriteString(`<li><a style="color:#ff6a13" href="` + m.Kind + `.html">` + html.EscapeString(m.Subject) + `</a> (<a style="color:#a3a9b0" href="` + m.Kind + `.txt">text</a>)</li>`)
	}
	index.WriteString("</ul></body>")
	return os.WriteFile(filepath.Join(dir, "index.html"), []byte(index.String()), 0o644)
}
