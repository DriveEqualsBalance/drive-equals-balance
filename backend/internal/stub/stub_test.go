package stub

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
)

func call(h http.Handler, method, target string, signedIn bool, hdr map[string]string, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, target, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	req.Header.Set("Origin", "http://localhost:3000")
	if signedIn {
		req.Header.Set("Cookie", "deb_session=x")
	}
	for k, v := range hdr {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestStubServesTheWholeContract(t *testing.T) {
	s := New("deb_session")
	h := s.Handler("http://localhost:3000")
	bodies := map[string]string{
		"PUT /api/progress/{slug}": `{"completed":true}`,
	}
	for _, rt := range api.Routes(s) {
		target := rt.Path
		if rt.Example != "" {
			target = rt.Example
		}
		rec := call(h, rt.Method, target, true, nil, bodies[rt.Key()])
		if rt.Access == api.Cron {
			// The stub has no CRON_SECRET, so its Cron routes stay closed; the frontend never calls them.
			if rec.Code != 401 {
				t.Errorf("%s signed in = %d, want 401 (no cron secret in the stub)", rt.Key(), rec.Code)
			}
			continue
		}
		if api.SignedWebhooks[rt.Key()] {
			// The stub has no Neon branch, so it refuses every webhook; Neon never calls the stub.
			if rec.Code != 401 {
				t.Errorf("%s = %d, want 401 (the stub verifies no signatures)", rt.Key(), rec.Code)
			}
			continue
		}
		if rec.Code >= 300 {
			t.Errorf("%s signed in = %d %s", rt.Key(), rec.Code, rec.Body)
		}
		if rt.Access != api.Public {
			if rec := call(h, rt.Method, target, false, nil, bodies[rt.Key()]); rec.Code != 401 {
				t.Errorf("%s anonymous = %d, want 401", rt.Key(), rec.Code)
			}
		}
	}
}

func TestStubScenariosAndFixtures(t *testing.T) {
	h := New("deb_session").Handler("http://localhost:3000")
	for name := range Scenarios {
		rec := call(h, "GET", "/api/me", false, map[string]string{ScenarioHeader: name}, "")
		if !strings.Contains(rec.Body.String(), `"error":"`+name+`"`) {
			t.Errorf("scenario %s: %d %s", name, rec.Code, rec.Body)
		}
	}
	if rec := call(h, "GET", "/api/content/advanced-cornering", true, nil, ""); rec.Code != 403 || !strings.Contains(rec.Body.String(), `"requiredTier":"premium"`) {
		t.Errorf("premium = %d %s", rec.Code, rec.Body)
	}
}
