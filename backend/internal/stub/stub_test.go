package stub

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/quiz"
)

func call(h http.Handler, method, target string, signedIn bool, hdr map[string]string, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, target, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	req.Header.Set("Origin", "http://localhost:3000")
	if signedIn {
		req.Header.Set("Authorization", "Bearer "+DemoToken)
	}
	for k, v := range hdr {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestStubServesTheWholeContract(t *testing.T) {
	s := New()
	h := s.Handler("http://localhost:3000")
	bodies := map[string]string{
		"PUT /api/progress/{slug}": `{"completed":true}`,
		"PUT /api/pass-plan":       `{"state":{"path":"first"}}`,
		"POST /api/quiz/attempts":  `{"scope":"m1-u-turn"}`,
	}
	for _, rt := range api.Routes(s) {
		target := rt.Path
		if rt.Example != "" {
			target = rt.Example
		}
		if rt.Key() == "POST /api/quiz/attempts/{id}/answers" {
			// Answering needs a real attempt: start one (now, as earlier routes may reset the stub).
			var started api.QuizAttempt
			if err := json.Unmarshal(call(h, "POST", "/api/quiz/attempts", true, nil, `{"scope":"m1-u-turn"}`).Body.Bytes(), &started); err != nil || len(started.Questions) != quiz.AreaSize {
				t.Fatalf("start quiz: %v %+v", err, started)
			}
			target = "/api/quiz/attempts/" + started.ID + "/answers"
			bodies[rt.Key()] = `{"question":"` + started.Questions[0].ID + `","choice":0}`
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
	h := New().Handler("http://localhost:3000")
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

func TestStubIdentity(t *testing.T) {
	h := New().Handler("http://localhost:3000")
	me := func(authz string) string {
		hdr := map[string]string{}
		if authz != "" {
			hdr["Authorization"] = authz
		}
		rec := call(h, "GET", "/api/me", false, hdr, "")
		if rec.Code != 200 {
			t.Fatalf("%q: %d %s", authz, rec.Code, rec.Body)
		}
		return rec.Body.String()
	}
	got := me("Bearer stub:u_demo")
	for _, want := range []string{`"id":"u_demo"`, `"email":"rider@example.com"`, `"name":"Sam Rider"`, `"tiers":["member"]`, `"reauthUntil":null`} {
		if !strings.Contains(got, want) {
			t.Errorf("demo /api/me missing %s: %s", want, got)
		}
	}
	for _, authz := range []string{"", "Bearer stub:u_other", "Bearer stub:", "Bearer u_demo", "Bearer stub:u_demo extra", "Basic stub:u_demo"} {
		if got := me(authz); !strings.Contains(got, `"user":null`) {
			t.Errorf("%q should have no identity: %s", authz, got)
		}
	}
	// A cookie no longer signs anyone in.
	rec := call(h, "GET", "/api/content", false, map[string]string{"Cookie": "deb_session=x"}, "")
	if rec.Code != 401 {
		t.Errorf("cookie = %d, want 401", rec.Code)
	}
}

func TestStubDeleteAccountDataResetsDemoState(t *testing.T) {
	h := New().Handler("http://localhost:3000")
	if rec := call(h, "PUT", "/api/progress/roundabouts-101", true, nil, `{"completed":true}`); rec.Code != 200 {
		t.Fatalf("put = %d %s", rec.Code, rec.Body)
	}
	if rec := call(h, "DELETE", "/api/account/data", true, nil, ""); rec.Code != 204 {
		t.Fatalf("delete = %d %s", rec.Code, rec.Body)
	}
	if rec := call(h, "DELETE", "/api/account/data", true, nil, ""); rec.Code != 204 {
		t.Fatalf("second delete = %d", rec.Code)
	}
	if rec := call(h, "GET", "/api/content", true, nil, ""); strings.Contains(rec.Body.String(), `"completed":true`) {
		t.Errorf("progress survived the reset: %s", rec.Body)
	}
}

func TestStubRefusesProduction(t *testing.T) {
	env := func(m map[string]string) func(string) string { return func(k string) string { return m[k] } }
	for _, m := range []map[string]string{{"VERCEL_ENV": "production"}, {"APP_ENV": "production"}} {
		if err := Guard(env(m)); err == nil {
			t.Errorf("%v: stub must refuse to start", m)
		}
	}
	for _, m := range []map[string]string{{}, {"VERCEL_ENV": "preview"}, {"APP_ENV": "development"}} {
		if err := Guard(env(m)); err != nil {
			t.Errorf("%v: %v", m, err)
		}
	}
}

// DELETE /api/account/data honours the delete-only scenarios reauth (409) and retry (502), with
// the real server's bodies, and leaves the demo state alone.
func TestStubDeleteAccountDataScenarios(t *testing.T) {
	h := New().Handler("http://localhost:3000")
	if rec := call(h, "PUT", "/api/progress/roundabouts-101", true, nil, `{"completed":true}`); rec.Code != 200 {
		t.Fatalf("put = %d %s", rec.Code, rec.Body)
	}
	for scenario, want := range map[string]struct {
		code   int
		reason string
	}{"reauth": {409, "reauth"}, "retry": {502, "retry"}} {
		rec := call(h, "DELETE", "/api/account/data", true, map[string]string{ScenarioHeader: scenario}, "")
		if rec.Code != want.code || !strings.Contains(rec.Body.String(), `"reason":"`+want.reason+`"`) {
			t.Errorf("%s: %d %s", scenario, rec.Code, rec.Body)
		}
	}
	if rec := call(h, "GET", "/api/content", true, nil, ""); !strings.Contains(rec.Body.String(), `"completed":true`) {
		t.Errorf("a scenario reset the demo state: %s", rec.Body)
	}
}
