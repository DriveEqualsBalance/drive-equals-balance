package server

import (
	"testing"
	"time"
)

const clutchObjective = "CBT-B1-CLUTCH-001"

type cbtRound struct {
	id        string
	questions []string
	answer    map[string]int
	objective map[string]string
}

func (h *harness) startCbt(tok, kind string) cbtRound {
	h.t.Helper()
	r := h.do("POST", "/api/cbt/rounds", tok, map[string]any{"section": "B1", "kind": kind})
	h.expect(r, 201, "")
	out := cbtRound{id: r.str("id"), answer: map[string]int{}, objective: map[string]string{}}
	for _, x := range r.body["questions"].([]any) {
		m := x.(map[string]any)
		for _, secret := range []string{"answer", "explain", "objective"} {
			if _, leaked := m[secret]; leaked {
				h.t.Fatalf("question %v gives away its %s", m["id"], secret)
			}
		}
		out.questions = append(out.questions, m["id"].(string))
	}
	rows, err := h.pool.Query(`SELECT q->>'id', (q->>'answer')::int, q->>'objective' FROM cbt_rounds, jsonb_array_elements(questions) q WHERE id = $1`, out.id)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		var id, objective string
		var n int
		if err := rows.Scan(&id, &n, &objective); err != nil {
			h.t.Fatal(err)
		}
		out.answer[id], out.objective[id] = n, objective
	}
	return out
}

func (h *harness) answerCbt(tok string, r cbtRound, question string, choice any) resp {
	h.t.Helper()
	return h.do("POST", "/api/cbt/rounds/"+r.id+"/answers", tok, map[string]any{"question": question, "choice": choice})
}

func (h *harness) cbtObjective(tok, id string) map[string]any {
	h.t.Helper()
	r := h.do("GET", "/api/cbt/progress", tok, nil)
	h.expect(r, 200, "")
	for _, x := range r.body["objectives"].([]any) {
		if m := x.(map[string]any); m["id"] == id {
			return m
		}
	}
	h.t.Fatalf("no objective %s", id)
	return nil
}

func TestCbtRound(t *testing.T) {
	h := newHarness(t)
	tok, other := h.member("rider@example.com"), h.member("other@example.com")
	h.expect(h.do("POST", "/api/cbt/rounds", tok, map[string]any{"section": "C1", "kind": "practice"}), 400, "invalid_request")
	h.expect(h.do("POST", "/api/cbt/rounds", tok, map[string]any{"section": "B1", "kind": "final"}), 400, "invalid_request")

	// A round never answered is replaced; one with an answer is kept.
	h.startCbt(tok, "practice")
	r := h.startCbt(tok, "practice")
	if n := h.count(`SELECT count(*) FROM cbt_rounds`); n != 1 || len(r.questions) != 5 {
		t.Fatalf("%d rounds, %d questions", n, len(r.questions))
	}
	missed := r.questions[0]
	objective := r.objective[missed]
	h.expect(h.answerCbt(other, r, missed, 0), 404, "not_found")
	h.expect(h.answerCbt(tok, r, "b1-nope", 0), 400, "invalid_request")
	h.expect(h.answerCbt(tok, r, missed, 99), 400, "invalid_request")
	res := h.answerCbt(tok, r, missed, (r.answer[missed]+1)%4)
	h.expect(res, 200, "")
	if res.body["correct"] != false || res.str("chosenWhy") == "" || res.str("help") != "" {
		t.Fatalf("a wrong answer: %s", res.Body)
	}
	h.expect(h.answerCbt(tok, r, missed, r.answer[missed]), 409, "already_answered")

	// It's missed twice more, on unsure answers in new rounds: help, then a nudge to the instructor.
	for i, help := range []string{"look_again", "support"} {
		h.clock.Advance(time.Minute)
		next := h.startCbt(tok, "practice")
		q := next.questions[0]
		if next.objective[q] != objective || q == missed {
			t.Fatalf("round %d should open with %s as a new question, got %s (%s)", i+2, objective, next.objective[q], q)
		}
		res := h.answerCbt(tok, next, q, nil)
		h.expect(res, 200, "")
		if res.str("help") != help || res.body["unsure"] != true {
			t.Fatalf("miss %d: %s", i+2, res.Body)
		}
	}
	got := h.cbtObjective(tok, objective)
	if got["status"] != "needs_revision" || got["askInstructor"] != true || got["unsure"] != float64(2) || got["incorrect"] != float64(1) || got["practical"] != "not_assessed" {
		t.Fatalf("progress: %v", got)
	}
	if o := h.cbtObjective(other, objective); o["status"] != "not_started" {
		t.Fatalf("another member's progress: %v", o)
	}
	if n := h.count(`SELECT count(*) FROM cbt_rounds`); n != 3 {
		t.Fatalf("%d rounds kept, want 3", n)
	}
	// Nothing spills into the practical tests' records.
	if n := h.count(`SELECT (SELECT count(*) FROM quiz_attempts) + (SELECT count(*) FROM pass_plans) + (SELECT count(*) FROM theory_quizzes)`); n != 0 {
		t.Fatalf("%d rows in other frameworks", n)
	}
}

func TestCbtProgressIgnoresTheTests(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	h.startQuiz(tok, map[string]any{"scope": "m1-control-clutch"})
	h.takeTopicQuiz(tok, "signs", 3)
	h.expect(h.do("PUT", "/api/pass-plan", tok, map[string]any{"state": map[string]any{"faults": map[string]any{"m1-control-clutch": 9}}}), 200, "")
	if o := h.cbtObjective(tok, clutchObjective); o["status"] != "not_started" || o["nextReview"] != nil {
		t.Fatalf("a test record changed CBT progress: %v", o)
	}
}

func TestCbtExploredAndReviewDates(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	h.expect(h.do("PUT", "/api/cbt/explored/m1-control-clutch", tok, nil), 404, "not_found")
	for range 2 {
		h.expect(h.do("PUT", "/api/cbt/explored/"+clutchObjective, tok, nil), 204, "")
	}
	if o := h.cbtObjective(tok, clutchObjective); o["status"] != "explored" || o["attempts"] != float64(0) {
		t.Fatalf("explored: %v", o)
	}
	round := h.startCbt(tok, "practice")
	q := round.questions[0]
	h.expect(h.answerCbt(tok, round, q, round.answer[q]), 200, "")
	if o := h.cbtObjective(tok, round.objective[q]); o["status"] != "practising" || o["recalls"] != float64(1) {
		t.Fatalf("after one right: %v", o)
	}
	h.clock.Advance(25 * time.Hour)
	tok = h.token(h.userID("rider@example.com"))
	if o := h.cbtObjective(tok, round.objective[q]); o["status"] != "review_due" {
		t.Fatalf("a day later: %v", o)
	}
}

// Deleting the account deletes the member's CBT answers and nobody else's.
func TestCbtDeletedWithTheAccount(t *testing.T) {
	h := newHarness(t)
	tok, other := h.member("rider@example.com"), h.member("other@example.com")
	for _, x := range []string{tok, other} {
		h.startCbt(x, "practice")
		h.expect(h.do("PUT", "/api/cbt/explored/"+clutchObjective, x, nil), 204, "")
	}
	h.expect(h.do("DELETE", "/api/account/data", tok, nil), 204, "")
	if a, b := h.count(`SELECT count(*) FROM cbt_rounds`), h.count(`SELECT count(*) FROM cbt_explored`); a != 1 || b != 1 {
		t.Fatalf("%d rounds and %d explored left, want the other member's 1 and 1", a, b)
	}
}
