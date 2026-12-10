package api

import (
	"net/http"
	"time"
)

// NavHintCookie tells the statically rendered nav to show "Members" rather than "Sign in". It
// carries no identity and grants nothing (members-api.md §1).
const NavHintCookie = "deb_signed_in"

// Cookies writes and clears the session cookie and the nav hint together.
type Cookies struct {
	Name   string // deb_session in dev, __Host-deb_session elsewhere
	Secure bool
}

// Set writes the session cookie and the nav hint, both living until expires.
func (c Cookies) Set(w http.ResponseWriter, token string, expires time.Time, now time.Time) {
	maxAge := int((expires.Sub(now) + time.Second/2) / time.Second)
	if maxAge < 1 {
		maxAge = 1
	}
	http.SetCookie(w, &http.Cookie{
		Name: c.Name, Value: token, Path: "/", MaxAge: maxAge,
		HttpOnly: true, Secure: c.Secure, SameSite: http.SameSiteLaxMode,
	})
	http.SetCookie(w, &http.Cookie{
		Name: NavHintCookie, Value: "1", Path: "/", MaxAge: maxAge,
		HttpOnly: false, Secure: c.Secure, SameSite: http.SameSiteLaxMode,
	})
}

// Clear expires both cookies.
func (c Cookies) Clear(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name: c.Name, Value: "", Path: "/", MaxAge: -1,
		HttpOnly: true, Secure: c.Secure, SameSite: http.SameSiteLaxMode,
	})
	http.SetCookie(w, &http.Cookie{
		Name: NavHintCookie, Value: "", Path: "/", MaxAge: -1,
		HttpOnly: false, Secure: c.Secure, SameSite: http.SameSiteLaxMode,
	})
}

// Token returns the session token from the request, or "".
func (c Cookies) Token(r *http.Request) string {
	ck, err := r.Cookie(c.Name)
	if err != nil {
		return ""
	}
	return ck.Value
}
