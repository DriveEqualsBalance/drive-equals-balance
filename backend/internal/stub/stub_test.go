package stub

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/quiz"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/theory"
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
		"PUT /api/progress/{slug}":  `{"completed":true}`,
		"PUT /api/pass-plan":        `{"state":{"path":"first"}}`,
		"POST /api/quiz/attempts":   `{"scope":"m1-u-turn"}`,
		"POST /api/theory/attempts": `{}`,
		"POST /api/theory/quizzes":  `{"topic":"signs"}`,
		"POST /api/cbt/rounds":      `{"section":"B1","kind":"practice"}`,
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
		if rt.Key() == "POST /api/cbt/rounds/{id}/answers" {
			var started api.CbtRound
			if err := json.Unmarshal(call(h, "POST", "/api/cbt/rounds", true, nil, bodies["POST /api/cbt/rounds"]).Body.Bytes(), &started); err != nil || len(started.Questions) == 0 {
				t.Fatalf("start CBT round: %v %+v", err, started)
			}
			target = "/api/cbt/rounds/" + started.ID + "/answers"
			bodies[rt.Key()] = `{"question":"` + started.Questions[0].ID + `","choice":null}`
		}
		if rt.Key() == "POST /api/theory/quizzes/{id}/answers" {
			var started api.TheoryQuiz
			if err := json.Unmarshal(call(h, "POST", "/api/theory/quizzes", true, nil, `{"topic":"signs"}`).Body.Bytes(), &started); err != nil || len(started.Questions) == 0 {
				t.Fatalf("start topic quiz: %v %+v", err, started)
			}
			target = "/api/theory/quizzes/" + started.ID + "/answers"
			bodies[rt.Key()] = `{"question":"` + started.Questions[0].ID + `","choice":0}`
		}
		if strings.HasPrefix(rt.Key(), "PUT /api/theory/attempts/") || strings.HasPrefix(rt.Key(), "POST /api/theory/attempts/{id}") || rt.Key() == "GET /api/theory/attempts/latest" || rt.Key() == "GET /api/theory/attempts/{id}" {
			// Saving, finishing and the latest result need a real test: start one and answer it all
			// (and finish it, for latest).
			var started api.TheoryAttempt
			if err := json.Unmarshal(call(h, "POST", "/api/theory/attempts", true, nil, `{}`).Body.Bytes(), &started); err != nil || len(started.Questions) == 0 {
				t.Fatalf("start theory test: %v %+v", err, started)
			}
			for _, q := range started.Questions {
				call(h, "PUT", "/api/theory/attempts/"+started.ID+"/answers/"+q.ID, true, nil, `{"choice":0,"flagged":false}`)
			}
			target = "/api/theory/attempts/" + started.ID + "/finish"
			bodies[rt.Key()] = ""
			if rt.Method == "PUT" {
				target = "/api/theory/attempts/" + started.ID + "/answers/" + started.Questions[0].ID
				bodies[rt.Key()] = `{"choice":0,"flagged":false}`
			}
			if rt.Method == "GET" {
				call(h, "POST", target, true, nil, "")
				target = rt.Path
				if rt.Key() == "GET /api/theory/attempts/{id}" {
					target = "/api/theory/attempts/" + started.ID
				}
			}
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

// The stub's theory test round-trips like the real server: start, save, resume, finish, latest.
func TestStubTheory(t *testing.T) {
	h := New().Handler("http://localhost:3000")
	if rec := call(h, "GET", "/api/theory/topics/loading", true, nil, ""); rec.Code != 200 {
		t.Fatalf("study = %d", rec.Code)
	} else {
		var st api.TheoryStudy
		if err := json.Unmarshal(rec.Body.Bytes(), &st); err != nil || st.Topic != "loading" || len(st.Questions) < theory.MinPerTopic || st.Questions[0].Explain == "" {
			t.Fatalf("study: %v %+v", err, st)
		}
	}
	if rec := call(h, "GET", "/api/theory/topics/nope", true, nil, ""); rec.Code != 404 {
		t.Fatalf("study an unknown topic = %d", rec.Code)
	}
	if rec := call(h, "GET", "/api/theory/attempts/current", true, nil, ""); rec.Code != 404 {
		t.Fatalf("current before start = %d", rec.Code)
	}
	rec := call(h, "POST", "/api/theory/attempts", true, nil, `{}`)
	var a api.TheoryAttempt
	if err := json.Unmarshal(rec.Body.Bytes(), &a); err != nil || rec.Code != 201 || len(a.Questions) != 50 || a.PassMark != 43 {
		t.Fatalf("start: %d %v %+v", rec.Code, err, a)
	}
	if strings.Contains(rec.Body.String(), `"answer"`) {
		t.Fatal("start leaks answers")
	}
	put := func(q, body string) int {
		return call(h, "PUT", "/api/theory/attempts/"+a.ID+"/answers/"+q, true, nil, body).Code
	}
	if c := put(a.Questions[0].ID, `{"choice":4,"flagged":false}`); c != 400 {
		t.Fatalf("bad choice = %d", c)
	}
	if c := put("nope", `{"choice":0,"flagged":false}`); c != 400 {
		t.Fatalf("bad question = %d", c)
	}
	if c := put(a.Questions[0].ID, `{"choice":1,"flagged":true}`); c != 204 {
		t.Fatalf("save = %d", c)
	}
	if rec := call(h, "POST", "/api/theory/attempts/"+a.ID+"/finish", true, nil, ""); rec.Code != 409 || !strings.Contains(rec.Body.String(), "unanswered") {
		t.Fatalf("early finish = %d %s", rec.Code, rec.Body)
	}
	var cur api.TheoryAttempt
	_ = json.Unmarshal(call(h, "GET", "/api/theory/attempts/current", true, nil, "").Body.Bytes(), &cur)
	if cur.ID != a.ID || cur.Answers[a.Questions[0].ID] != 1 || len(cur.Flags) != 1 {
		t.Fatalf("current: %+v", cur)
	}
	for _, q := range a.Questions {
		if c := put(q.ID, `{"choice":0,"flagged":false}`); c != 204 {
			t.Fatalf("save %s = %d", q.ID, c)
		}
	}
	rec = call(h, "POST", "/api/theory/attempts/"+a.ID+"/finish", true, nil, "")
	var res api.TheoryResult
	if err := json.Unmarshal(rec.Body.Bytes(), &res); err != nil || rec.Code != 200 || res.Total != 50 || len(res.Questions) != 50 {
		t.Fatalf("finish: %d %v %+v", rec.Code, err, res)
	}
	if c := put(a.Questions[0].ID, `{"choice":0,"flagged":false}`); c != 409 {
		t.Fatalf("save after finish = %d", c)
	}
	if rec := call(h, "GET", "/api/theory/attempts/latest", true, nil, ""); rec.Code != 200 || !strings.Contains(rec.Body.String(), a.ID) {
		t.Fatalf("latest = %d", rec.Code)
	}
	if rec := call(h, "GET", "/api/theory/attempts/current", true, nil, ""); rec.Code != 404 {
		t.Fatalf("current after finish = %d", rec.Code)
	}
}

func TestStubTopicQuizAndHistory(t *testing.T) {
	h := New().Handler("http://localhost:3000")
	rec := call(h, "POST", "/api/theory/quizzes", true, nil, `{"topic":"loading"}`)
	var q api.TheoryQuiz
	if err := json.Unmarshal(rec.Body.Bytes(), &q); err != nil || rec.Code != 201 || len(q.Questions) != 10 || q.PassMark != 9 || q.Title != "Motorcycle loading" {
		t.Fatalf("start: %d %v %+v", rec.Code, err, q)
	}
	if strings.Contains(rec.Body.String(), `"answer"`) {
		t.Fatal("start leaks answers")
	}
	if rec := call(h, "POST", "/api/theory/quizzes", true, nil, `{"topic":"nope"}`); rec.Code != 404 {
		t.Fatalf("unknown topic = %d", rec.Code)
	}
	var last api.QuizResult
	for _, x := range q.Questions {
		rec := call(h, "POST", "/api/theory/quizzes/"+q.ID+"/answers", true, nil, `{"question":"`+x.ID+`","choice":0}`)
		if rec.Code != 200 {
			t.Fatalf("answer = %d", rec.Code)
		}
		_ = json.Unmarshal(rec.Body.Bytes(), &last)
	}
	if !last.Finished || last.Total != 10 {
		t.Fatalf("last answer: %+v", last)
	}
	var p api.TheoryProgress
	_ = json.Unmarshal(call(h, "GET", "/api/theory/progress", true, nil, "").Body.Bytes(), &p)
	if len(p.Topics) != 14 || len(p.Tests) != 0 {
		t.Fatalf("progress: %+v", p)
	}
	for _, tp := range p.Topics {
		if tp.Topic == "loading" && (tp.Taken != 1 || len(tp.Quizzes) != 1 || tp.Target != 10) {
			t.Fatalf("loading: %+v", tp)
		}
	}
	if rec := call(h, "GET", "/api/theory/attempts/ta_nope", true, nil, ""); rec.Code != 404 {
		t.Fatalf("unknown test = %d", rec.Code)
	}
	if rec := call(h, "GET", "/api/quiz/attempts?scope=m1-u-turn", true, nil, ""); rec.Code != 200 || !strings.Contains(rec.Body.String(), `"attempts":[]`) {
		t.Fatalf("quiz history = %d %s", rec.Code, rec.Body)
	}
}
