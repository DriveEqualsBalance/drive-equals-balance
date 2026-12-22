package server

import (
	"testing"
	"time"
)

// theoryQuiz is a started topic quiz as the API returned it, plus its answer key from the database.
type theoryQuiz struct {
	id        string
	questions []string
	key       map[string]int
}

func (h *harness) startTopicQuiz(tok, topic string) theoryQuiz {
	h.t.Helper()
	r := h.do("POST", "/api/theory/quizzes", tok, map[string]any{"topic": topic})
	h.expect(r, 201, "")
	q := theoryQuiz{id: r.str("id"), key: map[string]int{}}
	for _, x := range r.body["questions"].([]any) {
		m := x.(map[string]any)
		if _, leaked := m["answer"]; leaked {
			h.t.Fatalf("question %v leaks its answer", m["id"])
		}
		if m["topic"] != topic {
			h.t.Fatalf("question %v is in %v, not %s", m["id"], m["topic"], topic)
		}
		q.questions = append(q.questions, m["id"].(string))
	}
	rows, err := h.pool.Query(`SELECT q->>'id', (q->>'answer')::int FROM theory_quizzes, jsonb_array_elements(questions) q WHERE id = $1`, q.id)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var n int
		if err := rows.Scan(&id, &n); err != nil {
			h.t.Fatal(err)
		}
		q.key[id] = n
	}
	return q
}

func (h *harness) answerTopicQuiz(tok string, q theoryQuiz, question string, choice int) resp {
	h.t.Helper()
	return h.do("POST", "/api/theory/quizzes/"+q.id+"/answers", tok, map[string]any{"question": question, "choice": choice})
}

// takeTopicQuiz answers all of a new quiz on topic, `wrong` of them wrongly.
func (h *harness) takeTopicQuiz(tok, topic string, wrong int) {
	h.t.Helper()
	q := h.startTopicQuiz(tok, topic)
	for i, id := range q.questions {
		choice := q.key[id]
		if i < wrong {
			choice = (choice + 1) % 4
		}
		h.expect(h.answerTopicQuiz(tok, q, id, choice), 200, "")
		h.clock.Advance(time.Second)
	}
}

func (h *harness) theoryProgress(tok string) map[string]any {
	h.t.Helper()
	r := h.do("GET", "/api/theory/progress", tok, nil)
	h.expect(r, 200, "")
	return r.body
}

func topicProgress(t *testing.T, body map[string]any, topic string) map[string]any {
	t.Helper()
	for _, x := range body["topics"].([]any) {
		if m := x.(map[string]any); m["topic"] == topic {
			return m
		}
	}
	t.Fatalf("no progress for %s in %v", topic, body)
	return nil
}

// A topic quiz is 10 questions from that topic, 9 to pass, each answer marked as it's given.
func TestTheoryQuizStartAndAnswer(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	r := h.do("POST", "/api/theory/quizzes", tok, map[string]any{"topic": "signs"})
	h.expect(r, 201, "")
	if len(r.body["questions"].([]any)) != 10 || r.body["passMark"] != float64(9) || r.str("topic") != "signs" || r.str("title") != "Road and traffic signs" {
		t.Fatalf("start: %s", r.Body)
	}
	q := h.startTopicQuiz(tok, "signs")
	for i, id := range q.questions {
		choice := q.key[id]
		if i == 0 {
			choice = (choice + 1) % 4
		}
		res := h.answerTopicQuiz(tok, q, id, choice)
		h.expect(res, 200, "")
		if res.body["correct"] != (i != 0) || int(res.body["answer"].(float64)) != q.key[id] || res.str("explain") == "" || res.str("source") == "" {
			t.Fatalf("answer %d: %s", i, res.Body)
		}
		last := i == len(q.questions)-1
		if res.body["finished"] != last || res.body["passed"] != last || int(res.body["score"].(float64)) != i {
			t.Fatalf("answer %d: %s", i, res.Body)
		}
	}
	h.expect(h.answerTopicQuiz(tok, q, q.questions[0], 0), 409, "already_answered")
	h.expect(h.answerTopicQuiz(tok, q, "not-in-quiz", 0), 400, "invalid_request")
	h.expect(h.answerTopicQuiz(tok, q, q.questions[1], 4), 400, "invalid_request")
	h.expect(h.answerTopicQuiz(h.member("other@example.com"), q, q.questions[1], 0), 404, "not_found")
	h.expect(h.do("POST", "/api/theory/quizzes", tok, map[string]any{"topic": "nope"}), 404, "not_found")
	h.expect(h.do("POST", "/api/theory/quizzes", "", map[string]any{"topic": "signs"}), 401, "unauthenticated")
	h.exec(`DELETE FROM theory_questions`)
	h.expect(h.do("POST", "/api/theory/quizzes", tok, map[string]any{"topic": "signs"}), 503, "theory_unavailable")
}

// Proficiency is 10 topic quizzes passed in a row; a fail starts the run again. Every finished
// quiz is kept, newest first.
func TestTheoryQuizStreak(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	p := topicProgress(t, h.theoryProgress(tok), "alertness")
	if p["streak"] != float64(0) || p["target"] != float64(10) || p["proficient"] != false || len(p["quizzes"].([]any)) != 0 || p["title"] != "Alertness" {
		t.Fatalf("empty: %v", p)
	}
	for range 3 {
		h.takeTopicQuiz(tok, "alertness", 0)
	}
	h.takeTopicQuiz(tok, "alertness", 1) // 9 of 10 still passes
	h.takeTopicQuiz(tok, "alertness", 2) // 8 of 10 fails
	h.takeTopicQuiz(tok, "alertness", 0)
	h.takeTopicQuiz(tok, "attitude", 0)
	p = topicProgress(t, h.theoryProgress(tok), "alertness")
	quizzes := p["quizzes"].([]any)
	if p["streak"] != float64(1) || p["taken"] != float64(6) || p["passed"] != float64(5) || len(quizzes) != 6 {
		t.Fatalf("after a fail: %v", p)
	}
	first, failed := quizzes[0].(map[string]any), quizzes[1].(map[string]any)
	if first["passed"] != true || first["score"] != float64(10) || first["total"] != float64(10) || first["finishedAt"] == nil {
		t.Fatalf("newest: %v", first)
	}
	if failed["passed"] != false || failed["score"] != float64(8) {
		t.Fatalf("the fail: %v", failed)
	}
	for range 9 {
		h.takeTopicQuiz(tok, "alertness", 0)
	}
	p = topicProgress(t, h.theoryProgress(tok), "alertness")
	if p["streak"] != float64(10) || p["proficient"] != true {
		t.Fatalf("after 10 in a row: %v", p)
	}
	if a := topicProgress(t, h.theoryProgress(tok), "attitude"); a["streak"] != float64(1) || a["taken"] != float64(1) {
		t.Fatalf("other topic: %v", a)
	}
}

// Leaving a quiz part-way: once it can no longer be passed it counts as a fail (so walking away
// from a bad run doesn't save the streak); before that, starting again just replaces it.
func TestTheoryQuizLeftPartWay(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	h.takeTopicQuiz(tok, "safety-margins", 0)

	q := h.startTopicQuiz(tok, "safety-margins")
	h.expect(h.answerTopicQuiz(tok, q, q.questions[0], q.key[q.questions[0]]), 200, "")
	h.expect(h.answerTopicQuiz(tok, q, q.questions[1], (q.key[q.questions[1]]+1)%4), 200, "") // one wrong: can still pass
	h.startTopicQuiz(tok, "safety-margins")
	if n := h.count(`SELECT count(*) FROM theory_quizzes WHERE id = $1`, q.id); n != 0 {
		t.Fatal("a quiz that could still be passed should be replaced")
	}
	if p := topicProgress(t, h.theoryProgress(tok), "safety-margins"); p["streak"] != float64(1) || p["taken"] != float64(1) {
		t.Fatalf("replaced quiz counted: %v", p)
	}

	q = h.startTopicQuiz(tok, "safety-margins")
	for _, id := range q.questions[:2] {
		h.expect(h.answerTopicQuiz(tok, q, id, (q.key[id]+1)%4), 200, "") // two wrong: can't pass now
	}
	h.startTopicQuiz(tok, "safety-margins")
	p := topicProgress(t, h.theoryProgress(tok), "safety-margins")
	if p["streak"] != float64(0) || p["taken"] != float64(2) {
		t.Fatalf("walked away from a fail: %v", p)
	}
	left := p["quizzes"].([]any)[0].(map[string]any)
	if left["passed"] != false || left["finished"] != false || left["answered"] != float64(2) {
		t.Fatalf("left quiz: %v", left)
	}
}

// Every finished practice test is kept and listed, newest first, and each can be opened again.
func TestTheoryTestHistory(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	var ids []string
	for range 2 {
		tt := h.startTheory(tok)
		for _, id := range tt.questions {
			h.expect(h.answerTheory(tok, tt.id, id, tt.key[id], false), 204, "")
		}
		h.expect(h.do("POST", "/api/theory/attempts/"+tt.id+"/finish", tok, nil), 200, "")
		ids = append(ids, tt.id)
		h.clock.Advance(time.Minute)
	}
	unfinished := h.startTheory(tok)
	tests := h.theoryProgress(tok)["tests"].([]any)
	if len(tests) != 2 {
		t.Fatalf("tests: %v", tests)
	}
	newest := tests[0].(map[string]any)
	if newest["id"] != ids[1] || newest["score"] != float64(50) || newest["total"] != float64(50) || newest["passed"] != true || newest["finishedAt"] == nil {
		t.Fatalf("newest: %v", newest)
	}
	r := h.do("GET", "/api/theory/attempts/"+ids[0], tok, nil)
	h.expect(r, 200, "")
	if r.str("id") != ids[0] || r.body["score"] != float64(50) || len(r.body["questions"].([]any)) != 50 {
		t.Fatalf("old test: %s", r.Body)
	}
	h.expect(h.do("GET", "/api/theory/attempts/"+unfinished.id, tok, nil), 404, "not_found")
	h.expect(h.do("GET", "/api/theory/attempts/"+ids[0], h.member("other@example.com"), nil), 404, "not_found")
	h.expect(h.do("GET", "/api/theory/progress", "", nil), 401, "unauthenticated")
}

// Topic quizzes go with the member's data, and with a deleted Neon user's.
func TestTheoryQuizDeleted(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	h.takeTopicQuiz(tok, "signs", 0)
	h.expect(h.do("DELETE", "/api/account/data", tok, nil), 204, "")
	if n := h.count(`SELECT count(*) FROM theory_quizzes`); n != 0 {
		t.Fatalf("%d quizzes after delete", n)
	}

	keep, gone := h.member("kept@example.com"), h.member("orphan@example.com")
	h.takeTopicQuiz(keep, "signs", 0)
	h.takeTopicQuiz(gone, "signs", 0)
	goneID := h.userID("orphan@example.com")
	h.clock.Advance(2 * time.Hour)
	h.exec(`DELETE FROM neon_auth."user" WHERE id = $1`, goneID)
	if err := h.s.Cleanup(t.Context()); err != nil {
		t.Fatal(err)
	}
	if n := h.count(`SELECT count(*) FROM theory_quizzes`); n != 1 {
		t.Fatalf("%d quizzes left, want the kept member's 1", n)
	}
}
