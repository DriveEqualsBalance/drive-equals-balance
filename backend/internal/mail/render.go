package mail

import (
	_ "embed"
	"html/template"
	"strings"
)

// layout.html is the one HTML layout for every email: table layout and inline styles, because
// mail apps ignore most CSS. Colours are the site's tokens (src/styles/tokens.css): tarmac page,
// asphalt card, chalk text, kerb small print, signal button. It declares a dark colour scheme so
// mail apps that support it don't invert it.
//
//go:embed layout.html
var layoutHTML string

var layout = template.Must(template.New("email").Parse(layoutHTML))

// HTML renders the message in the site's email layout. origin is PUBLIC_ORIGIN, for the home
// links; assets is where the logo loads from (MAIL_ASSET_ORIGIN), or origin when empty, since a
// preview's own URL is behind Vercel Deployment Protection and mail apps can't fetch images there.
// html/template escapes every value, and rejects javascript: URLs in links.
func (m Message) HTML(origin, assets string) (string, error) {
	if assets == "" {
		assets = origin
	}
	pre := m.Heading
	if len(m.Paras) > 0 {
		pre = m.Paras[0]
	}
	var b strings.Builder
	err := layout.Execute(&b, struct {
		M           Message
		Origin      string
		AssetOrigin string
		Preheader   string
	}{m, origin, assets, pre})
	return b.String(), err
}
